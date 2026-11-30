/**
 * The development compatibility lane: the PUBLISHED Strata tuple, installed from npm, built with a
 * different exact Angular version than the one the release candidate was qualified on.
 *
 * It answers "does the published candidate still work with the Angular the workspace now uses?"
 * (docs/research/real-application-production-readiness.md, "Angular 22.3.0"). It never qualifies
 * the candidate: the frozen tuple (tests/full-stack-candidate) is not touched, a lane run is refused
 * in `--frozen` mode and never captured, and every Angular package moves together so the run cannot
 * pass on a mixed install.
 *
 *   STRATA_COMPAT_ANGULAR=22.3.0 pnpm test:full-stack-registry-consumer
 */
export const ANGULAR_LANE_ENV = "STRATA_COMPAT_ANGULAR";

/** The Angular major the published candidate declares (`peerDependencies` `^22.1.7`). */
const SUPPORTED_MAJOR = 22;

const EXACT_VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

/** The requested exact Angular version, or `undefined` when the lane is off. Throws on anything else. */
export function angularLane(env: NodeJS.ProcessEnv): string | undefined {
  const raw = env[ANGULAR_LANE_ENV];

  if (raw === undefined || raw === "") return undefined;

  const match = EXACT_VERSION.exec(raw);

  if (!match) {
    throw new Error(
      `${ANGULAR_LANE_ENV} must be one exact Angular version such as 22.3.0, not a range or tag: "${raw}"`,
    );
  }
  if (Number(match[1]) !== SUPPORTED_MAJOR) {
    throw new Error(
      `${ANGULAR_LANE_ENV}=${raw} is outside the Angular ${SUPPORTED_MAJOR} line the candidate declares`,
    );
  }

  return raw;
}

interface Manifest {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

/**
 * Moves every `@angular/*` dependency of the copied consumer to `version`, in both sections.
 * Returns what changed as `name from → to`, in manifest order. Nothing outside `@angular/` moves.
 */
export function applyAngularLane(manifest: Manifest, version: string): string[] {
  const changed: string[] = [];

  for (const section of [manifest.dependencies, manifest.devDependencies]) {
    for (const [name, from] of Object.entries(section)) {
      if (!name.startsWith("@angular/") || from === version) continue;
      section[name] = version;
      changed.push(`${name} ${from} → ${version}`);
    }
  }

  return changed;
}

/** Every `@angular/*` entry that does not name `version` exactly (empty when the lane applied). */
export function angularLaneProblems(manifest: Manifest, version: string): string[] {
  return [manifest.dependencies, manifest.devDependencies].flatMap((section) =>
    Object.entries(section)
      .filter(([name, spec]) => name.startsWith("@angular/") && spec !== version)
      .map(([name, spec]) => `${name}@${spec}`),
  );
}
