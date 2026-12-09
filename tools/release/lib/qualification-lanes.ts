import { TUPLE_PACKAGES } from "./registry-tuple.ts";
import type { TuplePackage, VersionTuple } from "./registry-tuple.ts";

/**
 * Which qualification lane can run against which artifacts, decided before any
 * lane installs anything. Three lanes never borrow each other's inputs:
 *
 * - **current source-packed**: the packages packed from this commit, on the proposed
 *   framework tuple. Always runnable; it never asks npm for the manifest version.
 * - **current published**: the manifest version, installed from npm. Runnable only
 *   when every package of the tuple is on npm at exactly that version. Otherwise it
 *   is NOT AVAILABLE, and nothing else is installed under its name.
 * - **historical published**: the tuple the RC ledger records as published, run by
 *   the harness commit the ledger names, with that commit's own lockfiles and tools.
 *   It qualifies what was published, never the current source.
 *
 * The frozen capture (`tests/full-stack-candidate`) belongs to the current lanes only
 * when it names the manifest version; otherwise it is the historical lane's input.
 */

export type LaneStatus = "RUN" | "NOT AVAILABLE";

export interface LaneInputs {
  /** Workspace manifest versions of the three packages. */
  readonly manifest: VersionTuple;
  /** Every version npm lists for each package. */
  readonly published: Readonly<Record<TuplePackage, readonly string[]>>;
  /** Non-empty Changesets waiting for the Version Packages PR. */
  readonly pendingChangesets: number;
  /** `published` of the RC ledger (`tools/release/rc-evidence.json`), when it records one. */
  readonly ledgerPublished?:
    | {
        readonly harnessSha?: string | undefined;
        readonly frozenId?: string | undefined;
        readonly versions: Partial<VersionTuple>;
      }
    | undefined;
  /** The committed frozen capture, when there is one. */
  readonly frozen?: { readonly id: string; readonly versions: Partial<VersionTuple> } | undefined;
}

export interface Lane {
  readonly status: LaneStatus;
  readonly versions?: VersionTuple;
  readonly reason: string;
}

export interface LanePlan {
  readonly sourcePacked: Lane;
  readonly currentPublished: Lane;
  readonly currentFrozen: Lane;
  readonly historical: Lane & { readonly harnessSha?: string; readonly frozenId?: string };
  /** The newest version of the manifest's release line that npm has for all three packages. */
  readonly latestPublished?: VersionTuple;
  /** Versions of the manifest's prerelease line that were never published, below the manifest. */
  readonly skipped: readonly string[];
  /** Inconsistent inputs. Any problem fails the plan: no lane may run on them. */
  readonly problems: readonly string[];
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+)\.(\d+))?$/;

interface Parsed {
  readonly core: string;
  readonly tag?: string;
  readonly n?: number;
}

function parse(version: string): Parsed | undefined {
  const m = SEMVER.exec(version);

  if (!m) return undefined;

  return m[4] === undefined
    ? { core: `${m[1]}.${m[2]}.${m[3]}` }
    : { core: `${m[1]}.${m[2]}.${m[3]}`, tag: m[4], n: Number(m[5]) };
}

const same = (a: Partial<VersionTuple>, b: VersionTuple): boolean =>
  TUPLE_PACKAGES.every((name) => a[name] === b[name]);

const onNpm = (inputs: LaneInputs, versions: Partial<VersionTuple>): TuplePackage[] =>
  TUPLE_PACKAGES.filter((name) => {
    const version = versions[name];

    return version === undefined || !inputs.published[name].includes(version);
  });

const describe = (versions: Partial<VersionTuple>): string => {
  const values = new Set(TUPLE_PACKAGES.map((name) => versions[name] ?? "(none)"));

  return values.size === 1
    ? [...values][0]!
    : TUPLE_PACKAGES.map((name) => `${name}@${versions[name] ?? "(none)"}`).join(", ");
};

const complete = (versions: Partial<VersionTuple>): VersionTuple | undefined =>
  TUPLE_PACKAGES.every((name) => versions[name] !== undefined)
    ? (versions as VersionTuple)
    : undefined;

