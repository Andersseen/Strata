import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { externalTargetProblems } from "../../ga/lib/external-target.ts";
import {
  PERSISTENT_NODE_JOB,
  PERSISTENT_NODE_ROLLBACK_WORKFLOW,
  PERSISTENT_NODE_STEP,
  PERSISTENT_NODE_WORKFLOW,
} from "../../ga/lib/ga-catalog.ts";

/** The external persistent-Node workflow may probe one protected target and nothing else. */

interface Step {
  readonly name?: string;
  readonly run?: string;
  readonly uses?: string;
  readonly with?: Record<string, unknown>;
  readonly env?: Record<string, string>;
}

const source = readFileSync(PERSISTENT_NODE_WORKFLOW, "utf8");
const workflow = parse(source) as {
  "run-name": string;
  on: Record<string, { inputs: Record<string, { required: boolean }> }>;
  permissions: Record<string, string>;
  jobs: Record<
    string,
    {
      name: string;
      environment: string;
      permissions?: unknown;
      env: Record<string, string>;
      steps: Step[];
    }
  >;
};
const jobs = Object.values(workflow.jobs);
const job = jobs[0]!;
const runs = job.steps.flatMap((step) => (step.run ? [step.run] : []));

describe("persistent-node-external.yml", () => {
  it("is dispatch-only, with the version as its only input, and names the RC and 'external'", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
    expect(Object.keys(workflow.on["workflow_dispatch"]!.inputs)).toEqual(["version"]);
    expect(workflow["run-name"]).toBe(
      "Strata ${{ inputs.version }} external persistent Node qualification",
    );
  });

  it("is read-only and runs in the protected environment, with no secret", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(jobs).toHaveLength(1);
    expect(job.permissions).toBeUndefined();
    expect(job.environment).toBe("persistent-node-production");
    expect(source).not.toMatch(/secrets\.|id-token|NPM_TOKEN|NODE_AUTH_TOKEN/);
    expect(job.steps[0]!.with).toEqual({ "persist-credentials": false });
  });

  it("takes the target from environment variables only", () => {
    expect(job.env).toEqual({
      STRATA_PERSISTENT_NODE_ORIGIN: "${{ vars.STRATA_PERSISTENT_NODE_ORIGIN }}",
      STRATA_PERSISTENT_NODE_BUILD_ID: "${{ vars.STRATA_PERSISTENT_NODE_BUILD_ID }}",
    });
    expect(source).not.toMatch(/https:\/\//);
    for (const run of runs) expect(run).not.toContain("${{");
  });

  it("runs only the guard, a frozen install and the external qualification", () => {
    expect(runs).toEqual([
      "node --experimental-strip-types tools/ga/external-target.ts",
      "pnpm install --frozen-lockfile",
      'node --experimental-strip-types tools/server-components/persistent-node.ts "--external=$STRATA_PERSISTENT_NODE_ORIGIN"',
    ]);
    expect(job.steps.flatMap((s) => (s.uses ? [s.uses.split("@")[0]] : []))).toEqual([
      "actions/checkout",
      "pnpm/action-setup",
      "actions/setup-node",
      "actions/upload-artifact",
    ]);
    expect(job.steps.find((s) => s.uses?.startsWith("actions/setup-node"))!.with).toMatchObject({
      "node-version": 22,
    });
  });

  it("matches the catalog's job and step, and is not the rollback workflow", () => {
    expect(job.name).toBe(PERSISTENT_NODE_JOB);
    expect(job.steps.map((s) => s.name)).toContain(PERSISTENT_NODE_STEP);
    expect(PERSISTENT_NODE_ROLLBACK_WORKFLOW).not.toBe(PERSISTENT_NODE_WORKFLOW);
  });
});

describe("external target guard", () => {
  const ok = { version: "1.0.0-rc.0", origin: "https://node.example.com", buildId: "build-1" };
  const check = (change: Partial<Record<keyof typeof ok, string | undefined>>): string =>
    externalTargetProblems({ ...ok, ...change }, "1.0.0-rc.0").join("; ");

  it("accepts the candidate and a bare https origin", () => {
    expect(check({})).toBe("");
  });

  it.each([
    ["another version", { version: "1.0.0-rc.1" }, /not the GA candidate/],
    ["a title injection", { version: "1.0.0-rc.0 upgrade-rollback" }, /not the GA candidate/],
    ["no origin", { origin: "" }, /ORIGIN is missing/],
    ["no build id", { buildId: undefined }, /BUILD_ID is missing/],
    ["http", { origin: "http://node.example.com" }, /bare https origin/],
    ["a path", { origin: "https://node.example.com/app" }, /bare https origin/],
    ["credentials", { origin: "https://u:p@node.example.com" }, /bare https origin/],
    ["not a URL", { origin: "node.example.com" }, /bare https origin/],
    ["loopback", { origin: "https://127.0.0.1" }, /loopback/],
    ["localhost", { origin: "https://localhost:8443" }, /loopback/],
  ])("fails closed on %s", (_label, change, pattern) => {
    expect(check(change)).toMatch(pattern);
  });
});
