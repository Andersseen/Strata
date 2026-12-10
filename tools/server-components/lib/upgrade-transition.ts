import { TUPLE_PACKAGES } from "../../release/lib/registry-tuple.ts";
import type { TuplePackage, VersionTuple } from "../../release/lib/registry-tuple.ts";
import { isExactVersion } from "../../release/lib/registry-version.ts";

import { DEFAULT_PAIR, pairEnvName, selectedPair } from "./upgrade-rollback.ts";
import type { Side } from "./upgrade-rollback.ts";

/**
 * Candidate-aware selection and verification of the deployed upgrade/rollback transition
 * (`pnpm test:full-stack-registry-upgrade-rollback`, the `upgrade-rollback` source of
 * .github/workflows/full-stack-deployed-cloudflare.yml). Private to the repo.
 *
 * `DEFAULT_PAIR` stays the historical 0.x → 1.0.0-rc.0 transition and is still what an empty
 * selection runs. What this module adds is the ability to NAME a transition — release A and
 * release B as whole tuples — and to prove afterwards that the run executed exactly that
 * transition, so a run that silently fell back to the default pair (RC0) can never be read as
 * the qualification of another candidate (RC4).
 *
 *   STRATA_UPGRADE_A_TUPLE / STRATA_UPGRADE_B_TUPLE
 *     "1.0.0-rc.4"                  all three packages at that exact version
 *     "0.2.2/0.13.0/0.17.0"         core / analog / server-components, in that order
 *
 * A tuple input and a per-package STRATA_UPGRADE_<SIDE>_<PACKAGE>_VERSION for the same side are
 * refused together: one side has one source.
 */

export type SelectionSource = "default" | "explicit";

export interface TransitionSelection {
  readonly pair: Readonly<Record<Side, VersionTuple>>;
  /** Per side: did any input name it, or is it DEFAULT_PAIR's? */
  readonly source: Readonly<Record<Side, SelectionSource>>;
}

export const tupleEnvName = (side: Side): string => `STRATA_UPGRADE_${side.toUpperCase()}_TUPLE`;

const ORDER = "core/analog/server-components";

/** One exact version for all three packages, or three exact versions in core/analog/server-components order. */
export function parseTupleInput(value: string): VersionTuple {
  const parts = value.trim().split("/");
  const versions =
    parts.length === 1 ? TUPLE_PACKAGES.map(() => parts[0]!) : parts.map((part) => part.trim());

  if (versions.length !== TUPLE_PACKAGES.length) {
    throw new Error(
      `"${value}" names ${versions.length} versions; give one exact version or three (${ORDER})`,
    );
  }

  const tuple = Object.fromEntries(
    TUPLE_PACKAGES.map((name, index) => {
      const version = versions[index]!;

      if (!isExactVersion(version)) {
        throw new Error(`${name}: "${version}" is not an exact version (no dist-tag or range)`);
      }

      return [name, version];
    }),
  ) as VersionTuple;

  return tuple;
}

const isCandidateVersion = (version: string): boolean => {
  const major = Number(version.split(".")[0]);

  return major >= 1 && version.includes("-");
};

/**
 * Since 1.0 the three packages are one Changesets `fixed` group: a 1.x prerelease is published
 * in lockstep. A side that holds any 1.x prerelease must hold the same version for all three.
 * (The 0.x line was never lockstep; the stable baseline 0.2.2 / 0.13.0 / 0.17.0 stays valid.)
 */
export function candidateProblems(tuple: VersionTuple): string[] {
  const versions = TUPLE_PACKAGES.map((name) => tuple[name]);

  if (!versions.some(isCandidateVersion)) return [];
  if (new Set(versions).size === 1) return [];

  return [
    `mixed candidate tuple ${TUPLE_PACKAGES.map((n) => `${n}@${tuple[n]}`).join(", ")}: a 1.x prerelease is published in lockstep`,
  ];
}