export function planLanes(inputs: LaneInputs): LanePlan {
  const problems: string[] = [];
  const { manifest } = inputs;
  const manifestVersion = manifest["@strata-sc/core"];

  if (new Set(TUPLE_PACKAGES.map((name) => manifest[name])).size !== 1) {
    problems.push(
      `wrong-tuple: the fixed release group must share one version, the manifests say ${describe(manifest)}`,
    );
  }

  const parsed = parse(manifestVersion);

  if (!parsed) problems.push(`wrong-tuple: "${manifestVersion}" is not an exact release version`);

  // Newest version of the manifest's line (same core and prerelease tag) on npm for all three.
  const lineVersions = (inputs.published["@strata-sc/core"] ?? []).filter((version) => {
    const p = parse(version);

    return (
      p !== undefined &&
      parsed !== undefined &&
      p.core === parsed.core &&
      p.tag === parsed.tag &&
      TUPLE_PACKAGES.every((name) => inputs.published[name].includes(version))
    );
  });
  const latest = lineVersions.sort((a, b) => (parse(a)?.n ?? 0) - (parse(b)?.n ?? 0)).at(-1);
  const latestPublished =
    latest === undefined
      ? undefined
      : (Object.fromEntries(TUPLE_PACKAGES.map((name) => [name, latest])) as VersionTuple);

  const skipped: string[] = [];

  if (parsed?.tag !== undefined && parsed.n !== undefined) {
    for (let n = 0; n < parsed.n; n++) {
      const version = `${parsed.core}-${parsed.tag}.${String(n)}`;

      if (!lineVersions.includes(version)) skipped.push(version);
    }
  }

  const missing = onNpm(inputs, manifest);
  const currentPublished: Lane =
    inputs.pendingChangesets > 0
      ? {
          status: "NOT AVAILABLE",
          reason: `${String(inputs.pendingChangesets)} pending Changeset(s): the next version is decided by the Version Packages PR, and ${manifestVersion} is not the candidate`,
        }
      : missing.length === 0
        ? {
            status: "RUN",
            versions: manifest,
            reason: `${manifestVersion} is on npm for all three packages`,
          }
        : {
            status: "NOT AVAILABLE",
            reason: `${missing.map((name) => `${name}@${manifest[name]}`).join(", ")} not on npm; nothing is substituted`,
          };

  const frozen = inputs.frozen;
  let currentFrozen: Lane;

  if (!frozen) {
    currentFrozen = { status: "NOT AVAILABLE", reason: "no frozen capture is committed" };
  } else if (!same(frozen.versions, manifest)) {
    currentFrozen = {
      status: "NOT AVAILABLE",
      reason: `the frozen capture ${frozen.id} is of ${describe(frozen.versions)}, the manifests name ${manifestVersion}: it is the historical lane's input until a capture of the published ${manifestVersion} is committed`,
    };
  } else if (missing.length > 0) {
    problems.push(
      `frozen-unpublished: the frozen capture ${frozen.id} names ${manifestVersion}, which npm does not have`,
    );
    currentFrozen = { status: "NOT AVAILABLE", reason: "the capture names unpublished versions" };
  } else {
    currentFrozen = {
      status: "RUN",
      versions: manifest,
      reason: `the frozen capture ${frozen.id} is of the published ${manifestVersion}`,
    };
  }

  const ledger = inputs.ledgerPublished;
  let historical: LanePlan["historical"];

  if (!ledger) {
    historical = {
      status: "NOT AVAILABLE",
      reason: "the RC ledger records no published candidate",
    };
  } else {
    const versions = complete(ledger.versions);
    const absent = versions ? onNpm(inputs, versions) : [];

    if (!versions || !ledger.harnessSha || !/^[0-9a-f]{40}$/.test(ledger.harnessSha)) {
      problems.push(
        "historical-binding: the ledger's published record needs three versions and a full harness commit",
      );
      historical = { status: "NOT AVAILABLE", reason: "incomplete ledger record" };
    } else if (absent.length > 0) {
      problems.push(
        `historical-binding: the ledger records ${absent.map((name) => `${name}@${versions[name]}`).join(", ")} as published, and npm does not have it`,
      );
      historical = { status: "NOT AVAILABLE", reason: "the recorded publication is not on npm" };
    } else if (
      frozen &&
      ledger.frozenId &&
      same(frozen.versions, versions) &&
      frozen.id !== ledger.frozenId
    ) {
      problems.push(
        `historical-binding: the committed capture ${frozen.id} is of ${describe(versions)}, the ledger qualified capture ${ledger.frozenId}`,
      );
      historical = { status: "NOT AVAILABLE", reason: "capture and ledger disagree" };
    } else {
      historical = {
        status: "RUN",
        versions,
        harnessSha: ledger.harnessSha,
        ...(ledger.frozenId ? { frozenId: ledger.frozenId } : {}),
        reason: `published ${describe(versions)}, run by its own harness ${ledger.harnessSha.slice(0, 12)}`,
      };
    }
  }

  return {
    sourcePacked: {
      status: "RUN",
      versions: manifest,
      reason: `packed from this commit (manifests ${manifestVersion}); never fetched from npm`,
    },
    currentPublished,
    currentFrozen,
    historical,
    ...(latestPublished ? { latestPublished } : {}),
    skipped,
    problems,
  };
}

