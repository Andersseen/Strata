/**
 * The record that binds publication to the exact artifacts that were verified: commit, version, build
 * inputs, tarball digests and the workflow execution. The publishing job refuses anything else.
 */

export interface ReleaseManifest {
  readonly schema: 1;
  readonly commit: string;
  readonly version: string;
  readonly runId: string;
  readonly runAttempt: string;
  readonly node: string;
  readonly inputsDigest: string;
  readonly packages: readonly {
    readonly name: string;
    readonly version: string;
    /** Path inside the pack directory. */
    readonly file: string;
    readonly integrity: string;
  }[];
}

export type Execution = Pick<ReleaseManifest, "commit" | "runId" | "runAttempt">;

export function releaseManifestProblems(
  manifest: ReleaseManifest,
  execution: Execution,
  /** The pack directory's publish plan: what `changeset publish --from-pack-dir` will publish. */
  plan: readonly { readonly name: string; readonly version: string; readonly file: string }[],
  integrityOf: (file: string) => string | null,
  /** Every tarball found in the pack directory, as a path inside it. Anything unrecorded is refused. */
  present: readonly string[] = [],
): string[] {
  const problems: string[] = [];

  if (manifest.schema !== 1) return ["unknown release manifest schema"];
  if (manifest.commit !== execution.commit) {
    problems.push(`artifacts are for ${manifest.commit}, this run publishes ${execution.commit}`);
  }
  if (manifest.runId !== execution.runId) {
    problems.push(`artifacts were prepared by run ${manifest.runId}, not ${execution.runId}`);
  }
  // A re-run of the publishing job reuses the artifacts an earlier attempt of the same run prepared.
  if (Number(manifest.runAttempt) > Number(execution.runAttempt)) {
    problems.push("artifacts claim a later attempt than this one");
  }

  const verified = new Map(manifest.packages.map((entry) => [entry.name, entry]));

  if (plan.length === 0) problems.push("the publish plan publishes nothing");
  for (const release of plan) {
    const entry = verified.get(release.name);

    if (!entry || entry.version !== release.version || entry.file !== release.file) {
      problems.push(`${release.name}@${release.version} in the publish plan was not verified`);
    }
  }
  for (const entry of manifest.packages) {
    const actual = integrityOf(entry.file);

    if (actual !== entry.integrity) {
      problems.push(
        `${entry.name}: ${entry.file} is ${actual ?? "missing"}, verified ${entry.integrity}`,
      );
    }
  }

  const recorded = new Set(manifest.packages.map((entry) => entry.file));

  for (const file of present) {
    if (!recorded.has(file)) problems.push(`${file} is in the pack directory but was not verified`);
  }

  return problems;
}

/** `publish-plan.json` of `changeset pack` (version 1). Anything unrecognized throws. */
export function plannedPublishes(
  source: string,
): { name: string; version: string; file: string }[] {
  const parsed = JSON.parse(source) as {
    version?: unknown;
    plan?: { kind?: string; name: string; version: string; tarball?: { path?: string } }[][];
  };

  if (parsed.version !== 1 || !Array.isArray(parsed.plan)) throw new Error("unknown publish plan");

  return parsed.plan
    .flat()
    .filter((release) => release.kind === "publish")
    .map((release) => {
      if (!release.tarball?.path) throw new Error(`${release.name} has no tarball in the plan`);

      return { name: release.name, version: release.version, file: release.tarball.path };
    });
}
