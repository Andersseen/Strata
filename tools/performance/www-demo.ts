import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { format, resolveConfig } from "prettier";

import { repoRoot } from "../server-components/lib/harness.ts";

import { median } from "./lib/metrics.ts";
import { validateReport } from "./lib/report.ts";
import type { ArmReport, HttpRepetition, PerfReport, Runtime } from "./lib/report.ts";

/**
 * `pnpm www:performance-data <report.json>`: reduces one `pnpm test:full-stack-performance` report
 * to the figures https://strata.andersseen.dev/demos/performance publishes, and writes them to
 * apps/www/src/app/demos/performance/performance-data.json.
 *
 * Nothing is computed here beyond medians over the report's own repetitions. A report that fails
 * its completeness check, or whose arms failed a correctness check, is refused.
 */

const OUTPUT = join(repoRoot, "apps/www/src/app/demos/performance/performance-data.json");
const source = process.argv[2];

if (!source) {
  console.error("usage: pnpm www:performance-data <report.json>");
  process.exit(2);
}

const report = JSON.parse(readFileSync(source, "utf8")) as PerfReport;
const problems = [
  ...validateReport(report),
  ...report.arms.flatMap((arm) => (arm.correctness.ok ? [] : [`arm ${arm.id} failed correctness`])),
  ...report.negativeControls.flatMap((control) =>
    control.rejected ? [] : [`negative control not rejected: ${control.name}`],
  ),
];

if (problems.length > 0) {
  console.error(`refusing to publish this report:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}

const round = (value: number | null, digits = 2): number | null =>
  value === null ? null : Number(value.toFixed(digits));

function medianOf(
  repetitions: readonly HttpRepetition[],
  pick: (repetition: HttpRepetition) => number | null | undefined,
): number | null {
  const values = repetitions
    .map(pick)
    .filter((value): value is number => typeof value === "number");

  return values.length === repetitions.length ? round(median(values)) : null;
}

function runtime(arm: ArmReport, name: Runtime) {
  const repetitions = arm.http[name];

  return {
    apiP50Ms: medianOf(repetitions, (repetition) => repetition.api.sequential.p50),
    ssrP50Ms: medianOf(repetitions, (repetition) => repetition.ssr.sequential.p50),
    ssrDocumentBytes: arm.ssrDocumentBytes[name],
  };
}

const data = {
  generatedAt: report.generatedAt,
  headSha: report.baseline.headSha,
  workingTreeClean: report.baseline.workingTreeClean,
  islandCount: report.islandCount,
  controllerCount: report.controllerCount ?? 1,
  environment: {
    machine: `${report.environment.cpu} (${String(report.environment.cores)} cores), ${report.environment.os} ${report.environment.arch}`,
    node: report.environment.node,
    wrangler: report.environment.wrangler,
    compatibilityDate: report.environment.compatibilityDate,
  },
  policy: {
    warmup: report.policy.warmup,
    requests: report.policy.requests,
    repetitions: report.policy.repetitions,
    buildRepetitions: report.policy.buildRepetitions,
  },
  tuple: report.tuple,
  packages: report.packages.map(({ name, version, sha256, bytes }) => ({
    name,
    version,
    sha256,
    bytes,
  })),
  arms: report.arms.map((arm) => {
    const node = arm.builds["node-server"].measurement;
    const pages = arm.builds["cloudflare-pages"].measurement;

    return {
      id: arm.id,
      label: arm.label,
      strataPackages: arm.strataPackages,
      browser: {
        initialGzip: node.browser.initialGraph.gzip,
        initialRaw: node.browser.initialGraph.raw,
        allJsGzip: node.browser.js.gzip,
      },
      server: {
        nodeBundledRaw: node.server.bundledJs.raw,
        workerBundledRaw: pages.server.bundledJs.raw,
        workerBundledGzip: pages.server.bundledJs.gzip,
      },
      node: {
        ...runtime(arm, "node"),
        startupMs: medianOf(arm.http.node, (repetition) => repetition.startupMs),
      },
      workerd: runtime(arm, "workerd"),
    };
  }),
};

// Formatted as the repository formats JSON, so recording never fails the format check.
writeFileSync(
  OUTPUT,
  await format(JSON.stringify(data), { ...(await resolveConfig(OUTPUT)), filepath: OUTPUT }),
);
console.log(`wrote ${OUTPUT}`);
