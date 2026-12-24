# RC4 publication recovery (2026-12-10)

Branch `release/rc4-publication-recovery`, base `1df244bccfe8cb825b6fe20c6b25811e7a5140e8` (`main` after #235,
Version Packages RC4). Supersedes the "next candidate" statements of the
[RC3 report](rc3-final-performance-qualification.md). Nothing was published, deployed or merged; no repository
or npm setting was changed; ForgeCMS was only read. The original audit (F1–F13) stays the reference; no new
score is claimed.

## Starting state (revalidated)

| Fact                                        | Value                                                                                                                                                                                               |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` = `origin/main`                      | `1df244bccfe8cb825b6fe20c6b25811e7a5140e8`                                                                                                                                                          |
| Manifests                                   | core, analog, server-components `1.0.0-rc.4`; `.changeset/pre.json` mode `pre`, tag `rc`; no pending Changeset                                                                                      |
| npm (all three)                             | `1.0.0-rc.0` only; rc.1–rc.4 absent (never published); `latest` 0.2.2 / 0.13.0 / 0.17.0, `next` = `rc` = `1.0.0-rc.0`                                                                               |
| RC0 integrities (provenance SLSA v1 on all) | core `sha512-bWVi…/tFEMA==`, analog `sha512-Ngcm…7LFw==`, server-components `sha512-WuZY…yyHA==` ([full](rc0-evidence-ledger.md))                                                                   |
| CI on `1df244b`                             | run 48522907003, success                                                                                                                                                                            |
| Release on `1df244b`                        | run 48524876502: CI check, release state, artifact preparation success; **Version or publish** failed at **Authorize release candidate** (stale ledger, three wrong-version rows) — correct refusal |
| `pnpm release:state`                        | `PUBLISH_REQUIRED` (3 unpublished versions)                                                                                                                                                         |
| `pnpm release:lanes`                        | source-packed RUN; current published NOT AVAILABLE; current frozen NOT AVAILABLE; historical RC0 RUN; tuple exact                                                                                   |
| GA                                          | candidate RC0; PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0; NO-GO                                                                                                                                      |

**Strategy.** RC4 is already versioned and unpublished, so it is qualified as it stands: no revert, no RC5, no
`pre enter`/`pre exit`, no manual version edit, no Changeset. No package-level defect was found, so no package
source changes (`git diff 1df244b -- packages` is empty on this branch).

## Candidate-aware upgrade/rollback (the one tooling gap)

`DEFAULT_PAIR` is the historical 0.x → `1.0.0-rc.0` transition and the deployed workflow ignored every version
input in `upgrade-rollback` mode, so a "successful" rollback run would have tested RC0. Changed, outside the
package runtime and outside `tools/release/**` (no new pipeline interval):

- `tools/server-components/lib/upgrade-transition.ts`: `STRATA_UPGRADE_{A,B}_TUPLE` (one exact version, or
  `core/analog/server-components`); each side recorded `default` or `explicit`; a mixed 1.x prerelease tuple, a
  dist-tag/range, two sources for one side and A = B are refused before any install. `DEFAULT_PAIR` and
  `selectedPair` are unchanged (the historical `tools/release/lib/upgrade-pair.test.ts` still passes).
- The runner records `evidence.transition`: requested tuples, source, the versions **in `node_modules`** with the
  lock integrity (checked equal to the registry's), build ids, artifact digests; each deployment entry now
  carries the digest it deployed, so D8's retained artifact is provable.
- `tools/server-components/upgrade-transition-check.ts`: `--preflight` refuses an unusable or unpublished tuple
  before Playwright, builds or deployment; the evidence mode fails unless the requested A and B were installed,
  built and **DEPLOYED** in the order D1 A → D3 B → D8 A's retained artifact (a local rehearsal is refused).
- `.github/workflows/full-stack-deployed-cloudflare.yml`: inputs `upgrade_a_tuple`, `upgrade_b_tuple`; the
  preflight step; a "Verify the executed upgrade transition" step; the title carries the transition,
  `(upgrade-rollback) A 1.0.0-rc.0 → B 1.0.0-rc.4`. Without `upgrade_b_tuple` the title is
  `(upgrade-rollback, historical default pair)`, which does not contain the gates' `(upgrade-rollback)` match:
  a default run can no longer be read as any candidate's rollback proof. The RC and GA catalogs are unchanged,
  so historical RC0 proofs (45780901828, 46057670068) keep verifying.

Verified: `tools/server-components/upgrade-transition.test.ts` (14 cases: historical default, explicit RC4,
wrong package, mixed tuple, unpublished-by-preflight, default cannot satisfy RC4, evidence names the versions,
rehearsal ≠ deployed, order and retained artifact); preflight against live npm (RC4 → refused, not on npm;
mixed → refused; 0.x → RC0 and 0.16 → 0.17 → accepted); a full local run of
`pnpm test:full-stack-registry-upgrade-rollback` with `A=0.2.2/0.13.0/0.17.0 B=1.0.0-rc.0` on the cloudflare
runtime: PASS, 0 failing checks, LOCAL REHEARSAL GO, DEPLOYED NOT RUN; its evidence passes the local check,
**fails** the deployed check, and **fails** an RC4 expectation.

**SPEC-004 transitions.** `baseline-upgrade-rollback` is the deployed upgrade onto the stable 0.x tuple and is
already proven (45780901828, bound to the baseline harness). `rc-upgrade-rollback` is the only RC4 transition
SPEC-004 requires; run it as **A `1.0.0-rc.0` → B `1.0.0-rc.4` → A**, the migration adopted consumers make. A
0.x → RC4 run is optional extra evidence and is not a separate gate row; do not record both under one row.

## Hosted larger-island performance

Extended gains a dispatch-only suite `performance-islands`: one hosted Linux runner each for 8, 32 and 128
islands, `STRATA_PERF_ISLANDS` set per job, same harness and arms; not in `all` or the schedule; the one- and
three-island catalog jobs are untouched; no latency gate. LOCAL workerd only — not a deployed Cloudflare
measurement. First hosted run: Extended
[48588902464](https://github.com/Andersseen/Strata/actions/runs/48588902464) on head `2a52e6e` (this PR,
not the candidate), all three jobs success. Node arm, first repetitions (observations, not a gate):

| Islands | Job          | API p50      | SSR p50      | Last island rendered |
| ------- | ------------ | ------------ | ------------ | -------------------- |
| 8       | 149303010252 | 0.53–0.84 ms | 6.1–7.4 ms   | 93–109 ms            |
| 32      | 149303010135 | 0.69–0.89 ms | 6.0–6.7 ms   | 86–103 ms            |
| 128     | 149303010189 | 0.57–0.79 ms | 10.1–12.0 ms | 120–148 ms           |

Rerun on the candidate SHA after the merge for candidate-bound evidence.

## Historical pipeline acceptance (verified independently)

Anchor: Release 46026262608 (`workflow_run`, `.github/workflows/release.yml`, head `3f6cd0b`): "Version PR or
publish to npm", "Align npm dist-tags", "Verify npm registry, tags and GitHub Releases" all success — a real
publication through the pipeline.

| PR   | Merge SHA      | First-parent base | Merged by  | Pipeline changed before it | Rehearsal   | Rehearsal head | Pipeline merge vs rehearsal | Rehearsal job |
| ---- | -------------- | ----------------- | ---------- | -------------------------- | ----------- | -------------- | --------------------------- | ------------- |
| #208 | `857fa821254f` | `3f6cd0b1a7a1`    | Andersseen | no                         | 46057150465 | `857fa821254f` | identical                   | success       |
| #215 | `9a5872722dad` | `a8b42c7346e6`    | Andersseen | no                         | 48391887252 | `9a5872722dad` | identical                   | success       |
| #218 | `88ceed545d84` | `9a5872722dad`    | Andersseen | no                         | 46443980075 | `88ceed545d84` | identical                   | success       |
| #220 | `e1505e701613` | `d4981623367a`    | Andersseen | no                         | 47844811123 | `1e5043096e66` | identical                   | success       |
| #230 | `17a040729736` | `9f8f649e47f8`    | Andersseen | no                         | 48091155884 | `8d8494f9fa26` | identical                   | success       |
| #232 | `4d0bcb3a632b` | `14ce786e3344`    | Andersseen | no                         | 48391892608 | `1276f063d92b` | identical                   | success       |

Each base descends from the previous merge; no pipeline path changed between #232 and `1df244b`, and this
branch changes none. Run 48091155884 concluded failure overall (five unrelated jobs); only its "RC readiness
report and non-publishing prerelease rehearsal" job counts, and it succeeded with no skipped step, which is
all `checkRunIdentity` requires. **None of the six PR descriptions contains `RC-Pipeline-Change: accepted`**:
the only missing input. RC4 ledger row, once accepted:

```json
{
  "id": "release-pipeline-observed",
  "proof": { "kind": "hosted-run", "runId": 46026262608 },
  "pipelineChanges": [
    { "pullRequest": 208, "rehearsalRunId": 46057150465 },
    { "pullRequest": 215, "rehearsalRunId": 48391887252 },
    { "pullRequest": 218, "rehearsalRunId": 46443980075 },
    { "pullRequest": 220, "rehearsalRunId": 47844811123 },
    { "pullRequest": 230, "rehearsalRunId": 48091155884 },
    { "pullRequest": 232, "rehearsalRunId": 48391892608 }
  ]
}
```

## Governance (`pnpm governance:preflight`, authenticated, read-only)

| Check                           | State              | Exact setting (Settings of Andersseen/Strata)                                                                                                                                           |
| ------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| main-pull-request               | NOT CONFIGURED     | Rules → Rulesets → new branch ruleset, target `main`, enforcement Active: "Require a pull request before merging"                                                                       |
| main-required-verify            | NOT CONFIGURED     | same ruleset: "Require status checks to pass", add `Verify` (CI)                                                                                                                        |
| main-no-force-push              | NOT CONFIGURED     | same ruleset: "Block force pushes"                                                                                                                                                      |
| main-no-deletion                | NOT CONFIGURED     | same ruleset: "Restrict deletions"                                                                                                                                                      |
| main-bypass                     | NOT CONFIGURED     | same ruleset: bypass list empty (or only an explicit, documented role)                                                                                                                  |
| npm-environment-reviewers       | NOT CONFIGURED     | Environments → `npm-publish` → "Required reviewers": the maintainer; consider "Prevent self-review" off for a sole maintainer                                                           |
| npm-environment-main-only       | NOT CONFIGURED     | `npm-publish` → Deployment branches and tags → Selected branches → `main`                                                                                                               |
| npm-environment-bypass          | NOT CONFIGURED     | `npm-publish` → untick "Allow administrators to bypass configured protection rules"                                                                                                     |
| npm-token-scope                 | UNVERIFIABLE (401) | On npmjs.com: the publish credential is a granular token (or trusted publishing) limited to `@strata-sc/*`, stored only as an `npm-publish` environment secret, not a repository secret |
| private-vulnerability-reporting | NOT CONFIGURED     | Security → "Private vulnerability reporting" → Enable                                                                                                                                   |

**Publication boundary.** The manifests are versioned and unpublished, so the first `main` push whose ledger
authorizes RC4 publishes it automatically (CI → Release → `npm-publish`). With no required reviewer on
`npm-publish`, merging the evidence PR would publish without a further approval. The three `npm-publish` rows
must be configured, and `pnpm governance:preflight` must show them OK, **before** the evidence PR is merged.

## The 13 pre-phase rows for RC4

The candidate will be the merge commit of this branch's PR (it changes qualification tooling, so `1df244b`
can no longer be the candidate); `pnpm release:rc:check --print-candidate=1df244b…` gives sourceTree
`f97ea50d…`, versions rc.4, and the PR merge keeps the same package tree. Candidate-bound rows must be collected
on that merge commit.

| Row                       | Binding   | Status now                    | Proof / what is needed                                                                                            |
| ------------------------- | --------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ci-verify                 | candidate | MISSING                       | CI push run of the merge commit, job `Verify` success                                                             |
| release-pipeline-observed | pipeline  | READY except 6 markers        | 46026262608 + `pipelineChanges` above                                                                             |
| baseline-frozen           | tuple     | REUSABLE                      | 45779687445 (head `9a9a943`, docs-only from harness `4888fe6`)                                                    |
| baseline-deployed         | tuple     | REUSABLE                      | 45779695332 (`(registry)`, same head)                                                                             |
| baseline-upgrade-rollback | tuple     | REUSABLE                      | 45780901828 (`(upgrade-rollback)`, same head)                                                                     |
| island-interaction        | candidate | MISSING                       | Extended `suite=all`, `islands=both` on the candidate                                                             |
| performance-scaling       | candidate | MISSING                       | same Extended run                                                                                                 |
| ssr-duplicate-install     | candidate | MISSING                       | same Extended run                                                                                                 |
| node-production-source    | candidate | MISSING                       | same Extended run                                                                                                 |
| adversarial-security      | candidate | MISSING                       | same Extended run                                                                                                 |
| deployed-source-packed    | candidate | MISSING (needs authorization) | `Qualify Full-Stack Strata on Cloudflare`, `source=packed`, on the candidate, to `strata-fullstack-qualification` |
| prerelease-rehearsal      | candidate | MISSING                       | same Extended run (rehearses rc.5 in a throwaway clone; verified locally)                                         |
| support-contract-review   | candidate | MISSING                       | the maintainer's merge of the evidence PR (may cite its own number)                                               |

Post rows `rc-publication`, `rc-frozen`, `rc-node-production`, `rc-deployed`, `rc-upgrade-rollback`: NOT RUN
until a real authorized publication. `rc-upgrade-rollback` must be a run titled
`(upgrade-rollback) A 1.0.0-rc.0 → B 1.0.0-rc.4` whose "Verify the executed upgrade transition" step succeeded.

## Residual audit verification

| Finding | State on this branch                                                                                                                                                                                                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Open: 9 governance rows NOT CONFIGURED, 1 unverifiable (above)                                                                                                                                                                                                                                       |
| F2      | Release 48524876502 prepared and verified the RC4 artifacts on `1df244b`; re-run on the final revision is part of the authorized Release                                                                                                                                                             |
| F3      | Verifier unchanged; rollback evidence now names the executed transition                                                                                                                                                                                                                              |
| F4      | Open: no production operation                                                                                                                                                                                                                                                                        |
| F5      | Implemented (opt-in, enforced when configured); `render-failure-default` decision not accepted                                                                                                                                                                                                       |
| F6, F7  | No regression: package source unchanged; scanner and confidentiality suites pass locally                                                                                                                                                                                                             |
| F8      | Six intervals verified; six acceptance markers missing                                                                                                                                                                                                                                               |
| F9, F12 | Production audit clean; full audit 28 advisories (21 high) in build tooling only: `tar` <8, `minimatch` <11, `css-what` <8.1, `esbuild` <0.28, all via `nitropack 2.14.0` / `@angular/build 22.3.0` / Analog 2.9.8 and fixed only in majors. Tuple preserved; risk acceptance proposed, not approved |
| F10     | Hosted suite added; run ids pending                                                                                                                                                                                                                                                                  |
| F11     | NOT RUN: no physical Safari, mobile device or screen reader                                                                                                                                                                                                                                          |
| F13     | Canonical host `strata.andersseen.dev` (#234); docs updated here                                                                                                                                                                                                                                     |

## Maintainer contract review (one record, nothing accepted)

The open scopes, each to be accepted by a merged PR carrying `GA-Decision: <scope>` (proposals in the
[RC1 report](rc1-final-product-stabilization.md#ga-contract-proposals) and the [RC3 report](rc3-final-performance-qualification.md)):
`render-failure-default` (opt-in SSR, enforced when configured), `api-stability-promise` (narrow public API,
explicit standard decorators), `protocol-stability-promise` (serialization protocols v1 and v2),
`defer-composition-rules` (qualified shapes only), `navigation-strategy` (document navigation),
`no-disconnect` (general request cancellation unsupported; finite Node streams end on disconnect),
`cloudflare-cold-start-memory` (no unsupported resource guarantee), `no-unmarked` (explicit server-only
marking), `angular-range` (the frozen tuple), `post-1.0-semver-policy`, `workerd-jit-limitation` and
`serverfn-workerd-limitation` (upstream), `risk-dispositions`, `documentation-complete`. The RC4
`support-contract-review` (merge of the evidence PR) is a separate requirement from any of these.

## After publication (not started)

- **GA transition.** Only after RC4's post-phase GO: keep the RC0 GA evidence, set the RC4 identity and
  integrities in `tools/ga/ga-evidence.json`, reassess all 32 criteria; none of the 7 PASS carries over without
  its binding re-verified. GA stays NO-GO (production adoption, observation and rollback).
- **ForgeCMS handoff** (`Andersseen/ForgeCMS`, `consumers/strata-editorial`, last change `bbb54ed`, #134): it
  pins `1.0.0-rc.0` with Angular 22.2.7, Analog 2.9.7, Nitro 2.13.6, Vite 8.3.8, H3 1.15.11. The migration
  moves all three Strata packages to `1.0.0-rc.4` (exact, with the published integrities) and the framework to
  the frozen tuple (Angular 22.3.2, `@angular/build` 22.3.0, Analog 2.9.8, Nitro 2.14.0, Vite 8.4.1) in one
  step, following [COMPATIBILITY](../../COMPATIBILITY.md) (controller registration validation, finite-stream
  disconnect on Node, projection and nested-boundary restrictions, server-only import-chain refusal, the `/ssr`
  `ErrorHandler` check). Its regression tests, deployment build identity, operational observation and a real
  A → B → A rollback are the consumer's GA slots. Only from npm, never workspace packages.
- **Persistent Node.** `persistent-node-external.yml` only reads an operator's deployment. Missing, as a
  separate milestone: an authorized isolated host (the maintainer's), an immutable artifact per build id, a
  trusted service identity, an activation step, `.github/workflows/persistent-node-external-rollback.yml`
  (the catalog's expected A → B → A workflow, titled with `{rc}` and `upgrade-rollback`), retained assets,
  restart/recovery, structured observation records; then 7 days of persistent observation, 14 days of real
  consumer use, and an actual consumer upgrade and rollback.
