import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/**
 * The privilege separation of release.yml, read the way GitHub does (parsed YAML): one protected job
 * holds the publishing credentials, and it publishes only the tarballs verified before.
 */

interface Step {
  readonly name?: string;
  readonly id?: string;
  readonly if?: string;
  readonly run?: string;
  readonly uses?: string;
  readonly with?: Record<string, unknown>;
  readonly env?: Record<string, string>;
}

interface Job {
  readonly name?: string;
  readonly needs?: string | readonly string[];
  readonly if?: string;
  readonly permissions?: Record<string, string>;
  readonly outputs?: Record<string, string>;
  readonly steps: readonly Step[];
}

const source = readFileSync(".github/workflows/release.yml", "utf8");
const workflow = parse(source) as { jobs: Record<string, Job> };
const release = workflow.jobs["release"]!;

const stepIndex = (job: Job, name: string): number =>
  job.steps.findIndex((step) => step.name === name);
const PUBLISH = "Version PR or publish to npm";

describe("Release: stable authorization", () => {
  it("feeds the maintainer's authorization variable to every classification", () => {
    for (const job of [workflow.jobs["assess"]!, release]) {
      const classify = job.steps.find((step) => step.id === "state")!;

      expect(classify.env?.["STRATA_RELEASE_STABLE_1_0"]).toBe(
        "${{ vars.STRATA_RELEASE_STABLE_1_0 }}",
      );
    }
    expect(stepIndex(release, "Classify release state")).toBeLessThan(stepIndex(release, PUBLISH));
  });
});

describe("Release: privilege separation", () => {
  const jobs = Object.entries(workflow.jobs) as [string, Job & { environment?: string }][];

  it("uses no npm token: Trusted Publishing identifies the job, with an npm that supports it", () => {
    expect(source).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN/);
    expect(stepIndex(release, "Setup npm")).toBeGreaterThan(-1);
    expect(stepIndex(release, "Setup npm")).toBeLessThan(stepIndex(release, PUBLISH));
    // npm trusts this environment by name: docs/REPOSITORY.md#releases.
    expect(source).toContain("environment: npm-publish");
  });

  it("gives id-token to the protected publish job only", () => {
    for (const [id, job] of jobs) {
      const holds = JSON.stringify(job).includes('"id-token"');

      expect(holds, id).toBe(id === "release");
      expect(job.environment, id).toBe(id === "release" ? "npm-publish" : undefined);
    }
  });

  it("grants write scopes only to the version PR and publish jobs", () => {
    for (const [id, job] of jobs) {
      if (id === "version-pr" || id === "release") continue;
      expect(JSON.stringify(job.permissions ?? {}), id).not.toContain("write");
    }
    expect(JSON.stringify(workflow.jobs["version-pr"])).not.toContain("publish-script");
  });

  it("publishes only the verified tarballs, after checking their digests", () => {
    const publish = release.steps[stepIndex(release, PUBLISH)]!;

    expect(publish.with?.["publish-script"]).toBe(
      "pnpm changeset publish --from-pack-dir ${{ runner.temp }}/release-artifacts",
    );
    expect(stepIndex(release, "Require the recorded artifact digests")).toBeGreaterThan(-1);
    expect(stepIndex(release, "Require the recorded artifact digests")).toBeLessThan(
      stepIndex(release, PUBLISH),
    );
    expect(JSON.stringify(workflow.jobs["artifacts"])).toContain("release:artifacts record");
  });

  it("passes the action's published-packages output to the tag alignment", () => {
    const align = release.steps.find((step) => step.name === "Align npm dist-tags")!;

    expect(align.env?.["STRATA_ACCEPTED_PACKAGES"]).toBe(
      "${{ steps.changesets.outputs.published-packages }}",
    );
  });

  it("does not ask for a publication approval when there is nothing to publish or repair", () => {
    expect(release.if).toContain("needs.assess.outputs.state == 'PUBLISH_REQUIRED'");
    expect(release.if).toContain("needs.assess.outputs.tag-repair == 'true'");
  });
});
