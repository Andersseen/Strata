import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/** Supply-chain rules every workflow and local action must keep (docs/REPOSITORY.md). */

const files = [
  ...readdirSync(".github/workflows").map((name) => `.github/workflows/${name}`),
  ...readdirSync(".github/actions").map((name) => `.github/actions/${name}/action.yml`),
];
const PINNED = /^[^@\s]+@[0-9a-f]{40} # v\d+(\.\d+)*$/;
/** Jobs that push commits or tags with the checkout's credential. */
const PUSHING = new Set([
  ".github/workflows/release.yml#version-pr",
  ".github/workflows/release.yml#release",
]);

describe.each(files)("%s", (file) => {
  const source = readFileSync(file, "utf8");

  it("pins every external action to a commit SHA with its version", () => {
    const uses = source
      .split("\n")
      .flatMap((line) => /^\s*(?:- )?uses:\s*(.+)$/.exec(line)?.[1] ?? [])
      .filter((value) => !value.startsWith("./"));

    for (const value of uses) expect(value).toMatch(PINNED);
  });

  it("keeps no git credential in jobs that do not push", () => {
    const jobs = (parse(source) as { jobs?: Record<string, { steps?: Record<string, never>[] }> })
      .jobs;

    for (const [id, job] of Object.entries(jobs ?? {})) {
      for (const step of (job.steps ?? []) as { uses?: string; with?: Record<string, unknown> }[]) {
        if (!step.uses?.startsWith("actions/checkout@") || PUSHING.has(`${file}#${id}`)) continue;
        expect(step.with?.["persist-credentials"], `${id}`).toBe(false);
      }
    }
  });
});
