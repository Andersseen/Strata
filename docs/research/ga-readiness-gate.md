---
type: research
---

# General Availability readiness gate

Started 2026-11-30 on `main` at `9a5872722dadcdb622825376dfebb132f8eb12c1` (the merge of #215). Branch
`release/ga-readiness-gate`, created `--no-track` and pushed only to an explicit `refs/heads/` destination.
Spec: [SPEC-005](../specs/005-general-availability-readiness.md).

**Update 2026-12-03:** ForgeCMS adopted RC0 and the proof contracts were tightened; see
[Adoption and evidence hardening](#adoption-and-evidence-hardening-2026-12-03). The sections before it record
2026-11-30.

**Verdict: NO-GO, as expected.** The gate verifies the 7 PASS criteria live and blocks on the other 25. A
stable `1.x` can no longer be published with the authorization variable alone. Nothing was published,
deployed or decided on the maintainer's behalf, and no package source changed.

## Starting point (verified)

| Fact                        | Value                                                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` = `origin/main`      | `9a58727`, fast-forward only                                                                                                                         |
| Main CI 46395574793         | `completed` / `success` on `9a58727`                                                                                                                 |
| Release on `9a58727`        | 46397732166 `success`: authorized, nothing to publish                                                                                                |
| Pending Version Packages PR | none                                                                                                                                                 |
| Open PRs                    | Dependabot #212, #214 (in scope); #216 (dev-dependencies group) and #217 (`@analogjs/router`) appeared after the instruction and were left untouched |
| RC0                         | `1.0.0-rc.0`, frozen `2fc5213b0a046580`, source `97d4029`, publish `3f6cd0b`, harness `857fa82`                                                      |

## Design

### Where the code lives

The GA gate is in `tools/ga/`, not `tools/release/`. `RELEASE_PIPELINE_PATHS` treats everything under
`tools/release/` as the publishing pipeline: if the GA ledger lived there, every new piece of GA evidence would
reset `release-pipeline-observed`. That is why the repository already keeps workflow-structure tests in
`tools/ci`. The guard that cannot be bypassed stays in the pipeline: `classifyRelease`
(`tools/release/lib/release-state.ts`) refuses a stable `1.x` unless both the authorization and the GA verdict
`GO` are present. A wrong GA scope or verdict can therefore only block a stable release, never let one through.

The gate reuses the RC machinery rather than duplicating it: `checkRunIdentity` (newly exported, unchanged),
`onlyDocumentation`, `parseHostedRun`, `createGitFacts`, `createAuthoritativeReader` and `assessRc`. It adds
only what GA needs beyond an RC: other repositories, pull request bodies and bases, compare, deployments and
file contents.

### Catalog, ledger and contract

- 32 criteria, ids in [SPEC-005](../specs/005-general-availability-readiness.md#the-criteria). Each holds
  RELEASE-1.0.md's wording verbatim, its section, a track (what closes it) and its required slots.
- The ledger is `tools/ga/ga-evidence.json` (schema 1, target `1.0.0`). It holds the candidate (copied from
  the RC ledger's published tuple, then cross-checked against it) and one row per criterion. Each row has a
  status, proofs keyed by slot, a note and committed references. The notes and references keep the
  explanations of the [traceability](real-application-production-readiness.md#ga-traceability-reassessed).
- Non-PASS rows record proofs that already exist, such as the RC0 frozen, deployed and upgrade-rollback runs.
  These are verified too, so a wrong recorded proof is a blocker even before anyone claims PASS.
- RELEASE-1.0.md is parsed on every run. A different count, order or wording, or a tick that does not match a
  PASS, is a blocker. Neither side can drift silently.

### PASS proofs, as verified on 2026-11-30

| #   | Criterion                  | Proofs                                                                                                                           |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 4   | `no-legacy-decorators`     | published tuple; tick by #215 (`9a58727`)                                                                                        |
| 5   | `package-independence`     | published tuple; tick by #215                                                                                                    |
| 7   | `graph-split`              | Extended 46057150465 frozen job on harness `857fa82`; Cloudflare registry 46057154593; tick by #215                              |
| 8   | `server-code-excluded`     | same as #7                                                                                                                       |
| 22  | `test-suites`              | CI 45981200362 `Verify` on candidate `97d4029`; Extended 46057150465; tick by #215                                               |
| 23  | `bundle-positive-controls` | Extended 46057150465; Cloudflare registry 46057154593; tick by #215                                                              |
| 25  | `clean-install`            | published tuple; Release 46026262608 (publish, align, verify and registry-consumer steps all `success`); tick by #57 (`40b5d78`) |

Each tick was checked against git: #215's first parent `a8b42c7` had only #25 ticked, and #57's first parent
had #25 unticked. Both PRs were merged into `main` by `Andersseen`. The published tuple reads back from npm
with the recorded integrities, provenance attestations and exact `1.0.0-rc.0` internal pins. RC0's post-phase
gate, re-run inside the GA gate, is **GO**.

### Why the verdict is NO-GO

25 criteria are open, ranked by what unblocks most:

1. **External consumer** (#29, #31, #32 NOT RUN; #2, #3, #10, #11, #12, #15, #16, #17, #21, #30 PARTIAL). ForgeCMS
   has not adopted RC0. The editorial desk passed out of tree, but a scratch export is not an adoption, and the
   gate cannot accept one: the consumer must be in `APPROVED_CONSUMERS`, with a merged adoption PR and a
   lockfile from npm.
2. **Persistent Node** (#18). There is no authorized target, and `persistent-node-external.yml` does not exist.
   Neither the GitHub-hosted rehearsal nor the local supervisor counts.
3. **Cloudflare** (#19, #20). The decisions on the complete path and on cold start and isolate memory are
   proposals only. They are not accepted here, and no per-isolate number is invented.
4. **Maintainer decisions** (#1, #6, #9, #13, #14, #24, #26, #27, #28). Each needs a merged PR with its
   `GA-Decision:` line.

## Stable release workflow

`release.yml` gains the `general-availability` job between `authorize` and `release`. It has these properties:

- Permissions are `actions: read`, `contents: read` and `pull-requests: read`. There is no `NPM_TOKEN`, no
  `id-token`, no `registry-url`, no dependency install, and `persist-credentials: false`.
- `release-state.ts scope` reads the manifests. For `0.x` and prereleases the gate step is skipped and the job
  succeeds, so RC0, RC1 and later, and `0.x` behave as before.
- For a stable `1.x`, it runs `ga-readiness.ts --publishing`. A NO-GO fails the job, and `release`
  (`needs: [authorize, general-availability]`, `if: … result == 'success'`) never starts.
- `release` passes `STRATA_GA_VERDICT` to the classifier next to `STRATA_RELEASE_STABLE_1_0`. The step "Require
  General Availability GO for a stable release" sits immediately before `changesets/action`.

The RC gate step, its condition and its command are unchanged, and a test pins them.

## Negative controls

`tools/ga/lib/ga-readiness.test.ts` builds a deterministic world keyed by the real identities in the ledger, so
the committed ledger is assessed as it is. A second, fully evidenced world is GO. That proves the gate can
authorize, and each control removes or falsifies one thing from it. 80 controls cover these areas, each
turning GO into NO-GO with the expected reason:

- **Ledger structure:** missing, duplicate, unknown, reordered and reclassified criteria; unknown row, ledger
  and proof fields; invalid status; wrong schema or target; a proof for a slot the criterion does not take;
  a wrong proof kind.
- **Statuses:** PARTIAL, NOT RUN, BLOCKED, and a PASS with a missing proof.
- **Hosted runs:** wrong repository, a proof recorded in another repository, wrong workflow, wrong or unknown
  SHA, a failed run, a skipped job, a skipped step, the wrong deployed source, an unreadable GitHub.
- **Decisions:** a missing `GA-Decision:` line, the wrong scope, unmerged, merged by `mallory`, a draft, the
  wrong base, a different merge SHA, a merge outside the assessed history, a tick by a PR that did not
  introduce it, a Cloudflare decision not merged.
- **Artifacts and identity:** integrity mismatch, no provenance, version missing or registry unreadable,
  wrong internal pin, misaligned local tuple, a candidate differing from the RC ledger or naming another RC,
  the RC post gate NO-GO or unavailable, a source, README or `exports` change, uncommitted files.
- **Contract:** reworded criterion, removed criterion, tick without PASS, dangling reference.
- **Consumer:** a scratch-export repository, Strata as its own consumer, an adoption merged by someone else,
  a revision without the adoption or off the branch, a lockfile with `link:`, another integrity or no
  lockfile, consumer CI on another revision or with a skipped job, a missing, staging, failed or
  other-revision deployment, an observation too short, in the future or not committed, a missing or
  mislabeled rollback.
- **Persistent Node:** an Extended (short-lived runner) run used as the persistent qualification, another
  tuple, off `main`, an observation too short, a missing upgrade/rollback.

The committed ledger has its own tests: each of the 25 open criteria claimed PASS with the proofs it has, and
all 25 fabricated as PASS with borrowed proofs, scratch consumers and old reports. Every variant stays NO-GO.
The release tests cover a stable version with the authorization but a verdict of `undefined`, `""`, `NO-GO`,
`go` or `GO ` (all BLOCKED), and a GA GO without the authorization (BLOCKED).

## Dependabot consolidation

#212 (`@tailwindcss/vite` 4.3.4 → 4.3.5 in www and Relay) and #214 (`tailwindcss` 4.3.3 → 4.3.5 in www) were
based on `a8b42c7`. Their specifier changes were applied to current `main`, and the lockfile was regenerated
rather than taken from the bots. The resulting lockfile diff changes only Tailwind packages. Analog 2.9.7,
Angular 22.3.0, Vite 8.3.8 and Nitro resolve as before (two `@analogjs/platform` peer variants collapse into
one), and no file under `packages/` changes. The PRs are closed as superseded once the consolidated PR is open.

## Future RC pipeline qualification

`release-pipeline-observed` holds only while nothing under `RELEASE_PIPELINE_PATHS` changed since the observed
publish. SPEC-004 lets the maintainer accept exactly one change.

- Current RC0 ledger: observed publish 45694359277 (`36dbd4c`), accepted change #206.
- Since then: RC0's own publish 46026262608 on `3f6cd0b` is the latest real publish through the pipeline.
- After it: #215 changed `tools/release/lib/release-transitions*`, `upgrade-pair.test.ts` and
  `tools/release/release-transitions.ts`. This change modifies `.github/workflows/release.yml`,
  `tools/release/lib/release-state.ts` (and its test), `tools/release/lib/rc-readiness.ts` (one export),
  `tools/release/release-state.ts` and `tools/release/rc-readiness.ts` (rehearsal assertions).

**Effect.** RC0's post-phase GO is unaffected: its rows bind to the immutable RC0 tuple and harness. A future
RC1's pre-phase `release-pipeline-observed` would fail. Re-pointing it at 46026262608 still leaves two pipeline
changes (#215 and this PR), and one accepted change cannot cover both. Nothing is self-accepted here, and the
RC ledger is unchanged.

**Options for the maintainer before RC1** (a decision, not taken here):

1. Amend SPEC-004 so that a sequence of maintainer-merged pipeline PRs can be accepted, each proven to be
   the only change in its interval. This is a reviewed change to `rc-readiness.ts`, which is itself a pipeline
   change.
2. Treat RC1's own publishing run (`rc-publication`) as the first observation of the changed pipeline, as RC0
   did with #206. This needs the same kind of SPEC-004 amendment, because two changes are involved.
3. Squash-merge future pipeline work so that at most one change follows the last observed publish.

Each requires the rehearsal (`pnpm release:rc:rehearse`) and the Extended `rc0` suite on the RC1 candidate,
which now include the assertion that authorization alone is BLOCKED.

## Remaining maintainer actions

- Merge or revise this PR. Merging accepts the gate and its observation floors (14 and 7 days).
- Decide how `release-pipeline-observed` is requalified before any RC1.
- The decisions listed in the [ROADMAP](../ROADMAP.md), each as a merged PR with its `GA-Decision:` line.
- Authorize ForgeCMS adoption and a persistent Node target, including the reviewed
  `persistent-node-external.yml`.
- Enable private vulnerability reporting (unchanged, separate).
- Write a post-1.0 release policy before `1.0.1`. Until then the gate refuses any stable version but `1.0.0`.

## Verification

Local: macOS arm64, Node 22.23.1, run sequentially on the branch (after the implementation and documentation
commits, clean tree).

| Command                                                                                    | Result                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install --frozen-lockfile`, `www:docs:sync`, `format:check`, `lint`, `typecheck`, `build` | pass (lint: 0 errors, only pre-existing warnings)                                                                                                                                                     |
| `test` (turbo units, `test:release`, `test:ga`, `test:performance-tools`, `test:ci`)       | pass                                                                                                                                                                                                  |
| `test:release`                                                                             | 361 passed                                                                                                                                                                                            |
| `test:ga`                                                                                  | 123 passed (80 negative controls)                                                                                                                                                                     |
| `test:ci`                                                                                  | 62 passed; CI coverage PASS (35/35 commands)                                                                                                                                                          |
| `test:performance-tools`                                                                   | 187 passed                                                                                                                                                                                            |
| `release:state` / `release:verify`                                                         | `ALREADY_PUBLISHED` / PASS                                                                                                                                                                            |
| `release:rc:check --phase=post`                                                            | **GO** (RC0 stays qualified)                                                                                                                                                                          |
| `release:ga:check`                                                                         | **NO-GO**, exit 1: PASS 7 (7/7 verified), PARTIAL 22, BLOCKED 0, NOT RUN 3; 25 blockers                                                                                                               |
| `release:ga:report`                                                                        | same verdict, exit 0, REPORT ONLY banner                                                                                                                                                              |
| `release:rc:rehearse`                                                                      | every rehearsal check ok, including the three new stable-release checks; its pre-phase report is NO-GO on `stale-ledger` as on `main` since RC0 was published (the post phase is the applicable gate) |
| `www:test` / `www:build` / `relay:test` / `relay:build`                                    | 15 passed / pass / 7 passed / pass                                                                                                                                                                    |
| Entwine 0.5.1 `check`, `actionlint`                                                        | pass (one pre-existing shellcheck style note in `server-component-registry.yml`)                                                                                                                      |

Not run locally: the Extended suites, the deployed Cloudflare qualifications and the website e2e. Nothing in
them changed except the new non-authorizing GA report job, and hosted CI runs the website and Relay job. No
publication, deployment or workflow dispatch was performed.

## Adoption and evidence hardening (2026-12-03)

Branch `release/ga-consumer-adoption-evidence` from `main` `88ceed5` (the merge of #218). Evidence and details:
[ForgeCMS adoption](real-application-production-readiness.md#forgecms-adoption-2026-12-03).

**Matrix:** PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0. **NO-GO.** Open, in the gate's order: ForgeCMS deployment,
observation and rollback; the persistent Node target; the Cloudflare decisions; the other maintainer decisions.

Gaps closed in the gate:

| Before                                                                                  | Now                                                                                          |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Any green consumer push run counted as consumer CI                                      | Only the consumer's allowlisted workflow, on its branch                                      |
| A deployment to `production` counted, though ForgeCMS uses it for its website           | `production-editorial`, from `APPROVED_CONSUMERS`; repository checked on the record itself   |
| A `workflow_dispatch` run titled "rollback" counted, so a local rehearsal could pass it | `deployment-sequence`: three successful GitHub deployments A → B → A, chronological, one URL |
| Persistent qualification and upgrade/rollback shared one workflow, told apart by title  | Distinct workflows; the qualification one exists, the rollback one does not                  |
| A `link:` importer beside a registry entry passed the lockfile check                    | Every importer entry must name and resolve the exact candidate                               |

The statement above that `persistent-node-external.yml` does not exist, and the one that ForgeCMS has not adopted
RC0, are no longer current.
