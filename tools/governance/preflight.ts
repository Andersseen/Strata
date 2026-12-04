import { assessGovernance } from "./lib/preflight.ts";

/**
 * `pnpm governance:preflight`: reports which release-governance settings GitHub says are effective.
 * GET requests only; it changes nothing. Exits 1 unless every item is VERIFIED.
 */

const repository = process.env["GITHUB_REPOSITORY"] ?? "Andersseen/Strata";
const token = process.env["GITHUB_TOKEN"] ?? process.env["GH_TOKEN"];
const findings = await assessGovernance(async (path) => {
  const response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  return { status: response.status, body: await response.json().catch(() => null) };
});

console.log(`Release governance of ${repository} (read-only)\n`);
for (const { id, state, detail } of findings) console.log(`${state.padEnd(24)} ${id}: ${detail}`);
if (findings.some(({ state }) => state !== "VERIFIED")) process.exitCode = 1;
