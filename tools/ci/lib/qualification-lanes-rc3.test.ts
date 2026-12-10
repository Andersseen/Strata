// Lives outside tools/release/ on purpose: that tree is the release pipeline
// (RELEASE_PIPELINE_PATHS), and a test-only change there would need its own acceptance.
import { describe, expect, it } from "vitest";

import { planLanes } from "../../release/lib/qualification-lanes.ts";
import type { LaneInputs } from "../../release/lib/qualification-lanes.ts";
import type { VersionTuple } from "../../release/lib/registry-tuple.ts";

const tuple = (version: string): VersionTuple => ({
  "@strata-sc/core": version,
  "@strata-sc/analog": version,
  "@strata-sc/server-components": version,
});
const npm = (...versions: string[]) => ({
  "@strata-sc/core": versions,
  "@strata-sc/analog": versions,
  "@strata-sc/server-components": versions,
});
const HARNESS = "857fa821254f9d99c97f9109e3def33847807bc0";

/** The repository on 2026-12-09: RC0 published, RC1 versioned and never published, manifests at RC2. */
const today: LaneInputs = {
  manifest: tuple("1.0.0-rc.2"),
  published: npm("0.2.2", "1.0.0-rc.0"),
  pendingChangesets: 0,
  ledgerPublished: {
    harnessSha: HARNESS,
    frozenId: "2fc5213b0a046580",
    versions: tuple("1.0.0-rc.0"),
  },
  frozen: { id: "2fc5213b0a046580", versions: tuple("1.0.0-rc.0") },
};

describe("the RC3 transition, state by state", () => {
  const rc0Ledger = today.ledgerPublished;

  it("A: RC0 published, RC2 in manifests, Changesets pending", () => {
    const plan = planLanes({ ...today, pendingChangesets: 3 });

    expect(plan.sourcePacked).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.2") });
    expect(plan.currentPublished.status).toBe("NOT AVAILABLE");
    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.historical).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.0") });
    expect(plan.problems).toEqual([]);
  });

  it("B: RC3 versioned, not published: source-packed only, RC1 and RC2 reported as skipped", () => {
    const plan = planLanes({ ...today, manifest: tuple("1.0.0-rc.3") });

    expect(plan.sourcePacked).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.3") });
    expect(plan.currentPublished.status).toBe("NOT AVAILABLE");
    expect(plan.currentPublished.versions).toBeUndefined();
    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.skipped).toEqual(["1.0.0-rc.1", "1.0.0-rc.2"]);
    expect(plan.historical).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.0") });
    expect(plan.problems).toEqual([]);
  });

  it("C: RC3 published, no capture yet: the published lane runs, the frozen lane does not", () => {
    const plan = planLanes({
      ...today,
      manifest: tuple("1.0.0-rc.3"),
      published: npm("0.2.2", "1.0.0-rc.0", "1.0.0-rc.3"),
    });

    expect(plan.currentPublished).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.3") });
    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.latestPublished).toEqual(tuple("1.0.0-rc.3"));
    expect(plan.historical).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.0") });
    expect(plan.problems).toEqual([]);
  });

  it("D: RC3 published and captured: the frozen lane runs on the RC3 capture, RC0 stays historical", () => {
    const plan = planLanes({
      ...today,
      manifest: tuple("1.0.0-rc.3"),
      published: npm("0.2.2", "1.0.0-rc.0", "1.0.0-rc.3"),
      frozen: { id: "rc3capture", versions: tuple("1.0.0-rc.3") },
      ledgerPublished: rc0Ledger,
    });

    expect(plan.currentFrozen.status).toBe("RUN");
    expect(plan.currentPublished).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.3") });
    expect(plan.historical.versions ?? tuple("1.0.0-rc.0")).not.toEqual(tuple("1.0.0-rc.3"));
  });
});
