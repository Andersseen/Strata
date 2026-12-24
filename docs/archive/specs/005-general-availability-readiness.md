# SPEC-005: Machine-enforced General Availability readiness

- Status: **Implemented.** The gate, its ledger and the stable-publication integration are in place. The
  verdict is **NO-GO** by design until every criterion is proven. This spec publishes nothing and grants no
  authorization.
- Amended 2026-12-03: consumer CI and deployment environment pinned in code, `deployment-sequence` proof for the
  consumer rollback, separate persistent-Node workflows, ForgeCMS adoption recorded
- Amended 2026-12-04: ledger schema 2, [operational evidence](#operational-evidence) and the `build-inputs`
  check ([SPEC-006](006-stable-artifact-equivalence.md))
- Baseline: `9a58727` (`main`, after PR #215)
- Milestone: M5 → 1.0.0
- Owner: the maintainer (Andersseen) decides; release engineering keeps the gate
- Depends on: [RELEASE-1.0](../RELEASE-1.0.md) (the authoritative exit contract),
  [SPEC-004](004-first-release-candidate.md) (the RC gate it builds on), [ADR-005](../../adr/005-npm-dist-tag-channels.md),
  [COMPATIBILITY](../../COMPATIBILITY.md)
- Risks: R05, R21, and the release items in [RISKS](../RISKS.md)
- Evidence: [GA readiness gate report](../research/ga-readiness-gate.md)

## Context

[RELEASE-1.0](../RELEASE-1.0.md) lists 32 exit criteria. After RC0 their state is PASS 7, PARTIAL 22,
BLOCKED 0, NOT RUN 3 ([traceability](../research/real-application-production-readiness.md#ga-traceability-reassessed)).
That state was a document only: nothing machine-checked it, and nothing tied it to publication.

Before this spec, a stable `1.x` was blocked unless the repository variable `STRATA_RELEASE_STABLE_1_0` was set
to `authorized` (`classifyRelease`, `tools/release/lib/release-state.ts`). That variable is a maintainer
switch. It carries no evidence, so setting it was enough to publish `1.0.0` to `latest` with criteria still
open.

## Problem

There is no executable statement of what "ready for 1.0" means, and the stable publication path does not
require one.

## Goals

1. Each of the 32 criteria has a stable id and a code-defined list of required proofs.
2. `pnpm release:ga:check` re-reads every proof from GitHub, git and npm and prints GO or NO-GO with ranked
   blockers. It exits 1 on NO-GO.
3. Release cannot publish a stable `1.x` without both the authorization variable and a GO for that exact
   commit. Neither replaces the other.
4. RC and `0.x` publication are unchanged.

## Non-goals

This spec does not close a criterion, publish anything, exit Changesets pre mode, or decide anything on the
maintainer's behalf. It deploys nothing and modifies no other repository. It adds no runtime or public API.

## Public API impact

None. No package source changes.

## Architecture

| Path                                   | Role                                                                                |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `tools/ga/lib/ga-catalog.ts`           | The 32 criteria: id, number, section, wording, track and required proof slots       |
| `tools/ga/lib/ga-contract.ts`          | Reads RELEASE-1.0.md checkboxes; drift between document and catalog is a blocker    |
| `tools/ga/lib/ga-readiness.ts`         | Ledger validation, proof verification and the assessment                            |
| `tools/ga/lib/ga-sources.ts`           | Read-only GitHub (runs, pull requests, files, compare, deployments) and git readers |
| `tools/ga/ga-readiness.ts`             | CLI: `pnpm release:ga:check`, `pnpm release:ga:report`                              |
| `tools/ga/ga-evidence.json`            | The GA ledger, separate from `tools/release/rc-evidence.json`                       |
| `tools/release/lib/release-state.ts`   | `classifyRelease` also needs `generalAvailability: "GO"` for a stable `1.x`         |
| `tools/release/release-state.ts`       | `scope` command (is this a stable release?) and `STRATA_GA_VERDICT` input           |
| `.github/workflows/release.yml`        | Read-only `general-availability` job; the publish job needs it                      |
| `tools/ci/lib/release-ga-gate.test.ts` | Pins the workflow structure and the catalog's job and step names                    |

The GA code reuses the RC gate's run-identity check (`checkRunIdentity`), its `onlyDocumentation` binding,
the hosted-run parser, git facts and the authoritative npm reader. It runs the RC post-publication gate
(`assessRc`, phase `post`) unchanged. It lives outside `tools/release/` so that adding evidence or refining
the GA gate does not reset `release-pipeline-observed`. The stable guard that cannot be bypassed,
`classifyRelease`, stays inside the pipeline paths.

### The criteria

Ids follow RELEASE-1.0.md order. A ✔ under "ext" means the criterion needs a real deployment outside this
repository's CI, and a ✔ under "dec" means it needs an explicit maintainer decision beyond the tick.

| #   | Id                            | Track               | ext | dec |
| --- | ----------------------------- | ------------------- | --- | --- |
| 1   | `public-api-stability`        | maintainer-decision |     | ✔   |
| 2   | `server-api-real-use`         | external-consumer   | ✔   |     |
| 3   | `angular-analog-integration`  | external-consumer   | ✔   | ✔   |
| 4   | `no-legacy-decorators`        | repository          |     |     |
| 5   | `package-independence`        | repository          |     |     |
| 6   | `native-h3-coexistence`       | maintainer-decision |     | ✔   |
| 7   | `graph-split`                 | repository          |     |     |
| 8   | `server-code-excluded`        | repository          |     |     |
| 9   | `server-only-fail-closed`     | maintainer-decision |     | ✔   |
| 10  | `interactive-descendants`     | external-consumer   | ✔   |     |
| 11  | `ssr-request-isolation`       | external-consumer   | ✔   |     |
| 12  | `navigation-strategy`         | external-consumer   | ✔   | ✔   |
| 13  | `hydration-defer-composition` | maintainer-decision |     | ✔   |
| 14  | `serialization-version-skew`  | maintainer-decision |     | ✔   |
| 15  | `failure-behavior`            | external-consumer   | ✔   | ✔   |
| 16  | `authorization-isolation`     | external-consumer   | ✔   |     |
| 17  | `production-fixture-deployed` | external-consumer   | ✔   |     |
| 18  | `node-runtime`                | persistent-node     | ✔   | ✔   |
| 19  | `cloudflare-complete-path`    | cloudflare          |     | ✔   |
| 20  | `resources-cold-start`        | cloudflare          | ✔   | ✔   |
| 21  | `release-rollback`            | external-consumer   | ✔   |     |
| 22  | `test-suites`                 | repository          |     |     |
| 23  | `bundle-positive-controls`    | repository          |     |     |
| 24  | `compatibility-matrix`        | maintainer-decision |     | ✔   |
| 25  | `clean-install`               | repository          |     |     |
| 26  | `semver-migration-policy`     | maintainer-decision |     | ✔   |
| 27  | `documentation-complete`      | maintainer-decision |     | ✔   |
| 28  | `risk-dispositions`           | maintainer-decision |     | ✔   |
| 29  | `real-application`            | external-consumer   | ✔   |     |
| 30  | `forgecms-or-equivalent`      | external-consumer   | ✔   |     |
| 31  | `consumer-operational-record` | external-consumer   | ✔   | ✔   |
| 32  | `consumer-migration-rollback` | external-consumer   | ✔   | ✔   |

The catalog stores each criterion's wording verbatim. Every criterion also has an `acceptance` slot: the
maintainer-merged pull request that ticked it in RELEASE-1.0.md. The full slot list per criterion is in
`ga-catalog.ts`; `pnpm release:ga:report` prints what each open criterion still needs.

### Proof kinds and how each is verified

| Kind                  | Ledger fields                                          | Verified against                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hosted-run`          | `repository`, `runId`                                  | GitHub: exact repository and head repository, workflow path, event, `main` for pushes, run `completed`/`success`, the catalog's exact jobs (or every job when it says "all") and steps, all `success` (a `skipped` fails), title fragments. Binding: the RC candidate, the RC harness or the publish commit (documentation-only differences allowed), `main`'s history, or the consumer revision |
| `published-tuple`     | none                                                   | npm (authoritative endpoint): each package at the RC version, integrity equal to the candidate, provenance attested, internal dependencies pinned to the same RC                                                                                                                                                                                                                                 |
| `maintainer-decision` | `pullRequest`, `mergeSha`, `scope`                     | GitHub and git: merged, by `Andersseen`, not a draft, into `main`, at the recorded merge SHA, which is in the assessed history. Scope `criterion-tick`: that merge ticked the criterion (unticked at its first parent). Other scopes: the PR description has the line `GA-Decision: <scope>`                                                                                                     |
| `consumer-adoption`   | `repository`, `pullRequest`, `mergeSha`, `revision`    | `APPROVED_CONSUMERS` only (today `Andersseen/ForgeCMS`; never Strata itself). The PR is merged by that consumer's maintainer into its branch, the revision contains the merge, and the revision is on the branch                                                                                                                                                                                 |
| `consumer-lockfile`   | `repository`, `revision`, `path`                       | The lockfile at the adopted revision (pnpm or npm) installs exactly the RC tuple from registry.npmjs.org with the candidate's integrity, every importer entry included: no `link:`, `file:`, `workspace:`, range, tarball, directory or second version                                                                                                                                           |
| `deployment`          | `repository`, `deploymentId`, `url`, `buildId`         | The target of [operational evidence](#operational-evidence): the consumer's allowlisted repository, environment and code-defined origin, a recorded activation, still the latest in its environment, and a running service that identifies itself as that build                                                                                                                                  |
| `deployment-sequence` | `repository`, `deploymentIds` (three), `url`, `record` | Three distinct deployment records A → B → A and a committed sequence record of what served at each transition ([operational evidence](#operational-evidence))                                                                                                                                                                                                                                    |
| `observation`         | `record`                                               | A committed structured record under `docs/evidence/` ([operational evidence](#operational-evidence)): at least 14 days (consumer) or 7 days (persistent Node)                                                                                                                                                                                                                                    |

Statuses are `PASS`, `PARTIAL`, `BLOCKED` and `NOT RUN`. Only a PASS with every slot verified counts. There
are no waivers and no accepted risks: the RC gate's "accepted" rows have no equivalent here.

The consumer CI slot takes only the consumer's code-defined workflow (ForgeCMS:
`.github/workflows/strata-editorial.yml`), pushed to its branch. The consumer rollback slot takes only a
`deployment-sequence`, so a rehearsal run or artifact cannot fill it. GitHub marks superseded deployments
`inactive` unless success statuses are posted with `auto_inactive: false`; the consumer's deploy has to do that.

The persistent-Node qualification slot takes only `persistent-node-external.yml` (job and step names pinned,
title `Strata <rc> external persistent Node qualification`). That workflow probes the target held in the
protected environment `persistent-node-production` and changes nothing on it. The upgrade/rollback slot takes
only `persistent-node-external-rollback.yml`, which does not exist yet.

### Global checks

The gate also blocks unless all of these hold:

1. **Ledger:** schema 2 and target `1.0.0`. Exactly the 32 catalog ids, in order, each once. Each row's
   criterion number matches the catalog. No unknown field anywhere, and every PASS has every slot filled.
2. **Contract:** RELEASE-1.0.md has 32 checkboxes, in catalog order and wording. A box is ticked exactly when
   the ledger says PASS. Every cited reference is committed.
3. **Candidate:** the GA ledger's candidate equals the RC ledger's target, candidate commit and published
   tuple (publish commit, harness, frozen id, versions, integrities). The RC post-publication gate prints GO.
4. **Artifacts:** the tuple reads back from npm as above.
5. **Source equivalence:** since the RC candidate commit, nothing under `packages/core`, `packages/analog` or
   `packages/server-components` changed, except versions, `@strata-sc/*` pins, `devDependencies` and
   `CHANGELOG.md`. A README, export, dependency or source change needs a new RC first.
6. **Manifests:** the three packages form one version with consistent internal pins. With `--publishing`,
   that version is `1.0.0`.
7. **Clean tree:** no uncommitted change under `packages/`, either ledger, or RELEASE-1.0.md.

8. **Build inputs:** identical to those of the qualified candidate
   ([SPEC-006](006-stable-artifact-equivalence.md)), reported as `build-inputs`.

### Operational evidence

A deployment record names no running service, and a past success is not a current one. Origins are code-defined
(`ga-catalog.ts`); neither the ledger nor a record can choose a URL. Until the maintainer approves an origin
(none is approved for ForgeCMS or persistent Node today) nothing there can verify.

The service at an approved origin answers `GET /__strata/identity` with
`{ repository, revision, buildId, strata: { "<package>": "<version>" }, ready }`.

An **observation record** has exactly: `schema`, `kind`, `subject`, `environment` (`production`), `candidate`,
`repository`, `revision`, `deploymentId`, `buildId`, `origin`, `activatedAt`, `start`, `end`, `usage`,
`objectives` (`maxProbeGapMinutes` ≤ 1440, `maxUnavailableMinutes` ≤ 1 % of the window), `probes`
(`at`, `buildId`, `revision`, `ready`), `incidents` (`start`, `end`, `description`, `resolution`) and `evidence`
(`repository`, `runId`). A consumer's usage must be real. The window starts at or after the activation, ends in
the past, has no longer silence than declared, sees only that build, and any other activation of the
environment inside it disqualifies it, a rollback rehearsal included: rehearse before or after the window.

A **sequence record** has exactly: `schema`, `kind` (`deployment-sequence`), `repository`, `candidate`,
`retainedAssets`, `transitions` (`deploymentId`, `revision`, `buildId`, `observedAt`, `ready`).

A persistent Node host has no GitHub deployment record, so its activation rests on the observation record and
its cited evidence runs. That is weaker than the consumer case and is a stated limitation.

### Stable publication flow

```text
CI success on main ─► authorize (exact CI, main head)
                        │
                        ▼
      general-availability job  (actions/contents/pull-requests: read; no NPM_TOKEN,
                                 no id-token, persist-credentials: false, no install)
        release-state.ts scope ── stable=false (0.x, RC) ─► gate skipped, job succeeds
                                └ stable=true ─► ga-readiness.ts --publishing
                                                   NO-GO ─► job fails ─► release job never starts
                                                   GO    ─► verdict=GO output
                        │ (needs: success)
                        ▼
      release job: classify (STRATA_RELEASE_STABLE_1_0 AND STRATA_GA_VERDICT=GO, else BLOCKED)
                   → RC gate (prereleases only, unchanged)
                   → "Require General Availability GO for a stable release"
                   → changesets/action (the first step able to publish)
```

The GA gate runs in its own job, before the job that holds `NPM_TOKEN`, `id-token: write` and write
scopes. A NO-GO stops the workflow before any credential is present. The classifier and an explicit
step re-check the verdict immediately before `changesets/action`.

**Post-1.0 releases.** Any stable `1.x` puts the gate in scope, and with `--publishing` the gate requires
exactly `1.0.0`. So `1.0.1` or `1.1.0` cannot publish until a post-1.0 release policy replaces this rule.
That fails closed on purpose: no later stable version can bypass GA.

### Relationship with RC0 and later RCs

The GA candidate is the published RC0 tuple (`2fc5213b0a046580`, harness `857fa82`, source `97d4029`,
publish `3f6cd0b`). The RC0 post-phase GO is re-run, not trusted. If a runtime change is needed, it ships as
RC1 through SPEC-004. Updating the GA candidate to RC1 then invalidates every proof bound to the RC0 tuple,
because those proofs bind to RC0's harness, candidate and publish commits. RC0 history is never rewritten.

### Adding evidence

1. Obtain the proof: a hosted run, a merged decision PR with its `GA-Decision:` line, a consumer adoption
   and deployment, or a committed observation report.
2. Record it in `tools/ga/ga-evidence.json` under the criterion's slot key. Run `pnpm release:ga:report`
   (it needs `GITHUB_TOKEN` or `GH_TOKEN` for GitHub rate limits) and check that it verifies.
3. A criterion becomes PASS only in a maintainer-merged pull request that changes its status to `PASS` and
   ticks its box in RELEASE-1.0.md. That merge is its `acceptance` proof, recorded in a follow-up.

### Reviewing a maintainer decision

A decision PR states its scope on its own line (`GA-Decision: cloudflare-cold-start-memory`), what was decided,
the evidence it rests on, and what is disclosed instead of measured. The gate verifies who merged it and
where; it cannot judge the content. Reviewing that is the maintainer's job, and merging is the decision.

## Constraints

- Read-only: no npm publication, version change, deployment, GitHub write or workflow dispatch, and the ledger
  is only read.
- Fail closed: an unreadable proof, an unknown commit, a missing permission or a changed artifact is a blocker.
- No criterion wording changes to make the gate pass. The document and the catalog change together, in review.

## Acceptance criteria

1. `pnpm release:ga:check` on the current repository prints PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0,
   verifies all 7 PASS rows, prints **NO-GO** and exits 1. `--report` prints the same and exits 0, under a
   "REPORT ONLY" banner.
2. Any ledger that omits, duplicates, reorders, reclassifies or adds a criterion, or adds a field, is NO-GO.
3. A PASS counts only if every slot verifies. Each negative control in the tests turns a fully evidenced GO
   world NO-GO.
4. A stable `1.x` is BLOCKED by `classifyRelease` unless it has both the authorization and `GO`. Release cannot
   reach `changesets/action` for a stable version without the GA job's GO.
5. The GA job holds no publication credential. RC and `0.x` publication paths are unchanged, and the RC0
   post-phase verdict stays GO.

## Required tests

- `tools/ga/lib/ga-readiness.test.ts` (`pnpm test:ga`): the catalog against the committed RELEASE-1.0.md;
  the committed ledger (7 / 25 / 0 / 0, NO-GO, 25 blockers, determinism); every open criterion claimed PASS,
  alone or all together with borrowed proofs, stays NO-GO; a fully evidenced world is GO, and every negative
  control turns it NO-GO; source equivalence and lockfiles.
- `tools/release/lib/publication-visibility.test.ts`: authorization without GA GO, GA GO without authorization,
  and RC/`0.x` unaffected.
- `tools/ga/lib/ga-sources.test.ts`: the deployment reader's identity and timestamp fields.
- `tools/ci/lib/persistent-node-external.test.ts`: the external workflow's trigger, permissions, environment,
  commands and fail-closed target guard.
- `tools/ci/lib/release-ga-gate.test.ts`: the job boundary, permissions, step order and the catalog's job names.
- The RC rehearsal (`pnpm release:rc:rehearse`) asserts that authorization alone is BLOCKED.

## Compatibility concerns

None for consumers. The GA job needs Node 22 and full git history (`fetch-depth: 0`).

## Risks

**`release-pipeline-observed` for a future RC1.** This spec changes `release.yml` and files under
`tools/release/`, which SPEC-004 counts as pipeline changes. #215 already changed `tools/release/lib/`. Two
changes since the last observed publish exceed SPEC-004's one accepted change, so RC1 cannot reuse RC0's
pipeline evidence as is. See the [report](../research/ga-readiness-gate.md#future-rc-pipeline-qualification)
for the options. None is self-accepted here.

## Definition of Done

The gate, ledger, workflow integration, tests and documentation are merged. `main` CI is green, and the
maintainer holds a NO-GO verdict with a ranked blocker list.

## Explicitly out of scope

Publishing RC1 or 1.0.0, exiting pre mode, closing any criterion, enabling private vulnerability reporting,
Cloudflare or persistent-Node infrastructure, ForgeCMS changes, Analog 3, and the I-3 diagnostic.
