import { describe, expect, it } from "vitest";

import {
  lockImporters,
  lockPackageVersions,
  planLanes,
  tupleProblems,
} from "./qualification-lanes.ts";
import type { LaneInputs } from "./qualification-lanes.ts";
import type { VersionTuple } from "./registry-tuple.ts";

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

describe("planLanes", () => {
  it("manifests ahead of npm: the current published lane is NOT AVAILABLE and nothing is substituted", () => {
    const plan = planLanes(today);

    expect(plan.currentPublished.status).toBe("NOT AVAILABLE");
    expect(plan.currentPublished.versions).toBeUndefined();
    expect(plan.currentPublished.reason).toContain("@strata-sc/core@1.0.0-rc.2");
    expect(plan.problems).toEqual([]);
  });

  it("pending Changesets: the manifest version is not the candidate, whatever npm holds", () => {
    const plan = planLanes({
      ...today,
      published: npm("1.0.0-rc.0", "1.0.0-rc.2"),
      pendingChangesets: 2,
    });

    expect(plan.currentPublished.status).toBe("NOT AVAILABLE");
    expect(plan.currentPublished.reason).toMatch(/2 pending Changeset/);
  });

  it("a skipped unpublished prerelease is reported, and the newest published one is the line's latest", () => {
    const plan = planLanes(today);

    expect(plan.skipped).toEqual(["1.0.0-rc.1"]);
    expect(plan.latestPublished).toEqual(tuple("1.0.0-rc.0"));
  });

  it("the historical frozen candidate runs RC0 with the harness the ledger names, never the current one", () => {
    const plan = planLanes(today);

    expect(plan.historical).toMatchObject({
      status: "RUN",
      harnessSha: HARNESS,
      versions: tuple("1.0.0-rc.0"),
    });
    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.currentFrozen.reason).toContain("historical lane's input");
  });

  it("the current source-packed candidate always runs, on the manifest version, without npm", () => {
    const plan = planLanes({ ...today, published: npm() });

    expect(plan.sourcePacked).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.2") });
  });

  it("selects the manifest version once it is published, and the frozen capture once it is of that version", () => {
    const plan = planLanes({
      ...today,
      published: npm("1.0.0-rc.0", "1.0.0-rc.2"),
      frozen: { id: "aaaa", versions: tuple("1.0.0-rc.2") },
    });

    expect(plan.currentPublished).toMatchObject({ status: "RUN", versions: tuple("1.0.0-rc.2") });
    expect(plan.currentFrozen.status).toBe("RUN");
    expect(plan.latestPublished).toEqual(tuple("1.0.0-rc.2"));
    expect(plan.skipped).toEqual(["1.0.0-rc.1"]);
  });

  it("a partial publication is NOT AVAILABLE, naming exactly what is missing", () => {
    const plan = planLanes({
      ...today,
      published: { ...npm("1.0.0-rc.0", "1.0.0-rc.2"), "@strata-sc/analog": ["1.0.0-rc.0"] },
    });

    expect(plan.currentPublished.status).toBe("NOT AVAILABLE");
    expect(plan.currentPublished.reason).toBe(
      "@strata-sc/analog@1.0.0-rc.2 not on npm; nothing is substituted",
    );
    expect(plan.latestPublished).toEqual(tuple("1.0.0-rc.0"));
  });

  it("missing candidate artifacts: a ledger record npm does not have fails the plan", () => {
    const plan = planLanes({ ...today, published: npm("0.2.2") });

    expect(plan.historical.status).toBe("NOT AVAILABLE");
    expect(plan.problems.join("\n")).toMatch(/historical-binding: .*1\.0\.0-rc\.0 as published/);
  });

  it("a capture of unpublished versions fails the plan instead of running", () => {
    const plan = planLanes({ ...today, frozen: { id: "bbbb", versions: tuple("1.0.0-rc.2") } });

    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.problems.join("\n")).toMatch(/frozen-unpublished/);
  });

  it("a capture of the ledger's versions that is not the qualified capture fails the plan", () => {
    const plan = planLanes({ ...today, frozen: { id: "cccc", versions: tuple("1.0.0-rc.0") } });

    expect(plan.problems.join("\n")).toMatch(/the ledger qualified capture 2fc5213b0a046580/);
  });

  it("an incomplete ledger record or a short harness commit fails the plan", () => {
    expect(
      planLanes({ ...today, ledgerPublished: { ...today.ledgerPublished!, harnessSha: "857fa82" } })
        .problems,
    ).toHaveLength(1);
    expect(
      planLanes({ ...today, ledgerPublished: { harnessSha: HARNESS, versions: {} } }).historical
        .status,
    ).toBe("NOT AVAILABLE");
  });

  it("wrong framework tuple: the fixed group must share one exact version", () => {
    const plan = planLanes({
      ...today,
      manifest: { ...tuple("1.0.0-rc.2"), "@strata-sc/analog": "1.0.0-rc.1" },
    });

    expect(plan.problems.join("\n")).toMatch(/wrong-tuple: the fixed release group/);
  });

  it("without a ledger or a capture nothing historical runs, and that is not a failure", () => {
    const plan = planLanes({ ...today, ledgerPublished: undefined, frozen: undefined });

    expect(plan.historical.status).toBe("NOT AVAILABLE");
    expect(plan.currentFrozen.status).toBe("NOT AVAILABLE");
    expect(plan.problems).toEqual([]);
  });
});

