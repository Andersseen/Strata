import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { GA_CRITERIA, PERSISTENT_NODE_ROLLBACK_WORKFLOW } from "../../ga/lib/ga-catalog.ts";
import type { HostedRunSlot } from "../../ga/lib/ga-catalog.ts";

/**
 * Stable 1.0 publication must be impossible without the General Availability gate's GO, and the gate
 * must run without any publishing credential. This reads release.yml the way GitHub does (parsed YAML)
 * and pins that structure. It lives in tools/ci so changing it does not touch RELEASE_PIPELINE_PATHS.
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
const ga = workflow.jobs["general-availability"]!;
const release = workflow.jobs["release"]!;
/** Every name a job can show, with `${{ matrix.x }}` expanded over its matrix values (as GitHub does). */
function jobNames(
  job: Job & { strategy?: { matrix?: Record<string, unknown> } },
  id: string,
): string[] {
  let names = [job.name ?? id];

  for (const [key, values] of Object.entries(job.strategy?.matrix ?? {})) {
    if (!Array.isArray(values)) continue;
    const pattern = new RegExp(`\\$\\{\\{\\s*matrix\\.${key}\\s*\\}\\}`, "g");

    names = names.flatMap((name) => values.map((value) => name.replace(pattern, String(value))));
  }

  return names;
}

const stepIndex = (job: Job, name: string): number =>
  job.steps.findIndex((step) => step.name === name);
const PUBLISH = "Version PR or publish to npm";

describe("Release: General Availability gate", () => {
  it("runs the GA gate in its own job after the exact-CI authorization", () => {
    expect(ga).toBeDefined();
    expect(ga.needs).toBe("authorize");
    expect(ga.if).toContain("needs.authorize.outputs.sha != ''");
  });

  it("gives the GA job read-only scopes and no publishing credential", () => {
    expect(ga.permissions).toEqual({ actions: "read", contents: "read", "pull-requests": "read" });

    const text = JSON.stringify(ga);

    expect(text).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|id-token|registry-url|changesets\/action/);
    expect(text).not.toMatch(/: write/);

    const checkout = ga.steps.find((step) => step.uses?.startsWith("actions/checkout"));

    expect(checkout?.with?.["persist-credentials"]).toBe(false);
    expect(checkout?.with?.["ref"]).toBe("${{ needs.authorize.outputs.sha }}");
    expect(ga.steps.some((step) => /pnpm install|npm (ci|install)/.test(step.run ?? ""))).toBe(
      false,
    );
  });

  it("runs the gate in publishing mode, only for a stable release, and exports its verdict", () => {
    const scope = ga.steps.find((step) => step.id === "scope")!;
    const gate = ga.steps.find((step) => step.id === "gate")!;

    expect(scope.run).toBe("node --experimental-strip-types tools/release/release-state.ts scope");
    expect(gate.run).toBe("node --experimental-strip-types tools/ga/ga-readiness.ts --publishing");
    expect(gate.if).toBe("steps.scope.outputs.stable == 'true'");
    expect(gate.run).not.toContain("--report");
    expect(ga.outputs?.["verdict"]).toBe("${{ steps.gate.outputs.verdict }}");
  });

  it("does not start the publish-capable job unless the GA job succeeded", () => {
    expect(release.needs).toEqual(["authorize", "general-availability"]);
    expect(release.if).toContain("needs.general-availability.result == 'success'");
  });

  it("feeds the GA verdict to the classifier next to the authorization variable", () => {
    const classify = release.steps.find((step) => step.id === "state")!;

    expect(classify.env?.["STRATA_RELEASE_STABLE_1_0"]).toBe(
      "${{ vars.STRATA_RELEASE_STABLE_1_0 }}",
    );
    expect(classify.env?.["STRATA_GA_VERDICT"]).toBe(
      "${{ needs.general-availability.outputs.verdict }}",
    );
    expect(stepIndex(release, "Classify release state")).toBeLessThan(stepIndex(release, PUBLISH));
  });

  it("refuses a stable release without GO immediately before the publish action", () => {
    const guard = "Require General Availability GO for a stable release";
    const step = release.steps[stepIndex(release, guard)]!;

    expect(stepIndex(release, guard)).toBe(stepIndex(release, PUBLISH) - 1);
    expect(step.if).toBe(
      "steps.state.outputs.stable == 'true' && needs.general-availability.outputs.verdict != 'GO'",
    );
    expect(step.run).toContain("exit 1");
  });

  it("keeps the RC authorization gate unchanged", () => {
    const rc = release.steps.find((step) => step.name === "Authorize release candidate")!;

    expect(rc.run).toBe(
      "node --experimental-strip-types tools/release/rc-readiness.ts --phase=pre --publishing",
    );
    expect(rc.if).toBe(
      "steps.state.outputs.state == 'PUBLISH_REQUIRED' && steps.state.outputs.release-candidate == 'true'",
    );
    expect(stepIndex(release, "Authorize release candidate")).toBeLessThan(
      stepIndex(release, PUBLISH),
    );
  });
});

describe("GA catalog names exist in their workflows", () => {
  const slots = GA_CRITERIA.flatMap((criterion) =>
    criterion.slots
      .filter(({ spec }) => spec.kind === "hosted-run" && spec.source === "strata")
      .map(({ key, spec }) => ({ id: `${criterion.id}.${key}`, spec: spec as HostedRunSlot })),
  );

  it.each(slots.filter(({ spec }) => spec.workflow !== PERSISTENT_NODE_ROLLBACK_WORKFLOW))(
    "$id",
    ({ spec }) => {
      const parsed = parse(readFileSync(spec.workflow!, "utf8")) as {
        jobs: Record<string, Job & { name?: string }>;
      };
      const jobs = Object.entries(parsed.jobs).flatMap(([id, job]) =>
        jobNames(job, id).map((name) => ({ name, job })),
      );

      if (spec.jobs !== "all") {
        for (const name of spec.jobs) expect(jobs.map((job) => job.name)).toContain(name);
      }

      const steps = jobs
        .filter((job) => spec.jobs === "all" || spec.jobs.includes(job.name))
        .flatMap(({ job }) => job.steps.map((step) => step.name));

      for (const name of spec.steps ?? []) expect(steps).toContain(name);
    },
  );

  it("names a persistent-Node rollback workflow that does not exist yet, so no run can satisfy it", () => {
    expect(existsSync(PERSISTENT_NODE_ROLLBACK_WORKFLOW)).toBe(false);
    expect(slots.some(({ spec }) => spec.workflow === PERSISTENT_NODE_ROLLBACK_WORKFLOW)).toBe(
      true,
    );
  });
});
