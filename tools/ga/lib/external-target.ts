/**
 * Inputs of .github/workflows/persistent-node-external.yml, checked before anything is probed. The version
 * names the run, so it must be the GA ledger's candidate; the target comes from the protected environment's
 * variables and a missing or unusable one fails the run.
 */

export interface ExternalTargetInputs {
  readonly version: string | undefined;
  readonly origin: string | undefined;
  readonly buildId: string | undefined;
}

const LOOPBACK = /^(localhost|.*\.localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1?\])$/;
/** Private and link-local literals: a runner cannot reach an external deployment through these. */
const PRIVATE =
  /^(10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|169\.254(\.\d+){2}|\[f[cde][0-9a-f]*:.*\])$/i;

export function externalTargetProblems(
  inputs: ExternalTargetInputs,
  candidate: string,
  /** The code-defined origin, once the maintainer approves one (ga-catalog.ts). */
  approved: string | null = null,
): string[] {
  const problems: string[] = [];
  const { version, origin, buildId } = inputs;

  if (version !== candidate) {
    problems.push(
      `the requested version ${JSON.stringify(version ?? "")} is not the GA candidate ${candidate}`,
    );
  }
  if (!buildId || buildId.trim() !== buildId) {
    problems.push("STRATA_PERSISTENT_NODE_BUILD_ID is missing or padded");
  }
  if (!origin) return [...problems, "STRATA_PERSISTENT_NODE_ORIGIN is missing"];

  let url: URL | null = null;

  try {
    url = new URL(origin);
  } catch {
    // reported below
  }
  // Exactly an origin: no path, query, fragment or credentials survives the round trip.
  if (!url || url.protocol !== "https:" || (origin !== url.origin && origin !== `${url.origin}/`)) {
    problems.push("STRATA_PERSISTENT_NODE_ORIGIN is not a bare https origin");
  } else if (LOOPBACK.test(url.hostname)) {
    problems.push("STRATA_PERSISTENT_NODE_ORIGIN is a loopback address, not an external target");
  } else if (PRIVATE.test(url.hostname)) {
    problems.push("STRATA_PERSISTENT_NODE_ORIGIN is a private address, not an external target");
  } else if (approved !== null && url.origin !== approved) {
    problems.push(`STRATA_PERSISTENT_NODE_ORIGIN is not the approved ${approved}`);
  }

  return problems;
}