/** The selection the runner executes. Throws on any unusable input, before anything is installed. */
export function selectTransition(env: NodeJS.ProcessEnv): TransitionSelection {
  const sides = ["a", "b"] as const;
  const perPackage = (side: Side): string[] =>
    TUPLE_PACKAGES.map((name) => pairEnvName(side, name)).filter((key) => !!env[key]);
  const pair = {} as Record<Side, VersionTuple>;
  const source = {} as Record<Side, SelectionSource>;
  const fromPackages = selectedPair(env);

  for (const side of sides) {
    const tupleInput = env[tupleEnvName(side)]?.trim();
    const packages = perPackage(side);

    if (tupleInput && packages.length > 0) {
      throw new Error(
        `release ${side.toUpperCase()}: ${tupleEnvName(side)} and ${packages.join(", ")} are both set; use one`,
      );
    }
    if (tupleInput) {
      try {
        pair[side] = parseTupleInput(tupleInput);
      } catch (error) {
        throw new Error(
          `release ${side.toUpperCase()} (${tupleEnvName(side)}): ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
      source[side] = "explicit";
    } else {
      pair[side] = fromPackages[side];
      source[side] = packages.length > 0 ? "explicit" : "default";
    }

    const problems = candidateProblems(pair[side]);

    if (problems.length > 0) {
      throw new Error(`release ${side.toUpperCase()}: ${problems.join("; ")}`);
    }
  }
  if (TUPLE_PACKAGES.every((name) => pair.a[name] === pair.b[name])) {
    throw new Error("release A and release B are the same tuple: there is no transition");
  }

  return { pair, source };
}

export const tupleLabel = (tuple: VersionTuple): string => {
  const versions = TUPLE_PACKAGES.map((name) => tuple[name]);

  return new Set(versions).size === 1 ? versions[0]! : versions.join("/");
};

// ---------------------------------------------------------------------------
// The executed transition, as recorded in the evidence file, and what it may prove

/** What the runner records under `evidence.transition`. */
export interface TransitionRecord {
  readonly requested: Readonly<Record<Side, VersionTuple>>;
  readonly source: Readonly<Record<Side, SelectionSource>>;
  /** Per side, per package: the version and integrity of the copy actually in node_modules / the lock. */
  readonly installed: Readonly<
    Record<Side, Readonly<Record<TuplePackage, { version: string; integrity: string }>>>
  >;
  readonly buildIds: Readonly<Record<Side, string>>;
  /** The cloudflare artifacts that were built: dist tree digests. */
  readonly artifacts: Readonly<Record<Side, string>>;
}

export interface DeploymentEntry {
  readonly step: string;
  readonly side: Side;
  /** The dist tree digest handed to the deployment. */
  readonly artifact?: string;
  readonly url?: string;
  readonly immutable?: string;
  readonly id?: string;
}

export interface UpgradeEvidence {
  readonly transition?: TransitionRecord;
  readonly deployment?: {
    readonly kind?: string;
    readonly verdict?: string;
    readonly deployments?: readonly DeploymentEntry[];
  };
  readonly deploymentVerdicts?: Readonly<Record<string, string>>;
}

export interface Expectation {
  readonly a?: VersionTuple;
  readonly b: VersionTuple;
  /** DEPLOYED: the run must have deployed to Cloudflare; a local rehearsal is refused. */
  readonly deployed: boolean;
}

/** The activation order the deployment phase must have executed: A, B, A's retained artifact. */
export const ACTIVATION_ORDER: readonly { readonly side: Side; readonly prefix: string }[] = [
  { side: "a", prefix: "D1" },
  { side: "b", prefix: "D3" },
  { side: "a", prefix: "D8" },
];

/**
 * Does this evidence file prove the requested transition? Empty = yes. A default-pair run
 * never proves an explicit expectation, even when the versions happen to coincide: the request
 * must have reached the runner.
 */
export function transitionProblems(evidence: UpgradeEvidence, expected: Expectation): string[] {
  const problems: string[] = [];
  const record = evidence.transition;

  if (!record) return ["the evidence has no executed transition record"];

  const sides: Side[] = expected.a ? ["a", "b"] : ["b"];

  for (const side of sides) {
    const want = expected[side]!;
    const label = side.toUpperCase();

    if (record.source[side] !== "explicit") {
      problems.push(
        `release ${label} was the default pair (${tupleLabel(DEFAULT_PAIR[side])}), not the requested ${tupleLabel(want)}`,
      );
    }
    for (const name of TUPLE_PACKAGES) {
      if (record.requested[side][name] !== want[name]) {
        problems.push(
          `release ${label} requested ${name}@${record.requested[side][name]}, expected ${want[name]}`,
        );
      }

      const installed = record.installed[side]?.[name];

      if (!installed || installed.version !== want[name]) {
        problems.push(
          `release ${label} installed ${name}@${installed?.version ?? "(nothing)"}, expected ${want[name]}`,
        );
      }
      if (!installed || !/^sha512-[A-Za-z0-9+/]+=*$/.test(installed.integrity)) {
        problems.push(`release ${label} ${name}: no sha512 registry integrity recorded`);
      }
    }
    if (!record.buildIds[side]) problems.push(`release ${label} has no build id`);
  }
  if (record.buildIds.a && record.buildIds.a === record.buildIds.b) {
    problems.push("releases A and B share one build id");
  }

  if (!expected.deployed) return problems;

  const deployment = evidence.deployment;

  if (deployment?.kind !== "DEPLOYED") {
    problems.push(
      `the deployment phase was ${deployment?.kind ?? "absent"}: a local rehearsal is not a deployed rollback`,
    );

    return problems;
  }
  if (evidence.deploymentVerdicts?.["DEPLOYED"] !== "GO" || deployment.verdict !== "GO") {
    problems.push(
      `the deployed verdict is ${evidence.deploymentVerdicts?.["DEPLOYED"] ?? "missing"}, not GO`,
    );
  }

  const entries = deployment.deployments ?? [];
  const activations = ACTIVATION_ORDER.map(({ side, prefix }) => ({
    side,
    prefix,
    entry: entries.find((entry) => entry.step.startsWith(`${prefix} `)),
  }));

  if (entries.map((entry) => entry.step.split(" ")[0]).join(",") !== "D1,D3,D8") {
    problems.push(
      `activation order was ${entries.map((e) => e.step).join(" → ") || "(none)"}, expected D1 A → D3 B → D8 restore A`,
    );
  }
  for (const { side, prefix, entry } of activations) {
    if (!entry) continue;
    if (entry.side !== side) {
      problems.push(`${prefix} activated release ${entry.side.toUpperCase()}`);
    }
    if (!entry.url && !entry.immutable) problems.push(`${prefix} has no deployment identity`);
    if (entry.artifact !== record.artifacts[side]) {
      problems.push(
        `${prefix} deployed an artifact other than release ${side.toUpperCase()}'s build`,
      );
    }
  }

  const [first, , restore] = activations;

  if (first?.entry && restore?.entry) {
    if (restore.entry.artifact !== first.entry.artifact) {
      problems.push("the rollback did not restore release A's retained artifact (digest differs)");
    }
    if (restore.entry.url && restore.entry.url === first.entry.url) {
      problems.push("the rollback reports D1's deployment instead of a new activation");
    }
  }

  return problems;
}

/** One line per fact for the job summary and the ledger reviewer. */
export function describeTransition(evidence: UpgradeEvidence): string[] {
  const record = evidence.transition;

  if (!record) return ["no transition record"];

  const lines: string[] = [];

  for (const side of ["a", "b"] as const) {
    lines.push(
      `release ${side.toUpperCase()} (${record.source[side]}): ${TUPLE_PACKAGES.map((n) => `${n}@${record.installed[side]?.[n]?.version ?? "?"} ${record.installed[side]?.[n]?.integrity ?? "?"}`).join("; ")}; build ${record.buildIds[side]}; artifact ${record.artifacts[side] ?? "?"}`,
    );
  }
  lines.push(`deployment phase: ${evidence.deployment?.kind ?? "absent"}`);
  for (const entry of evidence.deployment?.deployments ?? []) {
    lines.push(
      `${entry.step}: release ${entry.side.toUpperCase()} ${entry.url ?? entry.immutable ?? "?"}${entry.id ? ` (${entry.id})` : ""} artifact ${entry.artifact ?? "?"}`,
    );
  }

  return lines;
}
