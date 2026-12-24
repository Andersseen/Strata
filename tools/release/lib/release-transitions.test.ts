import { describe, expect, it } from "vitest";

import {
  AUTHORIZE_JOB,
  PUBLISH_JOB,
  classifyRelease,
  pairSource,
  releasesDuringPendingCi,
  unsafeReleases,
} from "./release-transitions.ts";
import type { CiRun, ReleaseRun } from "./release-transitions.ts";

const ci = (
  id: number,
  conclusion: string | null,
  updatedAt: string,
  sha = "a".repeat(40),
): CiRun => ({
  id,
  headSha: sha,
  event: "push",
  status: conclusion === null ? "in_progress" : "completed",
  conclusion,
  updatedAt,
});

const release = (
  createdAt: string,
  authorize: string,
  publish: string,
  blockedReason?: string,
): ReleaseRun => ({
  id: 1,
  headSha: "b".repeat(40),
  createdAt,
  conclusion: authorize === "success" ? "success" : "failure",
  jobs: { [AUTHORIZE_JOB]: authorize, [PUBLISH_JOB]: publish },
  ...(blockedReason ? { blockedReason } : {}),
});

// Shapes of the hosted runs cited in docs/archive/research/real-application-production-readiness.md.
describe("issue #117 release transitions", () => {
  it("classifies a cancelled source CI (CI 40763270679 → Release 40763388710)", () => {
    const runs = [ci(40763270679, "cancelled", "2026-10-28T20:27:01Z")];
    const result = classifyRelease(
      release(
        "2026-10-28T20:27:03Z",
        "failure",
        "skipped",
        "Release blocked: source CI run did not complete successfully",
      ),
      runs,
    );

    expect(result.transition).toBe("cancelled");
    expect(result.source?.id).toBe(40763270679);
    expect(result.publishStepReached).toBe(false);
  });

  it("classifies a failed source CI and a stale main head", () => {
    expect(
      classifyRelease(
        release(
          "2026-11-27T10:10:50Z",
          "failure",
          "skipped",
          "Release blocked: source CI run did not complete successfully",
        ),
        [ci(45978663055, "failure", "2026-11-27T10:10:47Z")],
      ).transition,
    ).toBe("failure");
    expect(
      classifyRelease(
        release(
          "2026-11-27T10:29:02Z",
          "failure",
          "skipped",
          "Release blocked: source commit is no longer the current main head",
        ),
        [ci(45981200362, "success", "2026-11-27T10:28:58Z")],
      ).transition,
    ).toBe("stale-main");
  });

  it("classifies an authorized release", () => {
    const result = classifyRelease(release("2026-11-27T15:35:30Z", "success", "success"), [
      ci(46024826137, "success", "2026-11-27T15:35:27Z"),
    ]);

    expect(result.transition).toBe("success");
    expect(unsafeReleases([result])).toEqual([]);
  });

  it("does not pair outside the window or when two completions compete", () => {
    expect(
      pairSource(release("2026-11-27T12:00:00Z", "failure", "skipped"), [
        ci(1, "success", "2026-11-27T11:58:00Z"),
      ]),
    ).toBeUndefined();
    expect(
      pairSource(release("2026-11-27T12:00:00Z", "failure", "skipped"), [
        ci(1, "success", "2026-11-27T11:59:50Z"),
        ci(2, "cancelled", "2026-11-27T11:59:55Z"),
      ]),
    ).toBeUndefined();
  });

  it("flags a publish job reached from a non-successful source (negative control)", () => {
    const unsafe = classifyRelease(release("2026-10-28T20:27:03Z", "success", "success"), [
      ci(9, "cancelled", "2026-10-28T20:27:01Z"),
    ]);

    expect(unsafeReleases([unsafe])).toHaveLength(1);
  });

  it("finds a release created while its source CI was still pending", () => {
    const pending = [{ headSha: "b".repeat(40), createdAt: "2026-11-30T07:42:39Z" }];

    expect(releasesDuringPendingCi([], pending)).toEqual([]);
    expect(
      releasesDuringPendingCi([release("2026-11-30T07:50:00Z", "failure", "skipped")], pending),
    ).toHaveLength(1);
  });
});
