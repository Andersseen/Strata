import { describe, expect, it } from "vitest";

import { DEFAULT_PAIR, selectedPair } from "./lib/upgrade-rollback.ts";
import {
  candidateProblems,
  parseTupleInput,
  selectTransition,
  transitionProblems,
  tupleLabel,
} from "./lib/upgrade-transition.ts";
import type { TransitionRecord, UpgradeEvidence } from "./lib/upgrade-transition.ts";

const RC0 = parseTupleInput("1.0.0-rc.0");
const RC4 = parseTupleInput("1.0.0-rc.4");
const BASELINE = parseTupleInput("0.2.2/0.13.0/0.17.0");
const integrity = (seed: string): string => `sha512-${Buffer.from(seed).toString("base64")}`;
const installed = (tuple: typeof RC4): TransitionRecord["installed"]["a"] =>
  Object.fromEntries(
    Object.entries(tuple).map(([name, version]) => [
      name,
      { version, integrity: integrity(`${name}@${version}`) },
    ]),
  ) as TransitionRecord["installed"]["a"];

/** The evidence a successful deployed run of A → B → A writes. */
function deployedEvidence(
  a: typeof RC4,
  b: typeof RC4,
  source: TransitionRecord["source"] = { a: "explicit", b: "explicit" },
): UpgradeEvidence {
  return {
    transition: {
      requested: { a, b },
      source,
      installed: { a: installed(a), b: installed(b) },
      buildIds: { a: "upgrade-a-2026.11.6", b: "upgrade-b-2026.11.7" },
      artifacts: { a: "digest-a", b: "digest-b" },
    },
    deployment: {
      kind: "DEPLOYED",
      verdict: "GO",
      deployments: [
        {
          step: "D1 deploy A",
          side: "a",
          artifact: "digest-a",
          url: "https://1.example.pages.dev",
        },
        {
          step: "D3 deploy B",
          side: "b",
          artifact: "digest-b",
          url: "https://2.example.pages.dev",
        },
        {
          step: "D8 restore A",
          side: "a",
          artifact: "digest-a",
          url: "https://3.example.pages.dev",
        },
      ],
    },
    deploymentVerdicts: { "LOCAL REHEARSAL": "GO", DEPLOYED: "GO" },
  };
}

