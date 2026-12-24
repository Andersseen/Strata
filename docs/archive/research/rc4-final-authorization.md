# RC4 final authorization (2026-12-11)

Branch `release/rc4-final-authorization`, base `d71f62ae1f2fa0c6717e1cfc5e126b6898ce4733` (`main` after #236).
Follows the [RC4 publication recovery](rc4-publication-recovery.md). This PR changes only the active RC ledger and
documentation. Nothing was published, merged or reconfigured; no GitHub, npm or Cloudflare setting was changed;
ForgeCMS was not touched. The historical RC0 record stays in [rc0-evidence-ledger.md](rc0-evidence-ledger.md).

## Starting state (revalidated)

| Fact                   | Value                                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` = `origin/main` | `d71f62ae1f2fa0c6717e1cfc5e126b6898ce4733` (merge of #236); no open PR                                                                                                              |
| Manifests              | core, analog, server-components `1.0.0-rc.4`; `.changeset` in `pre` mode, no pending Changeset                                                                                      |
| npm (all three)        | 1.0 line: `1.0.0-rc.0` only; `latest` 0.2.2 / 0.13.0 / 0.17.0; `next` = `rc` = `1.0.0-rc.0`                                                                                         |
| Package tree vs #235   | `git diff 1df244b d71f62a -- packages pnpm-lock.yaml .changeset package.json pnpm-workspace.yaml` is empty                                                                          |
| CI on `d71f62a`        | [48734241442](https://github.com/Andersseen/Strata/actions/runs/48734241442), `Verify` success                                                                                      |
| Entwine on `d71f62a`   | [48734241565](https://github.com/Andersseen/Strata/actions/runs/48734241565), success                                                                                               |
| Release on `d71f62a`   | [48735585257](https://github.com/Andersseen/Strata/actions/runs/48735585257): artifacts prepared and verified; **Authorize release candidate** NO-GO (RC0 ledger) — correct refusal |

## Candidate

`pnpm release:rc:check --print-candidate=d71f62ae1f2fa0c6717e1cfc5e126b6898ce4733`:

| Field          | Value                                                              |
| -------------- | ------------------------------------------------------------------ |
| `sha`          | `d71f62ae1f2fa0c6717e1cfc5e126b6898ce4733`                         |
| `sourceTree`   | `f97ea50d28e28da6556a7687807e7a5b13eeb620` (same as `1df244b`)     |
| `lockDigest`   | `544f7ca794a32c1361f5351be69de135cbfb891feaa250162405f2decf7b4dc7` |
| `configDigest` | `18f71bcaca4dfc119a4dec96da7b046bfc3b0bcbf78176d06e15edc10097bdf7` |
| versions       | `1.0.0-rc.4` × 3                                                   |

The framework tuple is `tools/release/rc-tuple.json`, resolved exactly (`pnpm release:lanes`).

## Hosted qualification on the candidate

All three dispatched on `main` with head `d71f62a`.

| Run                                                                          | Workflow / inputs                     | Result                                                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [48742549460](https://github.com/Andersseen/Strata/actions/runs/48742549460) | Extended, `suite=all`, `islands=both` | success; every candidate-bound job success with no skipped step                                 |
| [48742572871](https://github.com/Andersseen/Strata/actions/runs/48742572871) | Extended, `suite=performance-islands` | success; 8, 32 and 128 islands                                                                  |
| [48781434266](https://github.com/Andersseen/Strata/actions/runs/48781434266) | Cloudflare, `source=packed`           | success; `(packed)`; 399 checks, 0 failing; `6bd0b07d.strata-fullstack-qualification.pages.dev` |

**Extended 48742549460.** Success: RC readiness and non-publishing prerelease rehearsal; SSR duplicated install;
performance baseline (steps "Measure one island (PR #86 baseline)" and "Measure three islands" success);
controller scaling profile; Node production (source-packed); source-mutated security; adoption paths; production
SSR integrity; qualification lanes; release artifact transfer (record and verify, negative controls); published
A/B upgrade rehearsal (no deployment); historical published `1.0.0-rc.0` with its own harness; Angular
compatibility lane; GA report. Skipped, correctly (current published and current frozen are NOT AVAILABLE for an
unpublished version — restriction E, not a pass): published full-stack tuple, frozen release candidate, persistent
Node rehearsal, published package on Pages, Node production (frozen).

**Cloudflare 48781434266.** Project `strata-fullstack-qualification` asserted by the workflow; the three tarballs
are packed from the candidate, installed byte-identical with their sha512 in the lock and never fetched from a
registry; deployed S-1, controller and Server Component isolation under 10/25 concurrent requests, leak scanner
with a negative control, redacted errors, 24 overlapping failing/healthy renders, server-only build refusal,
source maps, Chromium on workerd and the public URL. "Refuse an unusable or unpublished upgrade tuple" and "Verify
the executed upgrade transition" are skipped by design in `packed` mode.

### Larger-island profiles (Extended 48742572871)

Controlled measurements on one hosted Linux runner per profile, LOCAL workerd and Node, Chromium; not a deployed
Cloudflare measurement and not a production guarantee. Browser bytes are identical in every profile (arm D
288.0 KiB, gzip 87.7 KiB; A 284.6 KiB): Server Components add 3.4 KiB (1.6 KiB gzip), controllers 0 B; both
budgets PASS. Each profile: four arms × three repetitions, 12 negative controls rejected (including
`island-replay-lost`, `island-duplicate-request`, cross-instance and browser-leak).

| Islands | Job                                                                                            | Runtime | API p50      | SSR p50       | Last island rendered |
| ------- | ---------------------------------------------------------------------------------------------- | ------- | ------------ | ------------- | -------------------- |
| 8       | [149848407075](https://github.com/Andersseen/Strata/actions/runs/48742572871/job/149848407075) | Node    | 0.30–0.67 ms | 4.42–5.11 ms  | 67–86 ms             |
|         |                                                                                                | workerd | 1.94–2.34 ms | 6.26–8.11 ms  | 92–153 ms            |
| 32      | [149848407175](https://github.com/Andersseen/Strata/actions/runs/48742572871/job/149848407175) | Node    | 0.46–0.72 ms | 5.87–6.67 ms  | 88–110 ms            |
|         |                                                                                                | workerd | 2.33–2.92 ms | 8.16–10.31 ms | 114–183 ms           |
| 128     | [149848407093](https://github.com/Andersseen/Strata/actions/runs/48742572871/job/149848407093) | Node    | 0.27–0.59 ms | 6.61–7.60 ms  | 71–96 ms             |
|         |                                                                                                | workerd | 1.76–2.09 ms | 8.37–9.89 ms  | 91–134 ms            |

Browser phases, arm D (full Strata) vs arm A (native), Node, median of 9 (p90 in parentheses):

| Islands | Entry scripts (D / A) | Last island first CD + render (D / A) | Click → confirmed effect (D) | Release → 2 replayed effects (D) | `ApplicationRef.destroy()` (D) |
| ------- | --------------------- | ------------------------------------- | ---------------------------- | -------------------------------- | ------------------------------ |
| 8       | 61.0 / 58.0 ms        | 77.2 (86.0) / 70.1 ms                 | 14.6 ms                      | 67.1 ms                          | 1.30 ms                        |
| 32      | 75.4 / 73.8 ms        | 102 (110) / 94.4 ms                   | 14.3 ms                      | 87.9 ms                          | 2.30 ms                        |
| 128     | 57.5 / 54.2 ms        | 80.7 (95.7) / 78.2 ms                 | 15.7 ms                      | 65.2 ms                          | 2.50 ms                        |

Independent interactions keep one effect per click (no duplicate request, no lost replay) in every arm; cleanup
completes within 3.6 ms at p90 on Node. The one- and three-island catalog jobs remain the gated evidence
(`island-interaction`, `performance-scaling`); these profiles are additional and not a gate. Profiles ran on
separate runners, so the 32-island job is not comparable in absolute terms with the 8- or 128-island one.

## Historical baseline (reused)

Tuple core 0.2.2, analog 0.13.0, server-components 0.17.0; harness `4888fe6cfa6ece91901f80b243f66fcbd3358b22`;
frozen `e04b7bb1180795f3` (the frozen capture committed at the harness carries exactly these versions and
integrities, and npm still serves them — both checked by the gate). Runs re-read:
[45779687445](https://github.com/Andersseen/Strata/actions/runs/45779687445) (Extended, frozen),
[45779695332](https://github.com/Andersseen/Strata/actions/runs/45779695332) (`(registry)`) and
[45780901828](https://github.com/Andersseen/Strata/actions/runs/45780901828) (`(upgrade-rollback)`), all success
on `9a9a943`, which differs from the harness by documentation only. RC0 is not substituted: it is the A side of
the future `rc-upgrade-rollback`, not the stable baseline.

## Release pipeline

Anchor: Release [46026262608](https://github.com/Andersseen/Strata/actions/runs/46026262608) on `3f6cd0b`
(the RC0 publication). First-parent merges into `main` that changed a release pipeline path since then (excluding
the ledger), recomputed from git: #208, #215, #218, #220, #230, #232 — complete and ordered; #236 changed none.
Every PR is merged by `Andersseen` and **now carries `RC-Pipeline-Change: accepted`** in its live description
(recorded by the maintainer, not by this work). Rehearsals: 46057150465, 48391887252, 46443980075, 47844811123,
48091155884, 48391892608. Run 48091155884 concluded failure in unrelated jobs; the gate requires only its "RC
readiness report and non-publishing prerelease rehearsal" job, which succeeded, so it is accepted at job level.

## The 13 pre-phase rows

| Row                       | Status in this PR | Proof                                                        |
| ------------------------- | ----------------- | ------------------------------------------------------------ |
| ci-verify                 | PASS              | CI 48734241442, `Verify`                                     |
| release-pipeline-observed | PASS              | Release 46026262608 + the six accepted changes above         |
| baseline-frozen           | PASS (reused)     | 45779687445                                                  |
| baseline-deployed         | PASS (reused)     | 45779695332                                                  |
| baseline-upgrade-rollback | PASS (reused)     | 45780901828                                                  |
| island-interaction        | PASS              | Extended 48742549460                                         |
| performance-scaling       | PASS              | Extended 48742549460                                         |
| ssr-duplicate-install     | PASS              | Extended 48742549460                                         |
| node-production-source    | PASS              | Extended 48742549460                                         |
| adversarial-security      | PASS              | Extended 48742549460                                         |
| deployed-source-packed    | PASS              | Cloudflare 48781434266                                       |
| prerelease-rehearsal      | PASS              | Extended 48742549460                                         |
| support-contract-review   | pending merge     | this PR; the gate accepts it only once the maintainer merges |

Post rows `rc-publication`, `rc-frozen`, `rc-node-production`, `rc-deployed`, `rc-upgrade-rollback` stay NOT RUN.
`published` stays `null` until RC4 is on npm. The four accepted risks (real application, persistent Node,
Cloudflare cold start and memory, hosted issue #117 transitions) stay NOT RUN; none is claimed.

### Ledger transition effects (inspected)

- **Qualification lanes.** With `published: null`, `pnpm release:lanes` reports the historical lane NOT AVAILABLE
  ("the RC ledger records no published candidate") instead of running RC0 with harness `857fa82`. The RC0
  evidence itself is unaffected: its hosted runs and [rc0-evidence-ledger.md](rc0-evidence-ledger.md) are
  permanent, and the RC0 capture `2fc5213b0a046580` stays committed. From the RC4 capture onward the current
  frozen lane takes over. No lane installs an unavailable candidate: current published and current frozen stay
  NOT AVAILABLE until rc.4 is on npm and captured.
- **Release artifacts.** `tools/release/artifacts.ts` reads `published` only for a stable version or `reproduce`;
  the prerelease `record`/`verify` path uses `candidate.sha` only.
- **GA.** `tools/ga/ga-evidence.json` still names RC0; its gate now also reports that the RC ledger targets rc.4.
  GA was NO-GO and stays NO-GO; the GA transition waits for the RC4 post-phase GO.

## Governance — must be in place BEFORE this PR is merged

RC4 is versioned and unpublished, so the merge of this PR is the authorization: CI → Release → `npm-publish`
publishes without any further step unless the environment requires approval. `pnpm governance:preflight` on
2026-12-11 (read-only):

| Check                           | State                    | Note                                                                                             |
| ------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------ |
| main-pull-request               | NOT CONFIGURED           | ruleset "Protect Main" (id 23987592) exists, **disabled**, with deletion + non-fast-forward only |
| main-required-verify            | NOT CONFIGURED           | add "Require status checks", `Verify`                                                            |
| main-no-force-push              | NOT CONFIGURED           | present in the disabled ruleset                                                                  |
| main-no-deletion                | NOT CONFIGURED           | present in the disabled ruleset                                                                  |
| main-bypass                     | NOT CONFIGURED           | bypass list is empty; becomes OK once Active                                                     |
| npm-environment-reviewers       | NOT CONFIGURED           | `npm-publish` has no protection rule                                                             |
| npm-environment-main-only       | NOT CONFIGURED           | any branch may deploy                                                                            |
| npm-environment-bypass          | NOT CONFIGURED           | `can_admins_bypass: true`                                                                        |
| npm-token-scope                 | INSUFFICIENT_PERMISSIONS | GitHub answers 401 to the read; verify on npmjs.com                                              |
| private-vulnerability-reporting | NOT CONFIGURED           | disabled                                                                                         |

Solo maintainer, public repository on a user account: rulesets and environment required reviewers are available.
Require a pull request with **0** required approvals (a sole maintainer cannot approve their own PR); the review
point that matters is the `npm-publish` required reviewer, with "Prevent self-review" **off** so the maintainer can
approve the deployment.

## Verdicts

On this branch, authenticated (`GITHUB_TOKEN` set; without it the GitHub API rate-limits with 403 and every
hosted row is reported unreadable):

```text
pnpm release:rc:check --phase=pre               NO-GO
  1. support-contract-review: pull request 237 was not merged by Andersseen
pnpm release:rc:check --phase=pre --publishing  NO-GO
  1. support-contract-review: pull request 237 was not merged by Andersseen
```

Every other row verifies, including the six-step pipeline sequence with its acceptance markers, the baseline
tuple on npm and at its harness, and the `latest`/`next` tags. The one blocker disappears through the
maintainer's merge of #237; no other run is needed. The merge commit differs from the candidate by the ledger and
documentation only, which both the plain and the `--publishing` check accept.

## After the merge (not started)

Publication through Release with the `npm-publish` approval; npm verification (versions, sha512, provenance,
`next` = `rc` = rc.4, `latest` on 0.x); capture of the published tuple
(`STRATA_CANDIDATE_CAPTURE=… pnpm test:full-stack-registry-consumer`, then `pnpm test:full-stack-frozen-candidate`)
in a maintainer-reviewed PR that also records `published`; then Extended `suite=all` (frozen + Node), Cloudflare
`source=registry` with the three rc.4 versions, and Cloudflare `source=upgrade-rollback` with
`upgrade_a_tuple=1.0.0-rc.0`, `upgrade_b_tuple=1.0.0-rc.4` (title
`(upgrade-rollback) A 1.0.0-rc.0 → B 1.0.0-rc.4`), run sequentially; then `--phase=post`.
