import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readManifest, REGISTRY_PACKAGES } from "../release/lib/packages.ts";
import { assessRc } from "../release/lib/rc-readiness.ts";
import { buildInputs, inputDrift } from "../release/lib/build-inputs.ts";
import { createInputReader } from "../release/lib/input-reader.ts";
import { createHostedReader } from "../release/lib/rc-sources.ts";
import { createAuthoritativeReader } from "../release/lib/registry.ts";

import {
  APPROVED_CONSUMERS,
  CONTRACT_PATH,
  GA_MAINTAINER,
  PERSISTENT_NODE_ORIGIN,
} from "./lib/ga-catalog.ts";
import { assessGa, formatAssessment, GA_LEDGER_PATH, RC_LEDGER_PATH } from "./lib/ga-readiness.ts";
import { createGaGitFacts, createGaHostedReader, createServiceReader } from "./lib/ga-sources.ts";

/**
 * `pnpm release:ga:check`: the Strata 1.0 General Availability gate
 * (docs/specs/005-general-availability-readiness.md). It reads the catalog, validates the ledger,
 * re-runs the RC post-publication gate, re-reads every proof from GitHub, git and npm, and prints a GO or
 * NO-GO verdict with blockers ranked by what unblocks most. Exits 1 on NO-GO.
 *
 *   --publishing  on the commit Release is about to publish: every package must already be 1.0.0
 *   --report      print the verdict and exit 0. NOT an authorization: see the banner it prints
 *
 * Read-only: no npm publication, no version change, no deployment, no GitHub write, no workflow dispatch,
 * and the ledger is only read. Release runs it in a job with no npm credential and no write scope.
 */

const argv = process.argv.slice(2);
const KNOWN = ["--report", "--publishing"];

for (const arg of argv) {
  if (!KNOWN.includes(arg)) {
    console.error(`Unknown argument: ${arg}`);
    process.exit(2);
  }
}

const report = argv.includes("--report");
const publishing = argv.includes("--publishing");

if (report && publishing) {
  console.error(
    "--report cannot be combined with --publishing: a publishing check is an authorization.",
  );
  process.exit(2);
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const repository = process.env["GITHUB_REPOSITORY"] ?? "Andersseen/Strata";
const token = process.env["GITHUB_TOKEN"] ?? process.env["GH_TOKEN"];
const git = createGaGitFacts(repoRoot);
const readRegistry = createAuthoritativeReader();
const names = REGISTRY_PACKAGES.map(({ name }) => name);
const manifests = REGISTRY_PACKAGES.map(({ dir }) => readManifest(join(repoRoot, dir)));
const read = (path: string): unknown => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const rcLedger = read(RC_LEDGER_PATH);
const inputs = createInputReader(repoRoot);
const dirs = REGISTRY_PACKAGES.map(({ dir }) => dir);

const assessment = await assessGa({
  ledger: read(GA_LEDGER_PATH),
  rcLedger,
  contract: readFileSync(join(repoRoot, CONTRACT_PATH), "utf8"),
  publishing,
  repository,
  packages: REGISTRY_PACKAGES.map(({ name, dir }) => ({ name, dir })),
  manifests,
  git,
  hosted: createGaHostedReader(token),
  readRegistry,
  targets: {
    consumers: Object.fromEntries(
      Object.entries(APPROVED_CONSUMERS).map(([name, c]) => [name, c.deploymentOrigin]),
    ),
    persistentNode: PERSISTENT_NODE_ORIGIN,
  },
  service: createServiceReader(),
  inputDrift: (from, to) =>
    inputDrift(buildInputs(from, dirs, inputs), buildInputs(to, dirs, inputs)),
  // The existing RC gate, unchanged: the evaluated tuple must still be qualified.
  rcPost: () =>
    assessRc({
      ledger: rcLedger,
      phase: "post",
      repository,
      maintainer: GA_MAINTAINER,
      packageNames: names,
      manifestVersions: Object.fromEntries(manifests.map(({ name, version }) => [name, version])),
      pendingChangesets: 0,
      git,
      hosted: createHostedReader(repository, token),
      readRegistry,
    }),
  now: new Date(),
});

const text = formatAssessment(assessment, report);

console.log(text);
if (process.env["GITHUB_STEP_SUMMARY"]) {
  appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `\`\`\`text\n${text}\n\`\`\`\n`);
}
if (process.env["GITHUB_OUTPUT"] && !report) {
  appendFileSync(process.env["GITHUB_OUTPUT"], `verdict=${assessment.verdict}\n`);
}
if (assessment.verdict !== "GO" && !report) process.exitCode = 1;