/** The tuple of `tools/release/rc-tuple.json`: exact versions the workspace must resolve. */
export interface FrameworkTuple {
  /** Direct dependencies: every workspace importer that declares one must resolve this version. */
  readonly direct: Readonly<Record<string, string>>;
  /** Transitive packages: each listed version must be in the lockfile, and no other. */
  readonly transitive: Readonly<Record<string, readonly string[]>>;
  /** Workspace importers outside the tuple (private experiments), with the reason. */
  readonly exemptImporters?: Readonly<Record<string, string>>;
}

/** Each importer's direct dependencies, `name → resolved version`, from a pnpm v9 lockfile. */
export function lockImporters(lock: string): Map<string, Map<string, string>> {
  const importers = new Map<string, Map<string, string>>();
  const section = lock.slice(lock.indexOf("\nimporters:\n"), lock.indexOf("\npackages:\n"));
  let importer: Map<string, string> | undefined;
  let name: string | undefined;

  for (const line of section.split("\n")) {
    const top = /^ {2}(\S[^:]*):/.exec(line);
    const dep = /^ {6}'?([^':]+)'?:\s*$/.exec(line);
    const version = /^ {8}version: ([^(\s]+)/.exec(line);

    if (top) {
      importer = new Map();
      importers.set(top[1]!, importer);
    } else if (dep) {
      name = dep[1];
    } else if (version && importer && name) {
      importer.set(name, version[1]!);
    }
  }

  return importers;
}

/** Versions of `name` in the lockfile's `packages:` section. */
export function lockPackageVersions(lock: string, name: string): string[] {
  const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const pattern = new RegExp(`^ {2}'?${escaped}@([^:('\\s]+)`, "gm");
  const packages = lock.slice(lock.indexOf("\npackages:\n"));

  return [...new Set([...packages.matchAll(pattern)].map((m) => m[1]!))].sort();
}

/** Every way the lockfile differs from the tuple; empty when it resolves exactly the tuple. */
export function tupleProblems(lock: string, tuple: FrameworkTuple): string[] {
  const problems: string[] = [];
  const importers = lockImporters(lock);

  for (const [name, expected] of Object.entries(tuple.direct)) {
    let declared = 0;

    for (const [importer, deps] of importers) {
      if (tuple.exemptImporters?.[importer] !== undefined) continue;

      const actual = deps.get(name);

      if (actual === undefined || actual.startsWith("link:")) continue;
      declared++;
      if (actual !== expected) {
        problems.push(
          `wrong-tuple: ${importer} resolves ${name}@${actual}, the tuple says ${expected}`,
        );
      }
    }
    if (declared === 0) problems.push(`wrong-tuple: no workspace importer declares ${name}`);
  }

  for (const [name, expected] of Object.entries(tuple.transitive)) {
    const actual = lockPackageVersions(lock, name);
    const want = [...expected].sort();

    if (actual.join(",") !== want.join(",")) {
      problems.push(
        `wrong-tuple: the lockfile has ${name}@${actual.join(", ") || "(none)"}, the tuple says ${want.join(", ")}`,
      );
    }
  }

  return problems;
}
