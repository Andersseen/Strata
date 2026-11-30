import { spawnSync } from "node:child_process";

import {
  AUTHORIZE_JOB,
  classifyRelease,
  releasesDuringPendingCi,
  unsafeReleases,
} from "./lib/release-transitions.ts";
import type { CiRun, ReleaseRun, Transition } from "./lib/release-transitions.ts";

/**
 * `pnpm release:transitions [--since=2026-10-28]`: issue #117 evidence from hosted metadata.
 * Read-only: it lists CI and Release runs with `gh api` and reads the authorizer's log of each
 * blocked Release. It needs a `gh` login with read access; it never dispatches anything.
 */

const repository = process.env["GITHUB_REPOSITORY"] ?? "Andersseen/Strata";
const since =
  process.argv.find((arg) => arg.startsWith("--since="))?.slice("--since=".length) ?? "2026-10-28";

const gh = (args: string[]): string => {
  const result = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

  if (result.status !== 0) throw new Error(`gh ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
};
const runs = (workflow: string, extra: string[]) =>
  gh([
    "api",
    "-X",
    "GET",
    `repos/${repository}/actions/workflows/${workflow}/runs`,
    "-f",
    "per_page=100",
    ...extra,
    "--paginate",
    "--jq",
    `.workflow_runs[] | select(.created_at >= "${since}")`,
  ])
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>);

const ciRuns: CiRun[] = runs("ci.yml", ["-f", "branch=main"]).map((run) => ({
  id: run["id"] as number,
  headSha: run["head_sha"] as string,
  event: run["event"] as string,
  status: run["status"] as string,
  conclusion: run["conclusion"] as string | null,
  updatedAt: run["updated_at"] as string,
}));
const releases: ReleaseRun[] = runs("release.yml", ["-f", "event=workflow_run"]).map((run) => {
  const id = run["id"] as number;
  const jobs = JSON.parse(
    gh([
      "api",
      `repos/${repository}/actions/runs/${id}/jobs`,
      "--jq",
      "[.jobs[] | {name, conclusion}]",
    ]),
  ) as { name: string; conclusion: string | null }[];
  const jobMap = Object.fromEntries(jobs.map((job) => [job.name, job.conclusion]));
  let blockedReason: string | undefined;

  if (jobMap[AUTHORIZE_JOB] === "failure") {
    const log = spawnSync("gh", ["run", "view", String(id), "--repo", repository, "--log-failed"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }).stdout;

    blockedReason = /Error: (Release blocked: [^\n.]*)/.exec(log)?.[1];
  }

  return {
    id,
    headSha: run["head_sha"] as string,
    createdAt: run["created_at"] as string,
    conclusion: run["conclusion"] as string | null,
    jobs: jobMap,
    ...(blockedReason ? { blockedReason } : {}),
  };
});

const classified = releases.map((entry) => classifyRelease(entry, ciRuns));
const counts: Partial<Record<Transition, number>> = {};

console.log(`Release transitions in ${repository} since ${since} (hosted metadata, read-only)\n`);
for (const entry of classified) {
  counts[entry.transition] = (counts[entry.transition] ?? 0) + 1;
  if (entry.transition !== "success") {
    console.log(
      `${entry.transition.padEnd(13)} Release ${entry.release.id} ← CI ${entry.source?.id ?? "?"} (${entry.source?.conclusion ?? "unpaired"}); publish job ${entry.publishStepReached ? "RAN" : "not reached"}${entry.release.blockedReason ? `; ${entry.release.blockedReason}` : ""}`,
    );
  }
}

const pending = ciRuns
  .filter((run) => run.status !== "completed")
  .map((run) => ({ headSha: run.headSha, createdAt: run.updatedAt }));
const duringPending = releasesDuringPendingCi(releases, pending);
const unsafe = unsafeReleases(classified);

console.log(`\ncounts: ${JSON.stringify(counts)}`);
console.log(
  `pending main CI now: ${pending.length ? pending.map((p) => p.headSha.slice(0, 7)).join(", ") : "none"}; Release runs started for a pending source: ${duringPending.length}`,
);
console.log(
  `Release runs that reached "Version or publish" without an authorized successful source: ${unsafe.length}`,
);
process.exit(unsafe.length === 0 && duringPending.length === 0 ? 0 : 1);
