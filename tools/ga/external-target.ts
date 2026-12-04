import { readFileSync } from "node:fs";

import { externalTargetProblems } from "./lib/external-target.ts";
import { PERSISTENT_NODE_ORIGIN } from "./lib/ga-catalog.ts";
import { GA_LEDGER_PATH } from "./lib/ga-readiness.ts";

/** Fails unless the external persistent-Node qualification has a usable, correctly named target. */
const ledger = JSON.parse(readFileSync(GA_LEDGER_PATH, "utf8")) as { candidate: { rc: string } };
const problems = externalTargetProblems(
  {
    version: process.env["STRATA_PERSISTENT_NODE_VERSION"],
    origin: process.env["STRATA_PERSISTENT_NODE_ORIGIN"],
    buildId: process.env["STRATA_PERSISTENT_NODE_BUILD_ID"],
  },
  ledger.candidate.rc,
  PERSISTENT_NODE_ORIGIN,
);

for (const problem of problems) console.error(`NOT QUALIFIABLE: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log(`target accepted for Strata ${ledger.candidate.rc}`);