describe("candidate-aware upgrade/rollback selection", () => {
  it("keeps the historical 0.x → RC0 transition reproducible from an empty selection", () => {
    const selection = selectTransition({});

    expect(selection.pair).toEqual(DEFAULT_PAIR);
    expect(selection.pair).toEqual(selectedPair({}));
    expect(selection.pair.a).toEqual(BASELINE);
    expect(selection.pair.b).toEqual(RC0);
    expect(selection.source).toEqual({ a: "default", b: "default" });
  });

  it("still honours the per-package historical inputs, recorded as explicit", () => {
    const selection = selectTransition({
      STRATA_UPGRADE_A_SERVER_COMPONENTS_VERSION: "0.16.0",
      STRATA_UPGRADE_B_CORE_VERSION: "0.2.2",
      STRATA_UPGRADE_B_ANALOG_VERSION: "0.13.0",
      STRATA_UPGRADE_B_SERVER_COMPONENTS_VERSION: "0.17.0",
    });

    expect(selection.pair.a["@strata-sc/server-components"]).toBe("0.16.0");
    expect(selection.pair.b).toEqual(BASELINE);
    expect(selection.source).toEqual({ a: "explicit", b: "explicit" });
  });

  it("honours an explicit RC0 → RC4 selection", () => {
    const selection = selectTransition({
      STRATA_UPGRADE_A_TUPLE: "1.0.0-rc.0",
      STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4",
    });

    expect(selection.pair).toEqual({ a: RC0, b: RC4 });
    expect(selection.source).toEqual({ a: "explicit", b: "explicit" });
    expect(tupleLabel(selection.pair.b)).toBe("1.0.0-rc.4");
  });

  it("honours an explicit 0.x baseline → RC4 selection, a distinct transition", () => {
    const selection = selectTransition({
      STRATA_UPGRADE_A_TUPLE: "0.2.2/0.13.0/0.17.0",
      STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4",
    });

    expect(selection.pair).toEqual({ a: BASELINE, b: RC4 });
    expect(tupleLabel(selection.pair.a)).toBe("0.2.2/0.13.0/0.17.0");
  });

  it("refuses a dist-tag, a range or a wrong number of versions", () => {
    expect(() => selectTransition({ STRATA_UPGRADE_B_TUPLE: "next" })).toThrow(/exact version/);
    expect(() => selectTransition({ STRATA_UPGRADE_B_TUPLE: "^1.0.0-rc.4" })).toThrow(
      /exact version/,
    );
    expect(() => selectTransition({ STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4/1.0.0-rc.4" })).toThrow(
      /names 2 versions/,
    );
  });

  it("refuses a mixed candidate tuple, whichever way it is given", () => {
    expect(candidateProblems(parseTupleInput("1.0.0-rc.4/1.0.0-rc.0/1.0.0-rc.4"))).toHaveLength(1);
    expect(() =>
      selectTransition({ STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4/1.0.0-rc.4/1.0.0-rc.0" }),
    ).toThrow(/mixed candidate tuple/);
    // RC0 default B with only server-components moved to RC4: mixed, refused.
    expect(() =>
      selectTransition({ STRATA_UPGRADE_B_SERVER_COMPONENTS_VERSION: "1.0.0-rc.4" }),
    ).toThrow(/mixed candidate tuple/);
    // The 0.x baseline was never lockstep and stays valid.
    expect(candidateProblems(BASELINE)).toEqual([]);
  });

  it("refuses two sources for one side and a transition onto itself", () => {
    expect(() =>
      selectTransition({
        STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4",
        STRATA_UPGRADE_B_CORE_VERSION: "1.0.0-rc.4",
      }),
    ).toThrow(/both set/);
    expect(() =>
      selectTransition({
        STRATA_UPGRADE_A_TUPLE: "1.0.0-rc.4",
        STRATA_UPGRADE_B_TUPLE: "1.0.0-rc.4",
      }),
    ).toThrow(/no transition/);
  });
});

describe("executed transition evidence", () => {
  const rc4 = { a: RC0, b: RC4, deployed: true } as const;

  it("accepts a deployed RC0 → RC4 → RC0 run that installed exactly RC4", () => {
    expect(transitionProblems(deployedEvidence(RC0, RC4), rc4)).toEqual([]);
  });

  it("never lets the default pair satisfy an explicit RC4 expectation", () => {
    const fallback = deployedEvidence(BASELINE, RC0, { a: "default", b: "default" });
    const problems = transitionProblems(fallback, rc4);

    expect(problems.some((p) => /default pair/.test(p))).toBe(true);
    expect(
      problems.some((p) => /installed @strata-sc\/core@1.0.0-rc.0, expected 1.0.0-rc.4/.test(p)),
    ).toBe(true);
  });

  it("refuses a run whose installed package differs from the request", () => {
    const evidence = deployedEvidence(RC0, RC4);
    const wrong = {
      ...evidence,
      transition: {
        ...evidence.transition!,
        installed: {
          ...evidence.transition!.installed,
          b: {
            ...evidence.transition!.installed.b,
            "@strata-sc/analog": { version: "1.0.0-rc.0", integrity: integrity("x") },
          },
        },
      },
    };

    expect(transitionProblems(wrong, rc4)).toEqual([
      "release B installed @strata-sc/analog@1.0.0-rc.0, expected 1.0.0-rc.4",
    ]);
  });

  it("requires the registry integrity of every installed package", () => {
    const evidence = deployedEvidence(RC0, RC4);
    const missing = {
      ...evidence,
      transition: {
        ...evidence.transition!,
        installed: {
          ...evidence.transition!.installed,
          b: {
            ...evidence.transition!.installed.b,
            "@strata-sc/core": { version: "1.0.0-rc.4", integrity: "" },
          },
        },
      },
    };

    expect(transitionProblems(missing, rc4)).toEqual([
      "release B @strata-sc/core: no sha512 registry integrity recorded",
    ]);
  });

  it("does not report a local rehearsal as a deployed rollback", () => {
    const evidence = deployedEvidence(RC0, RC4);
    const rehearsal = {
      ...evidence,
      deployment: { ...evidence.deployment, kind: "LOCAL REHEARSAL" },
      deploymentVerdicts: {
        "LOCAL REHEARSAL": "GO",
        DEPLOYED: "NOT RUN (missing Cloudflare credentials)",
      },
    };

    expect(transitionProblems(rehearsal, rc4)).toEqual([
      "the deployment phase was LOCAL REHEARSAL: a local rehearsal is not a deployed rollback",
    ]);
    // The same evidence is enough for a local (non-deployed) check of the selection.
    expect(transitionProblems(rehearsal, { ...rc4, deployed: false })).toEqual([]);
  });

  it("requires A → B → A's retained artifact, in that order", () => {
    const evidence = deployedEvidence(RC0, RC4);
    const [d1, d3, d8] = evidence.deployment!.deployments!;
    const rebuilt = {
      ...evidence,
      deployment: {
        ...evidence.deployment,
        deployments: [d1!, d3!, { ...d8!, artifact: "rebuilt" }],
      },
    };
    const reordered = {
      ...evidence,
      deployment: { ...evidence.deployment, deployments: [d3!, d1!, d8!] },
    };

    expect(transitionProblems(rebuilt, rc4)).toContain(
      "the rollback did not restore release A's retained artifact (digest differs)",
    );
    expect(transitionProblems(reordered, rc4)[0]).toMatch(/activation order was D3 deploy B/);
  });

  it("refuses a deployed NO-GO and a run without a transition record", () => {
    const evidence = deployedEvidence(RC0, RC4);

    expect(
      transitionProblems({ ...evidence, deploymentVerdicts: { DEPLOYED: "NO-GO" } }, rc4),
    ).toEqual(["the deployed verdict is NO-GO, not GO"]);
    expect(transitionProblems({}, rc4)).toEqual(["the evidence has no executed transition record"]);
  });
});
