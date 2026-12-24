import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `pnpm test:published-rc`: the release candidate the documentation tells readers to install is the
 * one npm serves under `rc`. The recipe's manifest is the single source of that version: the README,
 * the guides and the website are compared with it offline (`lib/adoption-recipe-docs.test.ts`).
 *
 * After a new candidate is published this fails until the recipe and the documents name it.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { dependencies } = JSON.parse(
  readFileSync(join(root, "examples", "full-stack-recipe", "package.json"), "utf8"),
) as { dependencies: Record<string, string> };

let failed = false;

for (const name of ["@strata-sc/core", "@strata-sc/analog", "@strata-sc/server-components"]) {
  const response = await fetch(`https://registry.npmjs.org/-/package/${name}/dist-tags`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`npm answered ${response.status} for the tags of ${name}.`);

  const { rc } = (await response.json()) as { rc?: string };
  const matches = rc === dependencies[name];

  failed ||= !matches;
  console.log(
    `${matches ? "PASS" : "FAIL"} ${name}: documented ${dependencies[name]}, npm rc ${rc}`,
  );
}

if (failed) {
  console.error(
    "Update examples/full-stack-recipe/package.json, then the documents `pnpm test:ci` names.",
  );
  process.exitCode = 1;
}
