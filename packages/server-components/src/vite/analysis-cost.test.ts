import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";

import type typescript from "typescript";
import { afterAll, describe, expect, it, vi } from "vitest";

import { writeSyntheticApp, writeSyntheticPackage } from "./analysis-cost.fixture.js";
import type { SyntheticApp } from "./analysis-cost.fixture.js";
import { buildServerComponentGraph } from "./graph.js";
import { createModuleResolver } from "./resolve.js";
import { createInstalledFacts, findServerOnlyChain } from "./server-only.js";

/**
 * What the source analysis costs, counted rather than timed: parses, reads and
 * resolutions per graph refresh, and module visits per package walk. Counts are
 * the same on every machine, so they can fail CI; times cannot.
 *
 * `STRATA_GRAPH_PROFILE=<file>` adds a timing profile written to that file as
 * JSON (several sizes, repeated, medians). Never run in CI.
 */

/** `ts.createSourceFile` calls; TypeScript 6 exports cannot be wrapped in place, so the module is mocked. */
const parseCount = vi.hoisted(() => ({ value: 0 }));

vi.mock("typescript", async (importOriginal) => {
  const actual = await importOriginal<{ default: typeof typescript }>();
  const ts = actual.default;
  const counted = Object.create(ts) as typeof ts;

  Object.defineProperty(counted, "createSourceFile", {
    value: (...args: Parameters<typeof ts.createSourceFile>) => {
      parseCount.value++;

      return ts.createSourceFile(...args);
    },
  });

  return { ...actual, default: counted };
});

const countParses = () => {
  const start = parseCount.value;
  let base = start;

  return {
    count: () => parseCount.value - base,
    reset: () => {
      base = parseCount.value;
    },
    restore: () => undefined,
  };
};

const scratch = mkdtempSync(join(tmpdir(), "strata-analysis-cost-"));

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function refreshOnce(app: SyntheticApp) {
  const reads = new Map<string, number>();
  const texts = new Map<string, string>();
  let resolutions = 0;
  const parses = countParses();

  try {
    const start = performance.now();
    const graph = buildServerComponentGraph({
      root: app.root,
      sourceDir: app.sourceDir,
      generatedDir: app.generatedDir,
      files: app.files,
      // As the plugin's refresh does: one disk read per file, then memoized.
      readFile: (path) => {
        let text = texts.get(path);

        if (text === undefined) {
          reads.set(path, (reads.get(path) ?? 0) + 1);
          text = readFileSync(path, "utf8");
          texts.set(path, text);
        }

        return text;
      },
      resolver: (modules) => {
        const resolve = createModuleResolver({ root: app.root, modules });

        return (specifier, importer) => {
          resolutions++;

          return resolve(specifier, importer);
        };
      },
    });
    const ms = performance.now() - start;

    return {
      graph,
      ms,
      parses: parses.count(),
      reads: [...reads.values()].reduce((sum, n) => sum + n, 0),
      maxReadsPerFile: Math.max(0, ...reads.values()),
      resolutions,
    };
  } finally {
    parses.restore();
  }
}

describe("server-only analysis cost", () => {
  const app = writeSyntheticApp(join(scratch, "app-500"), 500);

  it("finds every assertion and every barrel that re-exports one", () => {
    const { graph } = refreshOnce(app);
    const assertions = [...graph.serverOnly.values()].filter(
      (module) => module.reason === "server-only-assertion",
    );
    const barrels = [...graph.serverOnly.values()].filter(
      (module) => module.reason === "server-only-re-export",
    );

    expect(assertions).toHaveLength(app.asserted);
    // One barrel per group of 25 re-exports module 7 of its group, which asserts once per 100.
    expect(barrels).toHaveLength(app.asserted);
  });

  it("parses only the sources that can hold an assertion or a runtime re-export", () => {
    const { parses } = refreshOnce(app);

    // No Server Component here, so the component analysis parses nothing.
    expect(parses).toBe(app.candidates);
  });

  it("resolves each runtime re-export specifier once and nothing else", () => {
    const barrels = app.candidates - app.asserted;

    expect(refreshOnce(app).resolutions).toBe(barrels * 5);
  });
});

