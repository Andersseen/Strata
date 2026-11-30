/**
 * Issue #117 evidence from HOSTED GitHub Actions metadata, read-only.
 *
 * Release starts on `workflow_run: completed` of CI on main. GitHub does not record which CI run
 * triggered a Release run, so each Release run is paired with the main CI run whose completion
 * immediately precedes its creation (a bounded window, and only when that pairing is unambiguous).
 * The transition is then classified from the source CI run and the Release jobs' own results.
 *
 * Nothing here triggers, cancels or re-runs anything, and no publishing credential is involved.
 */

export interface CiRun {
  readonly id: number;
  readonly headSha: string;
  readonly event: string;
  readonly status: string;
  readonly conclusion: string | null;
  /** Last update; for a completed run, its completion. */
  readonly updatedAt: string;
}

export interface ReleaseRun {
  readonly id: number;
  readonly headSha: string;
  readonly createdAt: string;
  readonly conclusion: string | null;
  /** Job name → conclusion ("success", "failure", "skipped", …). */
  readonly jobs: Readonly<Record<string, string | null>>;
  /** The authorizer's refusal, when its log has one ("Release blocked: <reason>"). */
  readonly blockedReason?: string;
}

export type Transition =
  "success" | "failure" | "cancelled" | "stale-main" | "other-blocked" | "unpaired";

export interface ClassifiedRelease {
  readonly release: ReleaseRun;
  readonly source?: CiRun;
  readonly transition: Transition;
  /** True iff the job that can version or publish ran. */
  readonly publishStepReached: boolean;
}

export const AUTHORIZE_JOB = "Verify exact main CI result";
export const PUBLISH_JOB = "Version or publish";

/** A Release run is created within seconds of its trigger; anything slower is not paired. */
export const PAIRING_WINDOW_MS = 60_000;

export function pairSource(release: ReleaseRun, ciRuns: readonly CiRun[]): CiRun | undefined {
  const created = Date.parse(release.createdAt);
  const candidates = ciRuns.filter((run) => {
    const completed = Date.parse(run.updatedAt);

    return (
      run.event === "push" &&
      run.status === "completed" &&
      completed <= created &&
      created - completed <= PAIRING_WINDOW_MS
    );
  });

  return candidates.length === 1 ? candidates[0] : undefined;
}

export function classifyRelease(release: ReleaseRun, ciRuns: readonly CiRun[]): ClassifiedRelease {
  const source = pairSource(release, ciRuns);
  const publishStepReached =
    release.jobs[PUBLISH_JOB] !== undefined &&
    release.jobs[PUBLISH_JOB] !== "skipped" &&
    release.jobs[PUBLISH_JOB] !== null;
  const authorized = release.jobs[AUTHORIZE_JOB] === "success";
  const base = { release, publishStepReached, ...(source ? { source } : {}) };

  if (!source) return { ...base, transition: "unpaired" };
  if (authorized && source.conclusion === "success") return { ...base, transition: "success" };
  if (/no longer the current main head/.test(release.blockedReason ?? "")) {
    return { ...base, transition: "stale-main" };
  }
  if (/did not complete successfully/.test(release.blockedReason ?? "")) {
    if (source.conclusion === "cancelled") return { ...base, transition: "cancelled" };
    if (source.conclusion === "failure") return { ...base, transition: "failure" };
  }
  return { ...base, transition: "other-blocked" };
}

/**
 * The safety property issue #117 asks for: no Release run reached the publishing job unless its
 * source CI completed successfully and the authorizer accepted it.
 */
export function unsafeReleases(classified: readonly ClassifiedRelease[]): ClassifiedRelease[] {
  return classified.filter(
    (entry) =>
      entry.publishStepReached &&
      (entry.release.jobs[AUTHORIZE_JOB] !== "success" || entry.source?.conclusion !== "success"),
  );
}

/**
 * Releases created while a main CI run was still pending: by construction there are none, because
 * Release is only triggered on completion. A non-empty result would falsify that.
 */
export function releasesDuringPendingCi(
  releases: readonly ReleaseRun[],
  pending: readonly { readonly headSha: string; readonly createdAt: string }[],
): ReleaseRun[] {
  return releases.filter((release) =>
    pending.some(
      (run) =>
        run.headSha === release.headSha &&
        Date.parse(release.createdAt) >= Date.parse(run.createdAt),
    ),
  );
}
