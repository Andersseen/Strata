import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { planLanes, tupleProblems } from "./lib/qualification-lanes.ts";
import type { FrameworkTuple, Lane, LanePlan } from "./lib/qualification-lanes.ts";
import { TUPLE_PACKAGES } from "./lib/registry-tuple.ts";
import type { TuplePackage, VersionTuple } from "./lib/registry-tuple.ts";
import { createRegistryReader } from "./lib/registry.ts";
import { countChangesets } from "./lib/release-state.ts";

/**
 * `pnpm release:lanes`: which qualification lane can run against which artifacts,
 * and whether the workspace resolves the proposed framework tuple exactly.
 *
 * Prints a table, and in GitHub Actions writes the job summary and these outputs:
 *   source_packed, current_published, current_frozen, historical   RUN | NOT AVAILABLE
 *   historical_harness, historical_version, latest_published         exact values or empty
 *
 * Exit 1 on inconsistent inputs (wrong tuple, broken historical binding). NOT AVAILABLE is
 * not a failure and not a pass: it is reported, and the lanes that need it do not run.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const json = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), "utf8")) as T;

const manifest = Object.fromEntries(
  TUPLE_PACKAGES.map((name) => [
    name,
    json<{ version: string }>(`packages/${name.slice("@strata-sc/".length)}/package.json`).version,
  ]),
) as VersionTuple;

const read = createRegistryReader();
const published = Object.fromEntries(
  await Promise.all(
    TUPLE_PACKAGES.map(async (name) => {
      const lookup = await read(name, manifest[name]);

      return [name, lookup.status === "found" ? Object.keys(lookup.versions) : []] as const;
    }),
  ),
) as Record<TuplePackage, string[]>;

type Pins = Partial<Record<TuplePackage, { version: string }>>;
const ledger = json<{
  published?: { harnessSha?: string; frozenId?: string; packages?: Pins };
}>("tools/release/rc-evidence.json").published;
const capturePath = "tests/full-stack-candidate/candidate.json";
const capture = existsSync(join(root, capturePath))
  ? json<{ id: string; strata: Pins }>(capturePath)
  : undefined;
const versionsOf = (pins: Pins | undefined): Partial<VersionTuple> =>
  Object.fromEntries(
    TUPLE_PACKAGES.flatMap((name) => (pins?.[name] ? [[name, pins[name].version]] : [])),
  );

const plan: LanePlan = planLanes({
  manifest,
  published,
  pendingChangesets: countChangesets(join(root, ".changeset")).nonEmpty,
  ledgerPublished: ledger && {
    harnessSha: ledger.harnessSha,
    frozenId: ledger.frozenId,
    versions: versionsOf(ledger.packages),
  },
  frozen: capture && { id: capture.id, versions: versionsOf(capture.strata) },
});
const tuple = json<FrameworkTuple>("tools/release/rc-tuple.json");
const problems = [
  ...plan.problems,
  ...tupleProblems(readFileSync(join(root, "pnpm-lock.yaml"), "utf8"), tuple),
];

const rows: Array<[string, Lane]> = [
  ["Current source-packed", plan.sourcePacked],
  ["Current published", plan.currentPublished],
  ["Current frozen capture", plan.currentFrozen],
  ["Historical published", plan.historical],
];
const lines = [
  "## Qualification lanes",
  "",
  `Manifests: ${manifest["@strata-sc/core"]}. Newest published of this line: ${plan.latestPublished?.["@strata-sc/core"] ?? "(none)"}.` +
    (plan.skipped.length > 0 ? ` Never published: ${plan.skipped.join(", ")}.` : ""),
  "",
  "| Lane | Status | Why |",
  "| ---- | ------ | --- |",
  ...rows.map(([name, lane]) => `| ${name} | ${lane.status} | ${lane.reason} |`),
  "",
  problems.length === 0
    ? "Framework tuple: the lockfile resolves `tools/release/rc-tuple.json` exactly."
    : `**FAIL**\n\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
];

console.log(lines.join("\n"));

if (process.env["GITHUB_STEP_SUMMARY"]) {
  appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${lines.join("\n")}\n`);
}
if (process.env["GITHUB_OUTPUT"]) {
  const historical = plan.historical;

  appendFileSync(
    process.env["GITHUB_OUTPUT"],
    [
      `source_packed=${plan.sourcePacked.status}`,
      `current_published=${plan.currentPublished.status}`,
      `current_frozen=${plan.currentFrozen.status}`,
      `historical=${historical.status}`,
      `historical_harness=${historical.status === "RUN" ? (historical.harnessSha ?? "") : ""}`,
      `historical_version=${historical.versions?.["@strata-sc/core"] ?? ""}`,
      `latest_published=${plan.latestPublished?.["@strata-sc/core"] ?? ""}`,
      "",
    ].join("\n"),
  );
}

process.exit(problems.length > 0 ? 1 : 0);