describe("installed package re-export walk cost", () => {
  const root = join(scratch, "pkg");
  const entry = writeSyntheticPackage(root, 6, 4);

  const walk = async (facts: ReturnType<typeof createInstalledFacts>) => {
    const resolve = createModuleResolver({ root, modules: new Set() });
    let resolutions = 0;
    let visited = 0;
    const result = await findServerOnlyChain(
      entry,
      (file) => {
        visited++;

        return facts(file);
      },
      (specifier, importer) => {
        resolutions++;

        return Promise.resolve(resolve(specifier, importer) ?? join(dirname(importer), specifier));
      },
    );

    return { result, resolutions, visited };
  };

  it("visits each module once and stops at the first assertion", async () => {
    const { result, visited } = await walk(createInstalledFacts());

    expect(result.chain?.at(-1)).toMatch(/secret\.js$/);
    // index → l0-0 … l5-0 → secret: the chain is a shortest one.
    expect(result.chain).toHaveLength(8);
    // 1 entry + 4 per level, each once; the walk stops when it dequeues the assertion.
    expect(visited).toBeLessThanOrEqual(1 + 6 * 4 + 1);
  });

  it("reuses a parse until the file changes, and sees the change", async () => {
    const facts = createInstalledFacts();
    const parses = countParses();

    try {
      await walk(facts);
      const first = parses.count();

      parses.reset();
      await walk(facts);
      expect(parses.count()).toBe(0);
      expect(first).toBeGreaterThan(0);

      writeFileSync(
        join(root, "node_modules/deep-pkg/dist/secret.js"),
        "export const secret = 1; // no longer server-only\n",
      );
      const after = await walk(facts);

      expect(after.result.chain).toBeUndefined();
    } finally {
      parses.restore();
      writeSyntheticPackage(root, 6, 4);
    }
  });
});

const profileTarget = process.env["STRATA_GRAPH_PROFILE"];

describe.runIf(profileTarget)("timing profile (opt-in)", () => {
  it("records refresh and walk timings", { timeout: 600_000 }, async () => {
    const median = (values: number[]) => {
      const s = [...values].sort((a, b) => a - b);

      return s[Math.floor(s.length / 2)] ?? 0;
    };
    const p90 = (values: number[]) => {
      const s = [...values].sort((a, b) => a - b);

      return s[Math.min(s.length - 1, Math.ceil(s.length * 0.9) - 1)] ?? 0;
    };
    const sizes = [150, 2_000, 8_000];
    const refresh = [];

    for (const size of sizes) {
      const app = writeSyntheticApp(join(scratch, `profile-${size}`), size);
      const times: number[] = [];
      let last = refreshOnce(app);

      for (let i = 0; i < 2; i++) refreshOnce(app); // warm-up
      global.gc?.();
      const heapBefore = process.memoryUsage().heapUsed;

      for (let i = 0; i < 15; i++) {
        last = refreshOnce(app);
        times.push(last.ms);
      }

      refresh.push({
        modules: size,
        candidates: app.candidates,
        parses: last.parses,
        reads: last.reads,
        resolutions: last.resolutions,
        medianMs: Number(median(times).toFixed(2)),
        p90Ms: Number(p90(times).toFixed(2)),
        heapDeltaKiB: Math.round((process.memoryUsage().heapUsed - heapBefore) / 1024),
      });
    }

    const root = join(scratch, "profile-pkg");
    const entry = writeSyntheticPackage(root, 8, 8);
    const resolve = createModuleResolver({ root, modules: new Set() });
    const resolver = (specifier: string, importer: string) =>
      Promise.resolve(resolve(specifier, importer) ?? join(dirname(importer), specifier));
    const cold: number[] = [];
    const warm: number[] = [];

    for (let i = 0; i < 15; i++) {
      const facts = createInstalledFacts();
      let start = performance.now();

      await findServerOnlyChain(entry, facts, resolver);
      cold.push(performance.now() - start);
      start = performance.now();
      await findServerOnlyChain(entry, facts, resolver);
      warm.push(performance.now() - start);
    }

    const report = {
      node: process.version,
      platform: `${process.platform}-${process.arch}`,
      refresh,
      packageWalk: {
        modules: 1 + 8 * 8 + 1,
        coldMedianMs: Number(median(cold).toFixed(3)),
        warmMedianMs: Number(median(warm).toFixed(3)),
      },
    };

    writeFileSync(profileTarget!, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
  });
});
