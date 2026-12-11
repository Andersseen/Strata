import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

import { TUPLE_PACKAGES } from "../release/lib/registry-tuple.ts";

import {
  describeTransition,
  parseTupleInput,
  selectTransition,
  transitionProblems,
  tupleEnvName,
  tupleLabel,
} from "./lib/upgrade-transition.ts";
import type { Expectation, UpgradeEvidence } from "./lib/upgrade-transition.ts";

/**
 * `node --experimental-strip-types tools/server-components/upgrade-transition-check.ts <evidence.json>`
 *
 * Run by .github/workflows/full-stack-deployed-cloudflare.yml after an `upgrade-rollback`
 * qualification that NAMED its tuples: the job fails unless the evidence shows that exactly the
 * requested A and B tuples were installed (with registry integrities), built, and DEPLOYED in the
 * order A → B → A's retained artifact. Without a requested B tuple there is nothing to bind to and
 * the check refuses (exit 2): a default-pair run is the historical RC0 transition, never a
 * candidate's qualification. `STRATA_UPGRADE_CHECK_LOCAL=1` accepts a local rehearsal (tests only).
 *
 * `--preflight` runs first, before anything is installed, built or deployed: the selection must
 * parse, must not be a mixed 1.x prerelease tuple, and every package of A and B must exist on npm
 * at exactly that version with an sha512 integrity. Exit 1 otherwise; nothing is substituted.
 */

const REGISTRY = "https://registry.npmjs.org/";

if (process.argv[2] === "--preflight") {
  let selection;

  try {
    selection = selectTransition(process.env);
  } catch (error) {
    console.error(`invalid selection: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }

  const missing: string[] = [];

  for (const side of ["a", "b"] as const) {
    console.log(
      `release ${side.toUpperCase()} (${selection.source[side]}): ${tupleLabel(selection.pair[side])}`,
    );
    for (const name of TUPLE_PACKAGES) {
      const spec = `${name}@${selection.pair[side][name]}`;
      let integrity: string;

      try {
        integrity = execFileSync("npm", ["view", spec, "dist.integrity", "--registry", REGISTRY], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();
      } catch {
        integrity = "";
      }
      console.log(`  ${spec} ${integrity || "NOT ON NPM"}`);
      if (!/^sha512-/.test(integrity)) missing.push(spec);
    }
  }
  if (missing.length > 0) {
    console.error(
      `not on the npm registry (nothing is substituted, nothing was deployed): ${missing.join(", ")}`,
    );
    process.exit(1);
  }
  process.exit(0);
}

const file = process.argv[2];
const b = process.env[tupleEnvName("b")]?.trim();
const a = process.env[tupleEnvName("a")]?.trim();

if (!file || !b) {
  console.error(
    `usage: ${tupleEnvName("b")}=<tuple> [${tupleEnvName("a")}=<tuple>] upgrade-transition-check.ts <evidence.json>`,
  );
  process.exit(2);
}
if (!existsSync(file)) {
  console.error(`no evidence file at ${file}: the qualification did not record its transition`);
  process.exit(1);
}

const expected: Expectation = {
  ...(a ? { a: parseTupleInput(a) } : {}),
  b: parseTupleInput(b),
  deployed: process.env["STRATA_UPGRADE_CHECK_LOCAL"] !== "1",
};
const evidence = JSON.parse(readFileSync(file, "utf8")) as UpgradeEvidence;
const problems = transitionProblems(evidence, expected);
const lines = [
  `### Executed upgrade/rollback transition`,
  "",
  ...describeTransition(evidence).map((line) => `- ${line}`),
  "",
  problems.length === 0
    ? `Requested transition proven: A ${a ?? "(any)"} → B ${b} → A (retained).`
    : `Requested transition NOT proven:\n${problems.map((p) => `- ${p}`).join("\n")}`,
];

console.log(lines.join("\n"));
if (process.env["GITHUB_STEP_SUMMARY"]) {
  appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${lines.join("\n")}\n`);
}
process.exit(problems.length === 0 ? 0 : 1);