const LOCK = `lockfileVersion: '9.0'

importers:

  apps/fixture:
    dependencies:
      '@angular/core':
        specifier: ^22.3.2
        version: 22.3.2(@angular/compiler@22.3.2)(rxjs@7.8.2)
      '@strata-sc/core':
        specifier: workspace:*
        version: link:../../packages/core
    devDependencies:
      typescript:
        specifier: ~6.0.0
        version: 6.0.3

  apps/other:
    devDependencies:
      typescript:
        specifier: 5.9.2
        version: 5.9.2

  packages/experiment:
    dependencies:
      h3:
        specifier: ^2.0.1-rc.1
        version: 2.0.1-rc.32(crossws@0.4.17)

packages:

  '@angular/core@22.3.2':
    resolution: {integrity: sha512-x}

  rolldown@1.3.4:
    resolution: {integrity: sha512-y}

  rolldown@1.3.1:
    resolution: {integrity: sha512-z}
`;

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

describe("framework tuple check", () => {
  it("reads each importer's direct versions without peer suffixes, and package versions", () => {
    expect(lockImporters(LOCK).get("apps/fixture")).toEqual(
      new Map([
        ["@angular/core", "22.3.2"],
        ["@strata-sc/core", "link:../../packages/core"],
        ["typescript", "6.0.3"],
      ]),
    );
    expect(lockPackageVersions(LOCK, "rolldown")).toEqual(["1.3.1", "1.3.4"]);
  });

  it("refuses a workspace that resolves another version anywhere, and accepts the exact tuple", () => {
    expect(
      tupleProblems(LOCK, {
        direct: { "@angular/core": "22.3.2", typescript: "6.0.3" },
        transitive: { rolldown: ["1.3.4", "1.3.1"] },
      }),
    ).toEqual(["wrong-tuple: apps/other resolves typescript@5.9.2, the tuple says 6.0.3"]);
    expect(
      tupleProblems(LOCK, {
        direct: { "@angular/core": "22.3.2" },
        transitive: { rolldown: ["1.3.4"] },
      }),
    ).toEqual(["wrong-tuple: the lockfile has rolldown@1.3.1, 1.3.4, the tuple says 1.3.4"]);
  });

  it("names a tuple package no importer declares, and skips exempt importers", () => {
    expect(tupleProblems(LOCK, { direct: { vite: "8.4.1" }, transitive: {} })).toEqual([
      "wrong-tuple: no workspace importer declares vite",
    ]);
    expect(
      tupleProblems(LOCK, {
        direct: { h3: "1.15.11" },
        transitive: {},
        exemptImporters: { "packages/experiment": "private" },
      }),
    ).toEqual(["wrong-tuple: no workspace importer declares h3"]);
  });
});
