import { gzipSync } from "node:zlib";

import type { Plugin, Rollup } from "vite";

import type { PageCost, PageCosts } from "../src/app/demos/article/page-cost.repository";

const PAGES = {
  strata: "/pages/demos/markdown.page.ts",
  analog: "/pages/demos/markdown-without-strata.page.ts",
} as const;
/** The router also opens the index page of every parent directory while it matches the address. */
const SHARED_PAGES = ["/pages/index.page.ts", "/pages/demos/index.page.ts"] as const;
const PLACEHOLDER = '"__STRATA_PAGE_COSTS__"';

const kib = (bytes: number): string => (bytes / 1024).toFixed(1);

/** The two article pages: the files each one loads, entry included, compressed one by one. */
export function measurePages(bundle: Rollup.OutputBundle): PageCosts {
  const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const closure = (chunk: Rollup.OutputChunk, seen = new Set<Rollup.OutputChunk>()) => {
    if (seen.has(chunk)) return seen;
    seen.add(chunk);
    for (const name of chunk.imports) {
      const next = byName.get(name);

      if (next) closure(next, seen);
    }
    return seen;
  };
  const size = (files: Iterable<Rollup.OutputChunk>): number =>
    [...files].reduce((sum, { code }) => sum + gzipSync(code, { level: 9 }).length, 0);
  const entry = chunks.find((chunk) => chunk.isEntry);

  if (!entry) throw new Error("[www:page-cost] the browser build has no entry.");

  const fileOf = (page: string): Rollup.OutputChunk => {
    const chunk = chunks.find(({ facadeModuleId }) => facadeModuleId?.endsWith(page));

    if (!chunk) throw new Error(`[www:page-cost] no browser file for ${page}.`);
    return chunk;
  };
  const shell = closure(entry);

  for (const page of SHARED_PAGES) closure(fileOf(page), shell);

  const measure = (page: string): PageCost & { readonly bytes: number } => {
    const files = closure(fileOf(page), new Set(shell));
    const bytes = size(files);

    return { bytes, total: kib(bytes), own: kib(bytes - size(shell)) };
  };
  const { bytes: strata, ...strataCost } = measure(PAGES.strata);
  const { bytes: analog, ...analogCost } = measure(PAGES.analog);

  return { strata: strataCost, analog: analogCost, saved: kib(analog - strata) };
}

/** Measures the browser files of a build and writes the result into its server files. */
export function pageCost(): Plugin {
  let publish: (costs: PageCosts) => void;
  const measured = new Promise<PageCosts>((resolve) => (publish = resolve));

  return {
    name: "www:page-cost",
    apply: "build",
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        if (this.environment.name === "client") {
          publish(measurePages(bundle));
          return;
        }
        if (this.environment.name !== "ssr") return;

        for (const output of Object.values(bundle)) {
          if (output.type !== "chunk" || !output.code.includes(PLACEHOLDER)) continue;
          output.code = output.code.replaceAll(
            PLACEHOLDER,
            JSON.stringify(JSON.stringify(await measured)),
          );
        }
      },
    },
  };
}
