# Current implementation audit

## RC4 final authorization (2026-12-11, branch `release/rc4-final-authorization`)

[Record](research/rc4-final-authorization.md). Candidate `d71f62a` (merge of #236), package tree unchanged since #235.

- **Pre-phase evidence on the candidate:** CI 48734241442, Extended 48742549460 (`all`, `both`), larger islands
  48742572871 (8/32/128), Cloudflare packed 48781434266 (0 failing); baseline rows reused from the stable 0.x
  harness. The six pipeline PRs now carry the maintainer's `RC-Pipeline-Change: accepted`.
- **Ledger:** `tools/release/rc-evidence.json` targets `1.0.0-rc.4`; `published` stays `null`; post rows NOT RUN.
  The maintainer's merge of the authorization PR is `support-contract-review` and authorizes publication.
- **Not yet:** governance (the `npm-publish` approval must exist before that merge), publication, capture,
  post-phase. GA: RC0, NO-GO.

## RC4 publication recovery (2026-12-10, branch `release/rc4-publication-recovery`)

[Record](research/rc4-publication-recovery.md). Supersedes the "next candidate `1.0.0-rc.3`" statements below.

- **Versions:** `main` (`1df244b`, after Version Packages #235) is at `1.0.0-rc.4` for all three packages,
  **unpublished**; no Changeset is pending and no Version PR exists. npm holds only `1.0.0-rc.0` of the 1.0 line;
  rc.1, rc.2 and rc.3 are versioned numbers that will never be published. RC4 is qualified as versioned: no RC5.
- **Release:** run 48524876502 prepared and verified the RC4 artifacts and stopped at "Authorize release
  candidate" because the ledger still describes RC0 — the intended refusal.
- **Tooling:** the deployed upgrade/rollback names its A and B tuples, refuses unpublished or mixed tuples before
  deploying, and proves the executed transition; Extended has a dispatch-only 8/32/128-island suite. No package
  source changed.
- **Not yet:** governance (9 NOT CONFIGURED, 1 unverifiable), six `RC-Pipeline-Change: accepted` markers,
  candidate-bound pre-phase proofs, the RC4 evidence PR, publication, post-phase qualification. GA: RC0, NO-GO.

## RC3 final performance qualification (2026-12-09, branch `stabilize/rc3-final-performance-qualification`)

[Report](research/rc3-final-performance-qualification.md). Unpublished; RC0 is unchanged; GA stays NO-GO.

- **Performance:** the full-stack harness runs 8-, 32- and 128-island profiles (128 is the per-host boundary
  limit) with repeated local islands, repeated installed-library islands, cross-instance negative controls,
  hydration phases and destruction checks, in all four arms.
- **Package (server-components, patch):** the server-only scan's fast path now ends a line comment at every
  line terminator and parses Unicode-escaped keywords; before, a CR-, U+2028- or U+2029-ended comment hid an
  assertion from the scan (a `?raw`/`?url` import of such a module was not refused).
- **Website:** `strata.andersseen.dev` is the canonical host.
- **Versions:** the Version Packages rehearsal gives `1.0.0-rc.3` for all three packages; the release pipeline
  is unchanged from `main`.

## Final audit closure (2026-12-09, branch `stabilize/rc2-final-audit-closure`)

[Report](research/final-audit-closure-rc2.md). Unpublished; RC0 is unchanged; GA stays NO-GO.

- **Packages (server-components, patch):** the server-only diagnostic prints the whole import chain,
  deterministically, and the source scan parses far fewer modules; the `/ssr` provider refuses a server config in
  which another `ErrorHandler` replaced it (it answered 200 for failed renders before); the build warns when only
  one `/ssr` half is imported, and the SSR warnings now reach the terminal under Analog.
- **Lanes:** `pnpm release:lanes` separates the current source-packed, current published, current frozen and
  historical `1.0.0-rc.0` lanes; Extended runs only what is available and says why the rest is not.
- **Versions:** `main` is at `1.0.0-rc.2` (unpublished, as is rc.1); the next proposal is `1.0.0-rc.3`.

## RC1 final product stabilization (2026-12-08, branch `stabilize/rc1-final-product-stabilization`)

[Report](research/rc1-final-product-stabilization.md). Unpublished; RC0 is unchanged; GA stays NO-GO.

- **Finishes #221:** every item its report left open has a
  [disposition](research/rc1-final-product-stabilization.md#disposition-of-the-items-221-left-open).
- **Packages:** a Node client disconnect ends a `streamResponse()` body; boundaries forwarded into a boundary
  and unreadable package slots are refused at build time; a build warns when Server Components are present and
  the `/ssr` contract is never imported. `main` now carries #222 (`1.0.0-rc.1`, unpublished); the three changesets added here version to `1.0.0-rc.2`.
- **Tuple:** the workspace and every external fixture run Angular 22.3.2, Analog 2.9.8, Nitro 2.14.0, Vite
  8.4.1 and Wrangler 4.171.0 ([proposed RC1 tuple](../COMPATIBILITY.md#proposed-rc1-framework-tuple)). It is not
  qualified until Extended, the frozen capture and a deployed run exist for the candidate.
- **Adoption:** Controllers only, Server Components only and both are verified from packed tarballs
  (`pnpm test:adoption-paths`).
- **Website:** five demonstrations under `/demos`, with browser tests on five Playwright projects, inside the
  site's leak gate on Node and local workerd.

## RC1 product and runtime work (2026-12-04, branch `stabilize/rc1-product-runtime-excellence`)

[Report](research/rc1-product-runtime-excellence.md). Unpublished and partial. Package sources now differ from
RC0 (registration and decorator diagnostics, composition refusals, island rollback, smaller browser runtime).
RC0 is unchanged; GA stays NO-GO.

## Pre-1.0 independent audit remediation (2026-12-04, branch `stabilize/pre-1.0-independent-audit-remediation`)

[Report](research/pre-1.0-audit-remediation.md). No package source changed; RC0 is unchanged. Channels: `latest`
core 0.2.2, analog 0.13.0, server-components 0.17.0; `next` and `rc` 1.0.0-rc.0. Repository protection is
**not configured**. ForgeCMS has adopted the RC and is not deployed. A stable 1.0 now requires RC1 (build-input
drift, [SPEC-006](specs/006-stable-artifact-equivalence.md)). GA stays NO-GO.

## ForgeCMS adoption and GA evidence hardening (2026-12-03, branch `release/ga-consumer-adoption-evidence`)

[Report](research/real-application-production-readiness.md#forgecms-adoption-2026-12-03). No package source
changed; nothing was published, deployed or dispatched.

- **Adopted:** ForgeCMS #130 (`067154e60521cf7fd82d87773e1b60183a2b2628`) installs the exact `1.0.0-rc.0` tuple
  from npm; hosted consumer CI 46967782518 is green. Not deployed and not in use.
- **GA matrix:** PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0. Verdict **NO-GO**.
- **Stronger proofs:** the consumer CI workflow and the `production-editorial` environment are code-defined; the
  consumer rollback needs three GitHub deployments (A → B → A), never a rehearsal run.
- **Persistent Node:** `persistent-node-external.yml` exists and has not run; upgrade/rollback has no workflow.

## General Availability gate (2026-11-30, branch `release/ga-readiness-gate`)

[SPEC-005](specs/005-general-availability-readiness.md), [report](research/ga-readiness-gate.md). No package
source changed, and nothing was published.

- **GA catalog and ledger:** the 32 RELEASE-1.0 criteria now have stable ids and code-defined proof slots
  (`tools/ga/lib/ga-catalog.ts`). Their state lives in a separate ledger (`tools/ga/ga-evidence.json`): PASS 7,
  PARTIAL 22, BLOCKED 0, NOT RUN 3, unchanged.
- **`pnpm release:ga:check`:** verifies all 7 PASS rows live (GitHub runs, maintainer merges, npm tuple and
  provenance), re-runs the RC0 post gate (GO), checks package source against the RC candidate, and prints
  **NO-GO** with 25 ranked blockers. `pnpm release:ga:report` prints the same and exits 0.
- **Stable publication:** Release now needs `STRATA_RELEASE_STABLE_1_0=authorized` **and** a GO from a read-only
  `general-availability` job that holds no npm credential. RC and 0.x publication are unchanged.
- **Dependencies:** Tailwind 4.3.5 for the website and Relay (Dependabot #212, #214), framework tuple unchanged.
- **RC1 pipeline evidence:** two pipeline changes (#215 and this one) now follow the last observed publish. A
  future RC1 needs a maintainer decision on how to requalify `release-pipeline-observed` (see the report).

## Real application and production readiness (2026-11-30, branch `stabilize/real-application-production-readiness`)

[Report](research/real-application-production-readiness.md). RC0 is unchanged and still qualified (`--phase=post` GO, registry verified). Package source on
`main` is byte-identical to the published rc.0; RC1 is not necessary.

- **Angular 22.3.0 (#210):** the workspace moved; the frozen tuple did not. The published RC built with 22.3.0
  passes the full registry consumer (475 checks, 0 failing) through the new `STRATA_COMPAT_ANGULAR` lane, which is
  refused on the frozen tuple. Compatibility evidence, not qualification.
- **Real consumer:** ForgeCMS's editorial desk (ForgeCMS `main` `9486e86`, still on 0.x there), exported out of
  tree and moved to the exact RC tuple, passes every suite on Angular 22.2.7 and 22.3.0, migrated to
  `publicOrigin`, and behind a TLS proxy. Not adoption at the time (superseded 2026-12-03 by ForgeCMS #130).
- **Persistent Node:** recipe, templates and `pnpm test:persistent-node`; the frozen-RC rehearsal passes 108
  checks. No authorized target, so persistent-node stays NOT RUN.
- **Issue #117:** every transition has hosted evidence (`pnpm release:transitions`); the PR references `Closes #117`.
- **GA matrix:** PASS 7, PARTIAL 22, BLOCKED 0, NOT RUN 3 (audit-only criteria closed on RC evidence).

## Strata 1.0.0-rc.0 published (2026-11-27)

[Report](research/rc0-published-qualification.md). Version Packages #203 first failed Verify on two prerelease
defects (a manifest test expected `-next.N`; the tarball inspector refused prereleases). They were fixed in #204,
re-landed as #206 after a revert (#205) of four work-in-progress commits that had reached main without review.

- **Corrected candidate:** `97d4029866218c61ac606f0f4196cb0766bb5117`, requalified (CI 45981200362, Extended
  45981218495, Cloudflare packed 45981222817). Decision and ledger in #207; the pre-phase gate printed GO on `668abea`.
- **Published:** by Release 46026262608 from `3f6cd0b` (merge of #203). All three packages are at `1.0.0-rc.0`
  with provenance; `next` and `rc` point to the RC, and `latest` stays on 0.2.2, 0.13.0 and 0.17.0. No stable
  1.0. `@strata-sc/h3` remains private.
- **Post-phase:** qualified. Frozen RC `2fc5213b0a046580`, harness `857fa82` (#208). Extended 46057150465 covers
  frozen and Node production, Cloudflare registry 46057154593 the deployment, and upgrade-rollback 46057670068 the
  deployed 0.x → RC upgrade with retained rollback. `--phase=post` prints **GO**. Not GA: the real application,
  persistent Node, Cloudflare cold start and memory, and issue #117 remain open.

## RC0 final qualification (2026-11-26, PRs #200 and #201)

[Report](research/rc0-production-requalification.md#final-rc0-qualification-2026-11-26). The support contract now cites S-1 on deployed Cloudflare Pages, and the declared Angular range
`^22.1.7` is kept apart from the qualified version 22.2.7 (#200, merged).

- **Candidate:** #200's merge commit, `e030175238efdee85ae7c443c4bf48970ff364bc`. Its `packages/` tree is the
  same as at `4888fe6`.
- **Baseline:** unchanged; frozen `e04b7bb1180795f3`, harness `4888fe6cfa6ece91901f80b243f66fcbd3358b22`.
- **Evidence:** the twelve pre rows pass in `tools/release/rc-evidence.json`. The candidate-bound runs are CI
  45798002521, Extended 45798227520 and Cloudflare packed 45798239344. The baseline-bound runs on `9a9a943` are
  Extended 45779687445, Cloudflare registry 45779695332 and upgrade-rollback 45780901828. Release 45694359277 is
  the observed publication.
- **Gate:** `--phase=pre` is NO-GO on one blocker, `support-contract-review`, which the maintainer's merge of the
  ledger PR supplies.
- **Registry:** no RC exists; `latest` and `next` are on 0.2.2, 0.13.0 and 0.17.0.

## RC0 production requalification (branch `stabilize/rc0-production-requalification`, PR #198)

[Report](research/rc0-production-requalification.md). Published through the corrected pipeline (Release 45694359277):
core 0.2.2, **analog 0.13.0**, server-components 0.17.0; `latest` and `next` on them, provenance attested, **no RC
exists**. Frozen as `e04b7bb1180795f3` on Angular 22.2.7, Analog 2.9.7, Nitro 2.13.6, Vite 8.3.8, Wrangler 4.161.0.

- **S-1**: exercised from the installed packages on Node, Node production, local workerd and DEPLOYED Cloudflare
  Pages (packed and registry). A real reverse proxy is not covered.
- **S-2**: the README example compiles from the published 0.13.0 declarations, TypeScript 6.0.3 and 5.9.2.
- **A/B**: server-components 0.16.0 → 0.17.0 on analog 0.13.0; DEPLOYED upgrade and retained-artifact rollback
  pass on the branch.
- **Branch evidence**: CI, Extended `suite=all islands=both` (13 of 13) and the three Cloudflare qualifications
  pass. Merged as `4888fe6`, the candidate; CI on it is green. Extended and Cloudflare on `main` are still to
  be dispatched; the ledger is unchanged.
- **Performance**: browser budgets unchanged; the native Worker graph doubled (Analog router 2.8.1 bundles
  `@analogjs/content`), Strata's share did not move.

## Pre-RC0 consolidation (branch `stabilize/pre-rc0-consolidation`, PR #196)

[Report](research/pre-rc0-consolidation.md). Published, unchanged: core 0.2.2, analog 0.12.1, server-components 0.17.0;
`latest` and `next` on them; **no RC exists**. The RC0 entry (#187) is withdrawn and Version Packages #188 superseded.

- **Dependencies**: Dependabot #191–#195 consolidated. Proposed tuple: Angular 22.2.7, Analog 2.9.7, Nitro 2.13.6,
  Vite 8.3.8, Wrangler 4.161.0, Playwright 1.65.0, `@types/node` 22.20.5. Every external fixture moved to it.
- **S-1** (`@strata-sc/analog`, unpublished minor): `request.url` origin is `publicOrigin` or transport information,
  never `localhost`, never `X-Forwarded-*`. UNIT, LOCAL NODE, Vite dev, LOCAL WORKERD. Not deployed.
- **S-2**: constructor-injected controllers with a typed factory; additive types. UNIT, PACKED (declarations, TS 6.0/5.9).
- **Release**: the rehearsal starts from the repository's real Changesets state. UNIT and local from three real
  trees. `release-pipeline-observed` reset; the ledger names no candidate.
- **Next**: merge, then Release publishes analog 0.13.0 through the corrected pipeline; then SPEC-004 from step 1.
  Done on 2026-11-25: #196 merged, Release 45694359277 published analog 0.13.0 (see above).

## RC0 release train (2026-11-07)

Published baseline: core 0.2.2, analog 0.12.1, **server-components 0.17.0**, through the corrected pipeline (Release
run 42237367717, publish, tag alignment and registry verification all green). Frozen as `983f7131e39574e0`.
**No RC exists.** Next: hosted baseline qualification on the recapture's merge commit, then the RC-entry PR.
[Report](research/rc0-production-qualification.md#update-rc0-release-train-2026-11-07).

## RC0 blocker closure (branch `fix/rc0-qualification-reliability`)

Published: core 0.2.2, analog 0.12.1, server-components 0.16.0. Manifest 0.17.0 (`/ssr` integrity) is unpublished:
Release refused `79f7764` because its CI failed. **No RC exists, and no evidence is recorded for one.**

- **Local workerd**: every socket bound by the kernel, one start path, and process-group cleanup.
- **Islands**: the double request was the harness re-clicking into Angular's event replay; arm A reproduces it. Hydrated
  and replayed interaction are separate, exact proofs on one and three islands.
- **RC gate**: code catalog, hosted proofs read from GitHub, identity recomputed from git, separate `pre` and `post`
  phases. Release runs it before publishing any `-rc.` version.
- **Open**: the Analog G2 trace variation is unexplained, see [RISKS](RISKS.md).

[Report](research/rc0-production-qualification.md#update-qualification-blockers-closed-2026-11-06-branch-fixrc0-qualification-reliability).

## RC0 qualification (branch `stabilize/rc0-production-qualification`)

[Report](research/rc0-production-qualification.md). Published tuple: core 0.2.2, analog 0.12.1, server-components 0.16.0,
frozen as `893a15145303f585`. `next` of server-components is still 0.14.0 until the fixed Release runs.

- **Release**: acceptance, commitment and propagation are separate states; decisions read uncached registry endpoints.
  UNIT and live read-only. No real publish through it yet.
- **`/ssr`**: per-request slot and a render handshake; a broken integration refuses with HTTP 500. Unpublished.
- **Node**: hosted production-process evidence for both candidates. No deployed Node.
- **RC gate**: `pnpm release:rc:check`, `pnpm release:rc:rehearse`, a stable `1.x` guard.

## Installed package graph integrity (branch `fix/server-only-installed-package-graph`)

Package change: `@strata-sc/server-components` minor, no new API
([report](research/installed-package-graph-hardening.md)).

- **Defect**: `?raw`, `?url`, `new URL()` and every worker graph shipped marked modules in successful builds, workers and
  `new URL()` for app modules too. Package re-exports through ordinary imports already failed safely, with a weaker
  diagnostic.
- **Change**: re-export walk from the reached entry through Vite's client resolver; the same hooks in `worker.plugins`;
  a query guard in `load`; an emitted-output check. Diagnostics name importer, package entry, chain, assertion and fix.
- **Evidence**: UNIT, PACKED CONSUMER, LOCAL NODE, LOCAL WORKERD, CHROMIUM. Firewall-off controls per scenario and per-guard
  mutation runs. Not deployed. Unmarked package code is still not classified.

## SSR failure contract (branch `feat/ssr-failure-contract`)

Package change: `@strata-sc/server-components` minor, new opt-in `/ssr` entry
([report](research/ssr-failure-contract.md)).

- **API**: `provideStrataSsrFailureHandler(RESPONSE)` + `withStrataSsrFailureContract(render)` +
  `STRATA_SSR_FAILURE_DOCUMENT`. Imports only `@angular/core`; request-owned `WeakMap` state keyed by the
  response object; never in the browser graph. IMPLEMENTED, UNIT (14 tests + package-boundary checks).
- **Qualified through the installed tarball** (full-stack packed consumer, Node production + local
  workerd): constructor, injected service, template after partial output, boundary refusal, bootstrap
  initializer, non-`Error` initializer rejection and render-set private header all answer 500 / `no-store`
  / generic document; handled error and application 404 unchanged; 24-way overlap; one redacted log line
  per failed request. TS 6.0.3 and 5.9.2 declarations; public API inventory updated.
- **Not opted in**: the packed Server Components consumer pins native HTTP 200 for a throwing page, the
  entry absent from its output, and Angular's default log exposing the private message (negative control).
- **Not changed**: streaming SSR, committed responses, hydration errors after delivery, Router subtree
  navigation. 1.0 criterion #15 stays PARTIAL (no real application uses the contract).

## Pre-1.0 hardening (branch `stabilize/pre1-ci-edge-runtime-hardening`)

Tooling, fixtures, CI and documentation only; no package change ([report](research/pre1-runtime-hardening.md)).

- **CI**: eleven measured jobs, 10.2 min hosted wall for a full run (was 22.9–32.3), coverage enforced
  by `pnpm test:ci` against `tools/ci/required-commands.json`; main runs are never cancelled
  ([CI report](research/ci-acceleration.md)).
- **F6 resolved**: invocation-owned read receipts (`x-fixture-read-receipt`) replace per-isolate
  counters; `pnpm test:full-stack-multi-isolate` reproduces the old failure and passes the new protocol
  across two Node processes and local workerd; DEPLOYED GO.
- **SSR failure contract**: an application-owned `ErrorHandler` + render wrapper in the full-stack
  fixture turns unexpected render failures into a generic HTTP 500 before commit (public APIs only);
  packed, local workerd and deployed. The internal fixture keeps native HTTP-200 behavior as control.
- **Candidate** `402f33e953f9a04b`: core 0.2.2, analog 0.12.1, server-components 0.14.0; keep-alive after
  413 verified through the published 0.12.1 (0.12.0 fails it).
- **Deployed upgrade/rollback**: first DEPLOYED GO (run 42058305233).

## M5 production qualification (branch `stabilize/m5-production-qualification`, PR #170)

Tooling, tests, CI and documentation only; no package change ([report](research/m5-production-qualification.md)).

- **Frozen candidate** `318670103337b243` (`tests/full-stack-candidate`): core 0.2.2, analog 0.12.0,
  server-components 0.14.0 with the complete captured npm tree. `pnpm test:full-stack-frozen-candidate`
  reinstalls it with `npm ci` and passes the full Node/workerd/Chromium consumer (PUBLISHED REGISTRY, local).
  Fresh installs remain the drift detector.
- **Controller scaling profile** (`STRATA_PERF_CONTROLLERS=8`): eight controllers / 32 native routes,
  request-scoped ledger, guard, schema, 1 MiB limit, failure burst with cleanup accounting and the 413
  keep-alive regression, in all four arms.
- **Upgrade/rollback** moves to the published pair server-components 0.13.0 → 0.14.0 and adds a
  deployment-aware phase (local rehearsal by default; real deployment only through the manual workflow).
- analog 0.12.1 is still unpublished (`VERSION_REQUIRED`); issue #117 stays open.

## M3/M4 contract stabilization (branch `stabilize/m3-m4-contract-hardening`; hosted CI pending)

From `origin/main` `bf00a944544d1f6533d4b05a1876449ff59b7dd3` (published core 0.2.2, analog 0.12.0,
server-components 0.14.0). Full record: [report](research/m3-m4-contract-stabilization.md).

- **Production defect fixed** (`@strata-sc/analog` patch Changeset): on Nitro node-server, a 413 for an oversized
  `readValidatedJson()`/`readValidatedForm()` body left the keep-alive connection out of step and the next request on
  it failed with a bare Node `400` (reproduced on every attempt; raw-socket A/B against the real server). The
  bounded Node reader now drains instead of destroying the message. IMPLEMENTED, UNIT, LOCAL NODE, PACKED CONSUMER.
- **Release tooling defect fixed:** dist-tag verification failed two hosted Release runs on npm read-after-write lag
  although the tag moves had succeeded; it now re-reads with bounded backoff and still fails closed. UNIT only.
- **CI:** the Extended workflow was rejected with zero jobs since PR #167 (`runner.*` in job-level `env`); repaired,
  and a pinned actionlint now validates every workflow on each PR. `pnpm format:check` and `pnpm test:analog` were
  not invoked by any workflow; both are now mandatory. Extended's `registry` suite runs the published full-stack tuple.
- **External consumers:** the packed Angular DI consumer now runs the full composition matrix through installed
  packages (90 checks) and characterizes the workerd JIT NO-GO as failing safely; the packed Server Components
  consumer qualifies a hydration commit rollback (Node and local workerd); the full-stack consumer checks the public
  API inventory against installed declarations, runtime exports and `tools/package-consumer/public-api.json`.
- **Contracts pinned, unchanged:** inherited-controller overrides and non-virtual factory dispatch; SSR integrity
  classifier negative controls (an HTTP 200 shell never passes), which also fixed a verifier false negative for
  HTML-escaped structured canaries.
- **Not changed and still open:** HTTP 200 for unexpected Server Component render failures (no supported seam);
  cancellation without an adapter signal; active-request shutdown (no public Nitro drain seam: NOT QUALIFIED);
  workerd Angular DI; shared SSR/controller DI; Router subtree navigation; streaming SSR; production deployment.

## Adversarial full-stack security (merged PR #167; PR and main CI passed; Extended job first runnable 2026-11-05)

Starting from main `475e36902afb5a751ab7d7124f37682d50c4f07a`, this branch adds source-mutated production consumers for tenant-ownership removal, cross-tenant data substitution and browser-private-marker leakage. All three mutations passed through isolated fixture copies and the existing packed consumer; the exact published-registry tuple also passed. Hosted PR checks remain pending. See the [adversarial security report](research/full-stack-adversarial-security.md). No production isolation or M4/M5/1.0 qualification is claimed.

## Full-stack authorization isolation (merged PR #166)

From fetched `origin/main` SHA `55be0abae0440c42b86f8a53a77638c582aa3ae7`, branch `test/full-stack-authorization-isolation`, the external consumer passed 402 packed checks and the exact published-registry tuple passed 395 checks on Node, local workerd and Chromium. Strict TS 6/5.9 declarations and private-marker/credential scans pass. PR #166 CI, Entwine docs and registry verification workflows passed. Artifact identities and limits are in [the report](research/full-stack-authorization-isolation.md). Source-mutated ownership/data-substitution controls and separate Extended workflow runs remain open. This does not complete M4/M5 or establish production isolation.

## Full-stack performance baseline repair (feature branch; pending hosted CI)

From `f635237d7efcf93c9adcd707665f5227016aa887`, the scheduled Extended run [41440983466](https://github.com/Andersseen/Strata/actions/runs/41440983466) failed: `@strata-sc/analog` declares `@standard-schema/spec`, so arms B and D locked a package A and C lacked. The shared fixture now pins it, the runner fails fast on any unpinned third-party Strata dependency, tuple diagnostics name package, arms, values and reason, and three negative controls were added. Both island profiles passed locally on Node, workerd and Chromium with an identical 825-entry tree and a COMPARABLE verdict. **LOCAL BASELINE RESTORED; HOSTED EXTENDED RUN: NOT RUN.** No budget, threshold or 1.0 gate changed. See the [report](research/full-stack-performance-dependency-regression.md).

## Published-registry upgrade and rollback qualification (feature branch; pending hosted CI)

From `d894d135c7231735e4454788fca096af64344da4`, `pnpm test:full-stack-registry-upgrade-rollback` installs two
published tuples (`core` 0.2.2 + `analog` 0.12.0 + `server-components` **0.12.0** as A, **0.13.0** as B) into two
external consumers, builds each independently with a distinct application build id, and drives genuine A/B
artifacts through an edge in Chromium on Nitro Node and local workerd: both stale-asset mismatches are
classified `build-mismatch` with no island instantiated, bounded recovery converges or fails closed, and the
A → B → A tab sequence ends with a healthy rolled-back page (988 checks, 0 failing).
**LOCAL UPGRADE/ROLLBACK QUALIFIED; REAL DEPLOYED UPGRADE/ROLLBACK: NOT RUN.** Fixture additions are opt-in
(`STRATA_BUILD_ID`, `STRATA_STABLE_ENTRY`, `VITE_STRATA_UPGRADE_PROBES`); defaults and the existing gates are
unchanged. One synthetic application and one three-file package delta; not production adopted; M4, M5 and 1.0
stay open. See the [report](research/full-stack-registry-upgrade-rollback.md).

## Full-stack published-registry qualification (feature branch; pending hosted CI)

From `e2734b191208a979ef89c94b08ce1971cb5551db`, `pnpm test:full-stack-registry-consumer` installs
`@strata-sc/core@0.2.2`, `@strata-sc/analog@0.12.0` and `@strata-sc/server-components@0.13.0` from npm at
exact versions into the external full-stack fixture and runs the shared Node production and local
workerd verifier: **PUBLISHED-REGISTRY QUALIFIED** for that tuple (359 checks; lock, integrity,
byte-identity and single-copy checks; TypeScript 6.0.3 and 5.9.2). The existing manual workflow, dispatched
with `source=registry` ([run 41409890385](https://github.com/Andersseen/Strata/actions/runs/41409890385)),
deployed that tuple to the isolated `strata-fullstack-qualification` project and the public-URL verifier
passed, concurrency included (829 requests, 0 anomalies): **DEPLOYED QUALIFIED** for the tuple and the
synthetic fixture. A missing version exits 3, NOT AVAILABLE, never GO. The source-packed gates are unchanged
and still pass. The historical Cloudflare concurrency anomaly is still unexplained. Not production adopted;
M4, M5 and 1.0 stay open. See the [report](research/full-stack-registry-qualification.md).

## Server Components client reference identity for 0.12.0 candidate

From synchronized `main` SHA `02b06a17dbd5e9221bf02367beadabfbf84e54ee`, on
`feat/server-components-client-reference-integrity-v012`. The Vite analyzer already rejected
ambiguous selectors at build time; the candidate closes the remaining runtime gap. Generated
surrogates now pass `{ type, expectedSelector }` to `provideClientReferences`, and the host checks the
real Angular component selector (public `reflectComponentType`), rejects two distinct components
claiming one selector (previously the last silently won) and rejects non-components, as a
`reference` failure inside the existing all-or-nothing preflight. Evidence levels are recorded in the
[candidate report](research/server-component-reference-integrity-v012.md). This is not M4 or 1.0
certification.

## Installed Angular package islands, production qualification slice (feature branch; pending hosted CI)

From `origin/main` SHA `4baa004fa92b78e725f0ae340c2f39c4af054bcc`. A real, separately partial-compiled
Angular library (two npm tarballs, v1 and v2) is installed with npm beside the real Strata tarball into a
consumer outside the workspace and used as client islands in two different Server Components on one page.
**PACKED-CONSUMER QUALIFIED locally** on Nitro Node, local workerd and Chromium: Angular linker proof, a
build-time negative matrix, a browser-time reference matrix (host-atomic refusal, ErrorHandler/observer
exactly once, SSR DOM identity, healthy sibling host, no reload), package upgrade/downgrade and
clean/warm/`--force` Vite cache characterization, canary confidentiality with a scanner control, and a measured
cost series. One package behavior changed: a client-reference descriptor with any key besides `type` and
`expectedSelector` is now refused (`reference`); a minor Changeset records it. A directive registered as a
component builds and is refused only in the browser. Not hosted-CI qualified, deployed or production adopted;
M4 and Strata 1.0 remain open. See the [installed-island report](research/server-component-installed-island-qualification.md).

## Browser reference refusal integration (0.13.0; test-only)

From `origin/main` SHA `7c6942f5b458335d57265c527b3195362814d300`. The existing failure harness now
mutates one SSR boundary selector before Chromium scripts execute, exercising the real
`StrataIslandHost` unknown-reference preflight. On Node and local workerd it reports one classified
`reference` error and one terminal observation, leaves all boundaries in that host uncreated with
the original DOM nodes, and preserves healthy sibling interaction. The packed 0.13.0 consumer
positive matrix and its existing budget refusal pass. A follow-up browser test injects an accessor-shaped `expectedSelector` descriptor for host B and proves
`StrataIslandHost` refuses it without invoking the throwing getter, on Node and local workerd. This is a
controlled runtime fixture; malformed generated descriptors remain unit-only. Installed-package
selector-negative cases and performance series remain unqualified. This is test-only: an empty Changeset
records no package bump, and there is no 0.14.0 version claim. See [the qualification report](research/server-component-browser-integrity-v014.md).

## Server Components bounded hydration preflight for 0.11.0 candidate

From synchronized `main` SHA `b69e2eec5bf0ba39f322e03143978ab892fba8a2`, on
`feat/server-components-hydration-budgets-v011`. Candidate browser-side budgets are 128 owned
client boundaries and 1 MiB aggregate serialized payload UTF-8 bytes per Server Component host,
alongside the existing 64 KiB individual payload limit. The preflight retains all-or-nothing
hydration and uses the `resource-limit` error category. Package unit tests, Node production/Chromium,
local workerd/Chromium and the packed consumer pass for the candidate. The regular Analog dev suite
passes but does not yet exercise an over-budget host; performance series and hosted CI are pending.
This is not M4 or 1.0 certification. See the
[candidate evidence report](research/server-component-hydration-budgets-v011.md).

## Analog route registration integrity for 0.11.0 candidate

From synchronized `main` `7ac01d44f7c4f20f0817dca661cad135ed956f44` (`@strata-sc/analog` 0.10.0),
branch `feat/analog-route-registration-integrity-v011`. Against the locked H3 1.15.11 / Nitro 2.13.4
router, real parameter-shape collisions are order-dependent: same-method registrations with
`/products/:id` and `/products/:slug` both succeed, and the first registered template supplies the
handler and parameter name. Nitro also shares the parameter-name metadata across methods; GET
`/:id` plus POST `/:slug` delivers whichever parameter name was registered first to both handlers.
Analog registration planning now rejects differing templates with an equivalent supported shape
across the router's Strata-owned routes, independent of method, batch and `apiBoundary`. Identical
templates remain valid across methods. Unsupported Nitro syntax outside the boundary remains
unchecked except for exact method/path duplicates; native registrations remain invisible to Strata.
The Analog suite passes (247 tests); full local build/lint/type/test/format and the runtime, packed
consumer, Server Components regression and E2E matrices passed. Startup registration timings and
unrun/hosted evidence are recorded in the report. PR #145's hosted Verify passed; deploy remained
skipped and no deployed qualification was performed. See the
[candidate report](research/analog-registration-integrity-v011.md).

## Server Components hydration observations (0.10.0 candidate)

From synchronized main `efd14e2d1375e1762846c3ee6ab6bb49d5440609` (`@strata-sc/server-components` 0.9.0).
The browser runtime now supports an optional, application-injector `provideStrataHydrationObserver()` callback.
It emits one immutable terminal host event after a successful all-boundary commit, a preflight refusal, or a
commit failure after rollback. It does not replace Angular `ErrorHandler`, alter skew recovery, include boundary
values or observe later Angular behavior. Unit coverage and the local qualification matrix are recorded in the
[evidence report](research/server-component-hydration-observability-v010.md); unrun and hosted evidence must
remain explicitly marked there. M4 and Strata 1.0 remain open.

## Analog validated URL-encoded forms for 0.10.0 (feature branch)

On branch `feat/analog-validated-forms-v010`, work began from synchronized `main`
`68e4a5135964e3ea6f8f86ef216baa969fe4e429` (`@strata-sc/analog` 0.9.0). The additive
`request.readValidatedForm(schema)` API validates `application/x-www-form-urlencoded` with Standard Schema v1,
inferred outputs and transformations. It reads at most 1 MiB, caps nonempty form fields at 10,000, rejects
malformed percent/UTF-8 encoding and unsupported media/charset with safe existing 400/413/415 envelopes, and
uses request-local reader ownership so raw-first reads cannot bypass bounds or JSON/form readers reinterpret
one another. Repeated values preserve order; nested path syntax is literal. Unit tests pass (241), release-gate
decision tests pass (17), and the real fixture passes Node production, Vite dev and local workerd with 24-request
overlap. The packed consumer and full local CI matrix pass. Hosted CI, live workflow-run transition and deployed
qualification remain open. One Analog-only 0.10.0 Changeset is present. See the [evidence report](research/analog-validated-forms-v010.md).

The same branch fixes issue #117 in a separate release workflow change: publishing now waits for the exact
main push's successful `Verify`, checks that `main` still points to that SHA, and rechecks immediately before
Changesets. The unit decision matrix passes, but hosted workflow-run transitions are not yet verified; issue
#117 stays open until merge and live-transition inspection. At the starting SHA, GitHub Release and npm both
confirm Analog 0.9.0 was published (release run `40120642476`).

## Release pipeline reliability (feature branch)

On `fix/release-pipeline-reliability` (from `6beb420`), Release runs `41425569177` and `41440296534` were green yet
server-components 0.14.0 was never published: `changesets/action` skips publishing when only empty Changesets remain.
Release now classifies state from Changesets and npm (`VERSION_REQUIRED`/`PUBLISH_REQUIRED`/`ALREADY_PUBLISHED`/`BLOCKED`),
and a post-release registry verification fails any run that leaves a manifest version unpublished. Unit-qualified
only; hosted transitions and the 0.14.0 publication are unobserved and #117 stays open. See the
[report](research/release-pipeline-reliability.md).

## Analog header validation for 0.9.0 (feature branch)

On branch `feat/analog-header-validation-v09`, work began from synchronized `main` (`769899c`). `request.validateHeaders(schema)`
validates a frozen, lowercase, string-valued, request-local header snapshot with Standard Schema v1 through the existing
validation path: inferred output, safe `400` with `source: "headers"`, cleanup-first precedence and `input-rejected`
observation. Repeated fields are the native `Headers` combination (`", "`); nothing is split, and no credential is verified.
Implemented, unit tested, locally integrated (`pnpm test:analog-headers` on Node, dev, local workerd) and packed-consumer
type-qualified; not hosted-CI qualified, deployed or adopted. See the [evidence report](research/analog-header-validation-v09.md).

## Analog request observability for 0.8.0 (feature branch)

On branch `feat/analog-request-observability-v08`, work began from synchronized `main`
`ea9b47a1bb49491ee92b840ae75f3209ce4384ea` (@strata-sc/analog 0.7.0). `registerControllers()` gains the opt-in
`onRequestSettled` observer: one frozen, structured observation per Strata-owned invocation (registered route
template, a finite outcome, the phase, a status only where Strata produced it, `streaming`, `cleanup`, and the
monotonic `invocationMs` / `elapsedMs`), delivered once after cleanup has settled, and for an owned
`streamResponse()` when its body completes, fails or is cancelled, not when the handler returns. It carries no
request values, headers, bodies, error details or response content. It is synchronous and isolated: a throwing or
rejecting observer changes neither the response nor the original error. Client disconnect is not observable on the
pinned adapters, so a stream never read or cancelled is never reported. Native routes, `serverFn` and the API
boundary's own 404/405 are not observed. Qualified by 26 unit tests on a real h3 router, `pnpm
test:analog-observability` on the real fixture (Node, dev, local workerd) and the packed consumer. Not hosted-CI
qualified when written, not deployed, no production adoption, observation overhead not measured, and the
publish-before-CI issue #117 is untouched. See the
[evidence report](research/analog-request-observability-v08.md).

## Analog request correlation for 0.12.0 (feature branch)

On branch `feat/analog-request-correlation-v012`, work began from synchronized `main`
`0fc8487e3d926600371e9b0f76e9630b1405815a` (@strata-sc/analog 0.11.0). `registerControllers()` gains the opt-in
`requestCorrelation: true`: one random `crypto.randomUUID()` per Strata-owned invocation, available as
`request.correlationId` before guards run and identical on the `onRequestSettled` observation (also for streams,
until their body settles). Disabled by default, in which case nothing is generated and the observation keeps its
exact previous shape. Never derived from request data, never added to a response, not an identity or authorization
value. Unit tested (24 tests), locally integrated (Node production, Analog dev, local workerd, 24 overlapping
requests) and packed-consumer qualified (TypeScript 6.0.3 and 5.9.2, real Nitro and Wrangler). Measured overhead
about +0.8 us per request and +104 B gzip. Not deployed, no production adoption; hosted-CI evidence is recorded
separately. See the [evidence report](research/analog-request-correlation-v012.md).

## Server Components deployment skew for 0.8.0 (feature branch)

On branch `feat/server-components-deployment-skew-v08`, work began from synchronized `main`
`ef31c0d0d73ef57f3228856bc70e5b7833d5df0f` (@strata-sc/server-components 0.7.0). The 0.7.0 and
Analog 0.7.0 work described below is merged (#118, #119, #120); the Analog 0.7.0 version PR (#121) was still
open and is untouched. `strataServerComponents({ buildId })` compiles a consumer-chosen label into every
environment of one build; server-rendered boundaries carry `data-strata-build` and the browser compares it
before creating any island. `StrataBoundaryError` gains a stable `category`, a confirmed mismatch of two
well-formed identities is `StrataBuildMismatchError`, and `provideSkewRecovery()` adds an opt-in, bounded
(`sessionStorage` counter) reload of the current document for that case only. Protocol numbers are unchanged;
without the option nothing changes. Qualified with three independently built releases of an external consumer
installed from the packed tarball, a document of one served with the script of another, on Nitro Node and
local workerd (125 checks). Not deployed, not hosted-CI qualified when written, no production adoption; scripts
built before the feature cannot detect anything. See the
[evidence report](research/server-component-deployment-skew-v08.md).

## Analog streaming lifecycle for 0.7.0 (merged in #120; version PR #121 open when written)

On branch `feat/analog-stream-lifecycle-v07`, work began from synchronized `main`
`279275eafe7519725b8413046335fc91330795d6` (@strata-sc/analog 0.6.0). The old behaviour is reproduced on the real
fixture: an ordinary `Response` over a `ReadableStream` finds its request-scoped resource already closed when
Nitro reads the body. `@strata-sc/analog` gains `streamResponse(body, init?)`, an explicit opt-in that holds the
invocation's cleanup scope until the body completes, fails or is cancelled, then closes it once (LIFO, awaited,
`AggregateError` rules unchanged). Ownership is claimed after every interceptor settles, so a replaced response
closes eagerly; an owned body read before the claim fails with a configuration error. Every other handler keeps
the eager contract. Qualified on Analog 2.7.2 / Nitro 2.13.4 / H3 1.15.11: Node (production and dev) delivers
incrementally; local workerd (Cloudflare Pages) buffers the body but still releases once. Client disconnect does
not reach the body on either runtime (**NO-GO**; bodies must be finite), and what a client sees after a mid-body
failure is up to the transport (Node: connection left open; workerd: empty `200`). A real compiled `serverFn`
(GET and POST, validated input) runs in the same application, undisturbed by the API boundary; POST needed the
`@analogjs/router` `h3` dependency declared (workspace `packageExtensions`), and on workerd every `serverFn`
answers 500 (Angular JIT). Packed consumers (TypeScript 6 and 5.9.2) stream from tarballs, including a request
Angular injector that outlives the handler. See the [evidence report](research/analog-stream-lifecycle-v07.md).
Experimental fixture evidence: not hosted-CI qualified when written, not deployed, not production adoption, and
not M3 or Strata 1.0 certification.

## Server-only firewall vs the dependency optimizer (0.9 candidate)

From `main` `481976818675519015edddd209b7bd3c4fc3c83d`. A bypass was reproduced against the installed Vite 8.3.0
(Rolldown 1.2.8) dev server: package modules asserting server-only, barrels re-exporting them and dynamic imports of
them were served pre-bundled. `strataServerComponents` now adds a plugin to `optimizeDeps.rolldownOptions.plugins` that
fails the optimizer run (no chunk) and a Connect error middleware that strips frame/source/stack from `[strata]` dev
errors. No new public option. Locally integrated and packed-consumer qualified through
`pnpm test:server-component-optimized-deps`; unit tested; not hosted-CI qualified, not deployed, not production adopted.
The merged release authorizer was found rejecting its own genuine CI run (path spelling) and received a minimal fix
with tests, issue #117 stays open until a hosted run proves it. See the [report](research/server-component-optimized-dependency-firewall-v09.md).

## Server Components SSR integrity for 0.7.0 (merged in #118, released as 0.7.0 in #119)

On branch `feat/server-components-ssr-integrity-v07`, work began from synchronized `main`
`a54948b614368d8d0246f11fca34e72ea02838aa` (@strata-sc/server-components 0.6.0, @strata-sc/analog 0.6.0).
The intermittent Server Component SSR failure (HTTP 200, empty island, `JIT compiler unavailable`) has a
**reproduced mechanism**: Analog builds the `client` and `ssr` environments concurrently with one shared Angular
plugin that discards its compilation output when the first environment ends, so the other environment's files
are skipped and ship with their decorators uncompiled. The plugin now holds each environment at `buildEnd`
until every environment has finished transforming, and a post-transform gate fails a production build that
still contains an uncompiled source-owned Angular class or an unlinked partial declaration. The qualification
suites now classify every SSR answer (an HTTP 200 alone is never a pass) and the packed consumer adds two
failing-build controls, an adversarial environment schedule, and cold-start overlapping first requests. The
mechanism was reproduced by fault injection, **not** observed naturally (0 of 18 un-injected local builds), and
the two CI failures are consistent with it but were never captured with their build output; the failure is
therefore **mitigated and made detectable, not proven eliminated**. See the
[evidence report](research/server-component-ssr-integrity-v07.md). Experimental fixture evidence, not a
deployment and not Strata 1.0 certification.

## External Angular package islands (2026-10-21; merged in #107, released as 0.4.0)

Starting `main` SHA: `88f68832361694caf683d529adc15d5e628559ea`. The `clientComponents` registry,
import matching, alias-aware package references, package surrogate imports and Vite package
prebundling/SSR inclusion are implemented in the feature branch. The Server Components unit suite
passes (257 tests); package typecheck/build and repository lint/format/test gates pass. The isolated
packed consumer passed npm installation, TypeScript 5.9/6 declaration checks, Angular AOT, Node SSR,
Chromium hydration/interaction, installed-plugin server-only tests, Vite dev/HMR, Cloudflare
Pages/workerd SSR and hydration, and graph-confidentiality checks. The consumer library is
independently partial-compiled and packed in Angular Package Format. Hosted CI, measured bundle cost
and production adoption were pending when this was written. See
[package-island evidence](research/server-component-package-islands.md). _Superseded:_ the feature was
merged in #107 and published as `@strata-sc/server-components` 0.4.0 (see its CHANGELOG); the packed consumer
still gates it on every pull request. Production adoption remains unestablished.

## Analog HTTP routing and API boundary for 0.6.0 (merged in #113, released as 0.6.0 in #116)

On branch `feat/analog-http-routing-v06`, work began from synchronized `main`
`b7ab2d6173fc3710ffb9fed92b64a612ba8e8063`. `registerControllers()` gains the opt-in `apiBoundary` option:
explicitly owned prefixes answer a safe JSON `404` for unknown paths, `405` with `Allow` for unsupported
methods, a derived `HEAD` and an opt-in plain `OPTIONS` (never a CORS preflight), without shadowing native
Nitro routes, pages or Analog server-function dispatch. Package unit tests (173), real Analog dev and Nitro
production HTTP checks, the packed external consumer on Node production and local workerd (including a
hydrated island that observes JSON answers), and the full local CI matrix pass. Server functions are covered at
route-table level only; no real `serverFn` module was exercised. The intermittent Server Component SSR failure
seen on PR #112 was reproduced once on main and was unresolved when this was written; it has since been
traced to a reproduced mechanism (see the 0.7.0 section above); see the
[original report](research/analog-http-routing-v06.md). Experimental fixture evidence, not a deployment and not Strata
1.0 certification.

## Analog HTTP application contract for 0.5.0 (feature branch)

On branch `feat/analog-http-contract-v05`, work began from synchronized `main`
`0031b654058dc0658cab65eb2fd360b7dcad4b15`. After main advanced with the
Angular CDK patch update in PR #92, the branch was rebased onto
`ff1034def709abe2d92e13e2fcbb4b39e7fd1b77`. `@strata-sc/analog` adds
`StrataAnalogHttpError`, `jsonResponse()` and `noContent()`. The route boundary
translates expected errors only after successful request cleanup; cleanup
failures and unexpected exceptions retain Nitro's failure behavior. The
fixture's protected inventory API exercises Standard Schema body validation,
401/403 guards, 404/409/422 application errors, 201 JSON and empty 204.

Focused package tests, real Analog Node production/dev HTTP qualification,
local Pages/workerd and packed-consumer behavior pass. Repository build,
lint/typecheck, unit/release/performance tests, integration matrix and Entwine
check/build pass. Website E2E passes against a fresh server on a dedicated
port; the initial default-port run reused an unrelated process on port 3000.
Cancellation remains unavailable: pinned Nitro/H3 does not expose Cloudflare's
native incoming Request signal to the Strata event; the public
`StrataAnalogRequest` has no `signal`. See the
[qualification report](research/analog-http-contract-v05.md). This is
experimental fixture evidence, not production deployment or Strata 1.0
certification.

## Packed Angular DI consumer (2026-10-20)

Starting from synchronized main `8272ce98e3908c40d788ce00363c675917c85a34`,
`test/analog-packed-angular-di-consumer` adds a Node-only profile that installs the current
`@strata-sc/{core,analog,server-components}` tarballs into an external Analog app. Strict
TypeScript 6, a real Nitro Node production server, consumer-owned Angular root/request injectors,
synthetic guard decisions, 24 concurrent requests, request cleanup and the Nitro close hook pass.
This is a **partial qualification**: the complete two-interceptor and validation matrix, failure
precedence, bundle/confidentiality comparison, and broader CI/Entwine reproduction remain open. The
Worker JIT NO-GO is unchanged. See
[the external consumer report](research/analog-packed-di-consumer.md).

## Angular DI with Analog HTTP composition (2026-10-20)

On feature branch `test/analog-di-http-composition`, starting from synchronized
`main` `eb1d17a81283d57569e9dc1b4712dea2623f6fd6`, the existing SPEC-003
`CatalogController` is composed with the existing guard, interceptor,
Standard Schema and cleanup APIs. The separate public SPEC-003 routes retain
their prior behavior. Node dev and Nitro production evidence, provider
overrides, failure precedence, a 24-request matrix and remaining limitations
are recorded in the [composition report](research/analog-di-http-composition.md)
and regenerated [integration baseline](research/analog-integration-baseline.md).
The known local workerd Angular JIT NO-GO is preserved. The minimal packed Node DI profile is
partially qualified; shared SSR/controller DI, real application adoption and Strata 1.0 remain
unqualified.

## Analog request-scoped HTTP interceptors (2026-10-20)

Starting from `8417d60e040190a6a68c91a96f8380db934908bf`, the feature branch
`feat/analog-http-interceptors` adds opt-in onion-style wrappers to
`@strata-sc/analog`. Guards precede interceptors; interceptors wrap the one
factory/handler execution and share its cleanup scope. Focused package tests
pass (109 tests), as do the package typecheck, Node dev/production integration,
packed TypeScript/Node consumers, and local workerd qualification. The full
local CI-equivalent matrix and Entwine validation pass except for the standalone
www E2E `data-app-ready` assertion (no `apps/www` changes; www Server Component
dogfood passes). Hosted Actions are pending after push. This does not qualify
M3, production cancellation or Strata 1.0. See
[the interceptor report](research/analog-http-interceptors.md).

## Analog request-scoped guards (2026-10-19)

The feature branch `feat/analog-request-guards` adds opt-in registration-level
guards to `@strata-sc/analog`. Guards run sequentially before controller
construction, receive immutable route identifiers and the existing request
cleanup hook, and return an explicit allow or 401/403 denial. Identity and
authorization remain consumer-owned. Analog unit, real production/dev Node,
packed TypeScript 5.9/Node, and full-stack packed Node/local workerd fixture
checks pass. The local CI-equivalent matrix and Entwine checks pass, while
hosted Actions remain pending. This is not an M3 or 1.0 qualification. See
[the guard report](research/analog-request-guards.md).

## Opt-in Analog request validation (2026-10-17)

At baseline `41079a32e84f5c8d652fee04d212801571cb97f4`, the feature branch
`feat/analog-standard-schema-validation` adds `validateParams`, `validateQuery`
and `readValidatedJson` using Standard Schema v1 and `@standard-schema/spec`.
The API is opt-in and preserves raw readers. Validated JSON is bounded to 1 MiB;
safe 400/413/415 JSON responses are created only after successful cleanup.
Package-level tests, Zod/Valibot interoperability, transformed output inference,
and 24 overlapping mixed requests pass. Real Analog Node production/dev,
Cloudflare Pages/workerd, packed TypeScript 5.9.2 and full-stack TypeScript 6.0.3
and 5.9.2 consumers pass. External full-stack workerd rehearsal also passes;
no public deployment was run. Evidence and explicit remaining gaps:
[research report](research/analog-input-validation.md). This does not qualify
authentication, authorization, guards/interceptors, production adoption, M3 or
Strata 1.0.

## Full-stack performance scaling: one island versus three distinct islands (2026-10-16)

At `546b35ccb708d784ef46bea2eb35a90736a3da79`, `STRATA_PERF_ISLANDS=1|3 pnpm test:full-stack-performance` runs the
same four arms with one or with three distinct interactive islands (default 1; no other count is accepted).
One island reproduces the PR #86 numbers; with three, the Server Components browser overhead did not grow
(+4.3 → +3.6 KiB raw, +1.7 → +1.5 KiB gzip; the net is confounded with server-only code exclusion), controllers still add 0 browser bytes, and
the full-stack server/Worker overhead stayed at about 10 to 11.5 KiB raw / 3.4 to 4.4 KiB gzip. A hosted run of the existing `extended.yml`
(`islands=both`, same runner, [run 38904588640](https://github.com/Andersseen/Strata/actions/runs/38904588640)) agrees with local to a few bytes. Hydration,
one-request-per-click interaction and confidentiality hold in every arm; 11 negative controls are rejected. The PR #86 candidate budgets stay
**PROPOSED and unenforced** (browser: supported on this fixture; server: insufficient evidence). **R13 stays open; cold start, Worker memory,
cancellation/cleanup, production budgets and real-application performance remain NOT MEASURED/NOT QUALIFIED.** Details:
[report](research/full-stack-performance-scaling.md).

## Full-stack performance and bundle-cost baseline: first controlled measurement (2026-10-16)

At `1297271669ed9c419caf6f9997a3e58bffb06bf2`, `pnpm test:full-stack-performance` builds one small Analog
application in four arms (native, controllers, Server Components, both) from the packed tarballs outside
the workspace and measures Nitro `node-server` and local workerd. On this tuple the incremental cost is
small and deterministic: controllers add 0 browser bytes and +4.2 KiB (Node) / +7.5 KiB (Worker) server
graph; Server Components add +1.7 KiB gzip browser and about +4 to +7 KiB server graph; both together
+11.1 KiB (Node) / +11.5 KiB raw, +4.4 KiB gzip (Worker), with no interaction. No latency or RSS difference is
detectable above run-to-run noise. Confidentiality holds in every arm and six negative controls are rejected.
Candidate budgets are proposals only: **nothing is enforced, R13 stays open, and cold start, Worker memory,
cancellation/cleanup and real-application performance are NOT MEASURED/NOT QUALIFIED.** Main's own CI was
already red at this SHA (npm 10 peer-resolution crash with vitest 5), unrelated to this work. Details:
[report](research/full-stack-performance-baseline.md).

## Cloudflare controller concurrency anomaly: not reproduced, cause unconfirmed (2026-10-15)

A diagnostic increment classified and attempted to reproduce run 38727456938's single anomalous controller
answer. Local Node, local workerd and the existing public deployment each ran a bounded matrix (829, 829
and 478 requests) with **0 anomalies**; the adapter audit found no cross-request state. One new dispatch
([38741663534](https://github.com/Andersseen/Strata/actions/runs/38741663534), deployment `0a77889b`) passed
every check, so that **candidate** is GO on Cloudflare Pages; the two earlier runs stay NO-GO and the root cause
is **UNCONFIRMED**. Details: [report](research/full-stack-cloudflare-concurrency.md).

## Full-stack deployed Cloudflare qualification: two real runs, both NO-GO (2026-10-15)

The workflow was dispatched twice (runs [38722004014](https://github.com/Andersseen/Strata/actions/runs/38722004014)
and [38727456938](https://github.com/Andersseen/Strata/actions/runs/38727456938)). Run 1 deployed but the
runner could not reach the new project's URL (`fetch failed` ×40). Run 2 passed every functional verifier on
the public URL (controller, Server Component SSR, island, confidentiality: GO) but failed the bounded
concurrency smoke (1 anomalous answer in 25 concurrent controller requests), so the **real deployment is
NO-GO**, not GO. Cause of the anomaly is unknown; a third run is pending a decision. Details:
[report](research/full-stack-deployed-cloudflare.md#deployment-record). The paragraph below is the earlier,
pre-dispatch state.

### Earlier state: machinery added, deployment NOT RUN

At `32a174707b356c300ce91dae51eedf92cf45f043`, `pnpm test:full-stack-deployed-cloudflare` takes the SAME
external consumer as below, built from the three **source-packed** tarballs (SOURCE-PACKED CANDIDATE, not a
registry release), builds it with Nitro's `cloudflare-pages` preset (no `nodejs_compat`), and runs the
black-box verifier on local workerd (142 checks, passing; a rehearsal, not a deployment). The manual workflow
`full-stack-deployed-cloudflare.yml` deploys to the isolated `strata-fullstack-qualification` project and
verifies the public URL. **The real deployment has not run: REAL DEPLOYMENT: NOT RUN**, and the deployed
controller, SSR, island and confidentiality verdicts are NOT RUN. A GO would still describe a fixture, not
authentication, tenant caching, shared DI or a real application. See the
[report](research/full-stack-deployed-cloudflare.md).

## Full-stack external consumer: core + analog + server-components (2026-10-15)

At `2f4f37d37c26690b2b7790835a38ecaf2f5ee056`, `pnpm test:full-stack-package-consumer` packs
`@strata-sc/core@0.2.1`, `@strata-sc/analog@0.2.1` and `@strata-sc/server-components@0.2.0`, installs the
three tarballs with `npm` into one Analog app outside the workspace and proves, on Nitro node-server and
local workerd (no `nodejs_compat`), a Strata controller API called by a hydrated island next to a
server-only `@ServerComponent()`: tarball/lock/single-core identity, declarations under TypeScript 6.0.3
and 5.9.2 (`skipLibCheck: false`), controller routing, request-scoped lifecycle, SSR, SSR DOM reuse, one
click = one request = one state update, document navigation with the opt-in guard, graph/canary scans
and the server-only firewall. Controller and Angular SSR DI stay independent and shared DI is NOT
QUALIFIED. A fixture is not production adoption. See the
[report](research/full-stack-external-consumer.md).

## Server Component request-bound authorization isolation (2026-10-14)

At `4ffee83d874c86d425d5c6ea21191bbb290e5e2c`, the fixture adds a narrow,
fixture-owned authorization scenario at `/server-component-authorized/:tenant`.
An independent per-render provider resolves a principal only from exactly one
synthetic opaque `HttpOnly` cookie. Route, query and arbitrary identity-header
values remain untrusted resource or override inputs. The protected service
checks the verified principal against the requested resource before calling its
server-only repository; a request-local read trace proves denied requests never
read the target record.

`pnpm test:server-component-authorization` passes on Nitro node-server and
local Wrangler/workerd with 200/no-store own-tenant reads, 401/no-store missing
or invalid credentials, 403/no-store cross-tenant denials, 404/no-store unknown
resources, duplicate-cookie rejection, 24-request overlap in both orders,
expected-failure recovery, graph scans and browser document navigation with
HttpOnly cookies. This is synthetic fixture evidence, not production
authentication, a Strata authorization API, tenant-aware caching or a 1.0
qualification. See the [authorization report](research/server-component-authorization-isolation.md).

## Server Component SSR response and expected service recovery (2026-10-14)

At `7738b475fd82e1e6f4db8dcb642e4092c42f9356`, the public Angular/Analog API investigation found
no general bridge from an unexpected buffered Server Component render error to an HTTP status or
fallback response. Angular's public `RESPONSE_INIT` is not provided by Analog; Analog's public
`RESPONSE` token is a mutable consumer-owned response passed through the Nitro renderer. The
existing constructor, injected-service and template failure controls therefore remain HTTP 200
with Angular's empty or half-rendered output.

The fixture now demonstrates a narrower supported pattern at
`/server-component-ssr-recovery`: a typed application service catches only an expected repository
failure, sets Analog `RESPONSE` to 503/no-store and renders generic HTML; missing or malformed
request context is 400/no-store. Unexpected errors are rethrown. The new
`pnpm test:server-component-ssr-response` gate passes on Nitro node-server and local Wrangler/
workerd, including concurrent isolation and document navigation/Back/re-entry. This is a narrow
consumer-owned GO, not a Strata package API or a general render-failure fix. See the
[response and recovery report](research/server-component-ssr-response.md).

The full failure criterion, streaming, true SPA Server Component navigation and Strata 1.0 remain
unqualified.

## Server Component document navigation APIs (2026-10-21)

The optional `@strata-sc/server-components/navigation` entry now exports `StrataDocumentLink`,
`StrataDocumentNavigator` and the hardened `strataDocumentNavigationGuard`, all on one same-origin
resolver built on public Angular APIs (starting `main` `21baee81f644b46b2142ca3dfd789a691417f16c`).
Links stay native anchors; navigation is always a real document request; the guard cancels Router
activation in `canActivate`. SPA subtree hydration, streaming and an SSR-error status redesign remain
out of scope and unsupported. See [the report](research/server-component-document-navigation-v04.md).

## Server Component document-navigation fallback (2026-10-14)

At `f62722b3e0ba23c80e61669bca7f4f056081979c`, the fixture qualified a consumer-owned experimental
fallback for Angular Router transitions into designated Server Component routes. This increment
promotes that policy to the optional `@strata-sc/server-components/navigation` entry as
`strataDocumentNavigationGuard`. A public Analog `defineRouteMeta`/Angular `canActivate` guard
allows SSR and initial bootstrap, then uses public Router state and same-origin browser
`Location.assign` to cancel later SPA activation and request a fresh document. The fixture now
consumes the package API; its separately identified unprotected route retains the historical empty
surrogate control without a URL-controllable bypass. Node Nitro qualification continues to cover
RouterLink, `navigateByUrl`, Back/Forward, query/fragment preservation, SSR HTML, DOM-reusing island
hydration, exactly-once interaction and graph confidentiality.

This is **CONDITIONAL GO**. Explicit document navigation is SUPPORTED; the opt-in package fallback
is EXPERIMENTAL and a full reload; SPA hydration of a newly fetched Server Component subtree,
streaming, automatic route discovery, generic router integration and Strata 1.0 remain
UNSUPPORTED/unqualified. See [the fallback report](research/server-component-document-navigation-fallback.md).

## Request-scoped Server Component context and service isolation (2026-10-14)

At baseline `e06fae5`, Angular 22.1.7 publicly exposes the SSR-only
`REQUEST_CONTEXT` token and Analog 2.7.2 publicly forwards per-render
`platformProviders` to `renderApplication`. The fixture provides an immutable
synthetic value through that seam and consumes it from a parent Server Component,
a nested server-owned child and a server-only service/repository. The fixture
now allow-lists alpha/beta, rejects unknown or mismatched identities into an
empty safe state for rejected identities, consumes distinct private values, and proves the parent
and child share the component-provided service instance within one render.
`pnpm test:server-component-request-context` covers overlapping and sequential
requests, failure/recovery, Node and local Cloudflare workerd, graph controls,
and browser-output absence of both private values.

This is a narrow experimental GO for buffered document SSR and synthetic fixture
data isolation. It does not qualify
controller/SSR shared DI, Angular Router navigation, streaming, authentication,
authorization, tenant/cache isolation or Strata 1.0.

## Reconciliation 2026-09-24

Inspected at `c671ba4` (`main`, merge of PR #19) plus the SPEC-003 branch. The sections after this
one are the 2026-09-17 audit at `f258fc3`. They are kept as recorded, and this section supersedes
their current-state claims where the two differ. Work now runs on two tracks with independent gates:

| Track                                             | Scope                                                                    | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H3 consumer qualification                         | `@strata-sc/h3` (H3 v2) packed consumers, strict declarations; M1        | SPEC-001 and SPEC-002 executed. **Upstream-blocked**: H3's `HTTPError.isError` lib assumption and its crossws import graph fail strict TS 6.0.3 consumers; no published closure qualifies. `pnpm test:consumer` stays failing on AC2 by design. Unchanged by later work.                                                                                                                                                                                                                                              |
| Analog integration / Server Component feasibility | `@strata-sc/analog` (Nitro 2 / H3 v1) inside a real Analog 2.7.2 app; M2 | Node integration baseline passes in dev and production; the ordinary packed and full-stack consumers also pass, but neither exercises Angular DI in an external consumer. SPEC-003 controller DI is NO-GO on local workerd because Angular JIT is refused. Guard/interceptor composition with the DI-backed controller remains unqualified ([cross-runtime report](research/analog-di-cross-runtime-lifecycle.md)). `@strata-sc/analog` exposes no H3 v2 (or v1) declarations, so the H3 type blocker does not apply. |

Analog track increments since the 2026-09-17 audit:

| PR / spec      | Increment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #7             | Analog integration baseline fixture and `pnpm test:analog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| #8             | `@strata-sc/analog`: `registerControllers(nitroApp.router, …)` from a Nitro plugin; depends only on `@strata-sc/core`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| #17            | Provisional `StrataAnalogRequest` (method, path, URL, headers, params, query, context snapshot, lazy body readers); Nitro/H3 event not exposed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| #18            | Controllers are **request-scoped**: no instance at registration, one per request through experimental `controllerFactory` (default `new Controller()`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| #19            | Experimental `onCleanup` on the factory context: LIFO, awaited, exactly once, on success and every failure path, before the route handler settles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| SPEC-003       | Angular DI feasibility: **CONDITIONAL GO** through consumer-owned Angular injectors on the existing seam; no Strata API change ([report](research/analog-di-feasibility.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| SC PoC         | Server-component graph PoC: **CONDITIONAL GO**. Server component + transitive server-only deps absent from browser output; child hydrates onto SSR nodes and is interactive; fixture-only, no package change ([report](research/server-component-graph-poc.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| SC nav         | Server-component navigation: **CONDITIONAL GO**. Explicit document navigation GO; the optional `@strata-sc/server-components/navigation` entry provides an experimental Angular `canActivate` fallback for designated RouterLink/`navigateByUrl` transitions; unprotected SPA navigation remains NO-GO with the empty surrogate and is retained as a separately identified control ([fallback report](research/server-component-document-navigation-fallback.md), [baseline report](research/server-component-navigation-poc.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| SC CF          | Server-component PoC on Cloudflare Pages (local Wrangler/workerd): **CONDITIONAL GO**. SC direct load, document navigation, controllers GO; SPEC-003 Angular DI NO-GO (JIT refused) ([report](research/server-component-cloudflare-poc.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| SC pkg         | Server-component mechanism extracted into the public `@strata-sc/server-components` package (`0.1.0` on npm, `next` channel, experimental, document-navigation-only); the fixture consumes it. Client references are explicit `[strataClient]` boundaries. PoC verdicts unchanged ([README](../../packages/server-components/README.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SC compose     | Server Component composition (public experimental package): ordinary server-only child and grandchild components, nested Server Components, and transitive client-boundary discovery through local `imports`; interactive (event, two-way, host-listener) bindings in server-owned templates fail the build. Dogfooded by Relay (`pnpm test:relay:server-components`) ([README](../../packages/server-components/README.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| SC protocol    | Client boundary protocol v1 (public experimental package, protocol not stable): `[strataClient]` props are validated at runtime on the server (flat plain object; `string`, finite `number`, `boolean`, `null`; `__proto__`/`prototype`/`constructor` rejected; 64 props; 64 KiB UTF-8) and written beside `data-strata-protocol="1"`. The browser preflights every boundary of a Server Component host (protocol, JSON, values, limits, selector, public input names) before creating any island, and rolls back a failed commit. Fixture `/server-component-boundaries`; `pnpm test:server-components` (Node, fail-closed matrix) and `pnpm test:server-components:cloudflare` (positive path) ([README](../../packages/server-components/README.md#client-boundary-protocol))                                                                                                                                                                                                                                                                                                                                                                 |
| SC defer       | Server Components + Angular `@defer` (public experimental package): `@defer` inside a `[strataClient]` component is Angular's (incremental hydration on interaction and viewport, lazy chunk fetched only on the trigger, event replay, SSR DOM reused); `@defer` in any server-owned template fails the build with a shape-specific diagnostic. Analog 2.7.2 apps need `environments.ssr.define.ngServerMode = "true"` for SSR to honour hydrate triggers. Fixture `/server-component-defer`, Relay rollout island; `pnpm test:server-component-defer` (Node), `pnpm test:server-components:cloudflare` (workerd) ([report](research/server-component-defer-poc.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| SC firewall    | Server-only modules (public experimental package): `import "@strata-sc/server-components/server-only";` is a build-time assertion that the module must never enter the browser graph; barrels re-exporting a marked module inherit it; ordinary imports do not propagate. Illegal direct, dynamic, `@defer`-lazy, barrel, chained-barrel, `?raw` and `?url` browser imports fail real production builds with a Strata diagnostic. Fixture canary, www and Relay dogfood; `pnpm test:server-component-server-only` ([README](../../packages/server-components/README.md#server-only-modules))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| SC protocol v2 | Structured boundary props: readonly authored view models of primitives, dense arrays and plain objects; v1 remains selected for flat primitive props. The shared server/browser validator snapshots values and enforces depth 8, 512 values, 128 array items, 64 nested object keys, 64 root props and 65 536 UTF-8 bytes. Relay Node production dogfood, packed-consumer Node/workerd, security, and the requested local CI matrix pass. Protocol remains experimental; hosted checks are pending after PR push ([research](research/server-component-boundary-v2.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SC security    | Server Component data confidentiality (public experimental package, **no runtime change**): a server-only repository uses a synthetic DATA canary; only a safe verdict and a PUBLIC control cross. The DATA canary is absent from raw SSR HTML, headers, protocol v1 payload, hydrated DOM, public network, browser output, source maps, production errors and build diagnostics on Node and local workerd; present in the server/Worker graphs. Fixture `/server-component-security*`; `pnpm test:server-component-security` ([report](research/server-component-data-security.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| SC failure     | Server Component failure and recovery (public experimental package, buffered SSR + document navigation, **runtime change: one diagnostic only**): six separate cases (server render, serialization, preflight, commit rollback, error after hydration, navigation to a failing document). One Server Component host is one hydration transaction: a failing host is inert with its SSR DOM while sibling hosts hydrate; Angular's per-callback `afterNextRender` handling delivers the one error to `ErrorHandler`, no rethrow, no retry. Server render errors answer HTTP 200 (empty outlet, or a half-rendered component for a template error): the exact current Angular/Analog behaviour, not a success; no supported Strata seam to change it. Streaming unsupported. Fixture `/server-component-failures`, `/server-component-failure/:mode`; `pnpm test:server-component-failures` (Node + workerd) ([report](research/server-component-failure-recovery.md))                                                                                                                                                                             |
| SC release     | **`@strata-sc/server-components@0.1.0` is published: PUBLIC / EXPERIMENTAL**, on npm under the **`next`** channel with npm provenance (Release run 37791376843; git tag `@strata-sc/server-components@0.1.0` and a GitHub Release exist). npm also set `latest` → `0.1.0` itself, as the package's first real release (a `0.0.0-stage` placeholder preceded it); `next` is the supported channel and no dist-tag was edited. The exact-version registry consumer **passes** against `0.1.0` (fresh `npm install` outside the workspace, real non-symlink install, no workspace resolution, production build, graph isolation, SSR, protocol v1, hydration, interaction, server-only firewall; `npm audit signatures` clean) and is rerunnable through the read-only "Verify published Server Components" workflow. The original post-publish step never ran (a `release.yml` trigger bug, not a publication failure; PR #56 changed it to a registry pre-check, implemented but not yet exercised by a real next publish). Experimental, document-navigation-only, streaming unsupported ([report](research/server-component-first-release.md)). |

Current lifecycle facts:

- `@strata-sc/h3` still creates one controller instance per controller at registration and shares it
  across requests. That instance is never a safe place for request state.
- `@strata-sc/analog` creates a controller per request and provides no injector. With the consumer glue
  measured in SPEC-003, controllers resolve application- and request-scoped Angular services with
  `inject()` at construction. Overlapping requests are isolated (barrier-proven), and request
  injectors are destroyed on success, throw and rejection. The application injector is separate
  from Analog's SSR and server-function injectors (no supported seam reaches those), and the Nitro
  bundle then needs `@angular/compiler` declared in `nitro.moduleSideEffects`.
- Server components (experimental, document requests only): the Vite plugin and runtime live in the
  experimental, public `@strata-sc/server-components` package (`0.1.0`, `next` channel), consumed by the fixture. The plugin
  sends `@ServerComponent()` modules to generated empty-template surrogates in the `client`
  environment. Only children marked `[strataClient]` are client references; they are hydrated as
  roots from their `ngh` annotations. The plugin finds them transitively: it walks the Server
  Component's template and, through each component's own `imports`, the templates of the unmarked
  local components it renders (ordinary children, grandchildren and nested Server Components,
  all server-owned), stopping at each `[strataClient]` boundary. The outer surrogate owns every
  client reference found. An event, two-way or host-listener binding in a server-owned template,
  a composition cycle, or an ambiguous selector fails the build. Package components are opaque
  (never crawled). This relies on undocumented Angular 22.1.7
  hydration behaviour and on Analog's environment names. Direct load
  and document navigation work; an Angular Router navigation to the route renders the empty
  surrogate without error. Leaving through the router destroys the islands. Checked by
  `pnpm test:server-components` and `pnpm test:server-component-navigation` (in CI).
- Client boundary protocol v1 (preview, not stable), evidence from the Analog fixture's
  `BoundaryProtocolServerComponent` (`/server-component-boundaries`) and unit tests in
  `packages/server-components/src/runtime/*.test.ts`:
  - Runtime value validation: unsupported values (undefined, NaN, ±Infinity, BigInt, functions and
    signals, symbols, arrays, nested objects, Date, Map, Set, RegExp, class instances), reserved
    keys, accessors and symbol keys fail with a Strata error naming the boundary, prop, received
    type and allowed values, before `JSON.stringify` (unit).
  - Limits: 64 props pass and 65 fail; 65 536 UTF-8 bytes pass and 65 537 fail, measured with
    `TextEncoder` and a multibyte case that UTF-16 length would pass (unit).
  - Escaping: `" ' < > &`, `</script><script>…`, U+2028/U+2029, emoji and non-Latin text stay inside
    the Angular-escaped attribute; the island receives the exact strings and
    `globalThis.__STRATA_XSS__` is never set (Node and workerd).
  - Boundary identity is the SSR host element: two islands with the same selector and props are two
    `ComponentRef`s on two hosts with independent state (Node and workerd).
  - Version skew fails closed: a `data-strata-protocol="999"` boundary (also invalid JSON, an
    unknown input, an aliased input under its property name) hydrates nothing in its Server
    Component host, leaves the SSR DOM and interaction inert, logs one Strata error and does not
    reload (Node, Playwright response interception).
  - A commit failure after three islands destroys all three, restores their SSR hosts in place and
    leaves `ApplicationRef.viewCount` at its zero-island baseline (Node).
  - An invalid value at SSR logs the Strata error and never reaches the HTML (no `data-strata-props`
    is written), so the browser refuses that host. Angular reports the binding error to its
    `ErrorHandler` and completes the render: the HTTP status stays 200, owned by Angular/Analog.
- Structured client boundary protocol v2 is implemented in the 0.3.0 candidate. Flat primitive
  markup stays v1; v2 carries recursively validated snapshots with finite depth/count/key/array and
  UTF-8 byte caps. Unit tests cover boundary and above-boundary cases, no-getter/custom-serializer
  behavior, cycles, dangerous keys, sparse arrays, proxies, repeated references and v1/v2 shape
  mismatches. Relay proves a nested public incident model hydrates in Chromium and preserves the
  SSR DOM. Packed-consumer Node/workerd verification passes. Hosted CI is pending; release
  qualification and protocol stability are not claimed.
- Server Components and Angular `@defer` (fixture `/server-component-defer`, Relay's rollout
  island; [report](research/server-component-defer-poc.md)):
  - Two layers: `StrataIslandHost` hydrates each `[strataClient]` root on load (unchanged, not
    lazy); Angular hydrates each `@defer` block inside that root's own template on its trigger.
  - `hydrate on interaction`: the lazy chunk is requested only by the click, the widget is
    constructed once, one click produces one effect (event replay), and the SSR host, button and
    text nodes are kept (Node, workerd, Relay). `hydrate on viewport`: the lazy chunk is requested
    only when scrolled into view (Node, workerd).
  - Bundle: each deferred dependency is a chunk reached only by dynamic `import()` from the island's
    chunk, never in the static closure of the entry or the island; server parent and server-owned
    child stay absent from the browser.
  - Protocol v1 still gates the island: a tampered version refuses the host, and the deferred chunk
    is never requested even on interaction (Angular then logs a `TypeError` from its replay
    contract, recorded).
  - `@defer` in a server-owned template (root, ordinary child, nested Server Component; any
    trigger, `hydrate never` included, with or without a `[strataClient]` inside) fails the build.
    Measured before the rule: the placeholder is never replaceable, hydrate triggers throw or never
    complete, an island inside is hydrated on load regardless of its trigger, and under
    `hydrate never` it is rendered twice.
  - Analog 2.7.2 defines `ngServerMode` as `false` for the SSR graph of a production build (and
    rewrites only `core.mjs`), so SSR renders hydrate-trigger placeholders until the app sets
    `environments: { ssr: { define: { ngServerMode: "true" } } }` (fixture and Relay do).
- Server-only modules (fixture `src/app/server-component/`, www, Relay;
  [README](../../packages/server-components/README.md#server-only-modules)):
  - Assertion: `import "@strata-sc/server-components/server-only";`, an empty package entry (no
    imports, no code). The plugin pre-scans `sourceDir` with the TypeScript AST at `config()`; the
    specifier inside a comment, string or template literal does not mark a module (unit).
  - Re-export taint: `export * from`, `export { X } from` and `export * as X from` propagate the
    restriction upward to a fixpoint (chains and cycles, unit); ordinary imports and
    `export type { … } from` do not. `shared-format.ts`, imported by the marked repository and by
    the `AddToCart` island, is bundled for both graphs.
  - Direct browser import rejected: a temporary `[strataClient]` island importing the marked
    `ProductRepository` fails `vite build` with `[strata] Server-only module entered the browser
graph: src/app/server-component/product-repository.ts` / `Imported from:` the island /
    `Reason:` / fix.
  - Dynamic import rejected: `await import("…/product-repository")` in the island fails the build
    with the island as importer; no lazy browser chunk is emitted. The same holds for a dynamic
    import inside a component loaded by the island's own `@defer` (importer: the lazy component).
  - Re-export/barrel rejected: a barrel re-exporting the repository, and a barrel B → barrel A →
    repository chain, fail the build naming the barrel the browser reached and the full chain.
  - Raw-source import rejected: `server-secret.ts?raw` and `?url` fail the build (query stripped,
    underlying module checked). A query import of a `@ServerComponent()` module now fails the same
    way instead of resolving to its surrogate.
  - No browser output exists after any of these failures; a legal control (Server Component →
    marked repository, island → shared module) builds.
  - Node graph proof: the canary `STRATA_SERVER_ONLY_CANARY_7F3D9A41C2E5` (in the marked
    `server-secret.ts`) is in `dist/ssr` and the Nitro server, absent from `dist/client`,
    `dist/analog/public` and every browser source map; the marked modules are in SSR source maps
    only; the assertion entry is bundled nowhere in the browser; the page renders through the marked
    repository on Nitro `node-server`. The plugin-off control leaks the canary and both modules.
  - workerd graph proof: `pnpm test:server-components:cloudflare` finds the canary in the Worker
    graph reachable from `_worker.js` and not in the public assets; www's marked repository and
    proof module are in its Worker graph and absent from its Pages assets.
  - Dogfood: Relay marks `server-operations-intelligence.ts` and `incident-digest.source.ts`; www
    marks `server-component-facts.repository.ts` and `server-component-proof.ts`. Their gates check
    the assertion in source (AST) and the modules' absence from browser source maps.
  - Superseded for aliases (0.6 candidate, see
    [the report](research/server-component-graph-security-v06.md)): aliased re-exports (Vite
    `resolve.alias`, tsconfig `paths`, index files) are now followed by the pre-scan. Still not
    covered: package re-exports in the pre-scan (packages are enforced through their assertion
    import, not crawled), marked modules outside `sourceDir` (rejected only when their assertion
    import is resolved), data disclosure
    through HTML, errors or caches (R11: covered for synthetic canaries by the SC security entry
    below). Security as a whole is not complete.
- Server Component dev server (`vite`; fixture `/server-component-dev`,
  [report](research/server-component-dev-hmr.md), `pnpm test:server-component-dev`, real Analog dev
  server and Chromium, Vite `hotUpdate`):
  - Initial dev graph: derived at `config()` before Analog reads its tsconfig, as in a build; the
    page SSRs, its island hydrates once and a click has one effect; the server-only repository
    runs on the server and its canary is in no browser response or HMR frame (positive control: a
    public module's canary is).
  - Hot regeneration: after every `.ts`/`.html` edit under `sourceDir` the graph is analyzed whole
    in memory and then committed (generated surrogates synchronized: unchanged ones not rewritten,
    stale ones deleted); an analysis error keeps the committed graph and files. 128+ refreshes in the
    gate: median 6 ms on the fixture.
  - Server-owned reload: an edit to the Server Component, an ordinary server child, a `templateUrl`
    grandchild each replaces the JS realm (sentinel gone) with exactly one document request and one
    Strata reload; SSR HTML has the new text and not the old; the island hydrates once; one click is
    one effect.
  - Boundary lifecycle: add, swap (B → C) and remove a `[strataClient]` boundary regenerate the
    surrogate (imports exactly the current client reference), reload once and leave only the current
    islands; repeated server/boundary cycles leave one island and one ComponentRef per realm.
  - Client coexistence: a client-island edit leaves the graph unchanged and Strata sends no reload.
    Analog's default (`liveReload: false`) then has Vite reload the page itself; with `liveReload:
true` Angular's component HMR updates the island (same realm, no document request, state kept).
    Server-owned edits under `liveReload: true` are not qualified: Analog leaves SSR stale for any
    edited component there (reproduced with the plugin off).
  - Live server-only: adding the assertion to a public module, or making a barrel re-export a marked
    module, while Vite runs terminates the old realm and fails the new one closed (HTTP 500 with the
    Strata diagnostic; dynamic `import()`, `?raw` and `?url` rejected; no canary in any response or
    HMR frame after the edit); removing it recovers without a restart. Bytes already delivered to
    the old realm cannot be revoked; the reload ends that realm.
  - Invalid edits: `@defer`, an event binding, an unresolved `[strataClient]` each give the
    analyzer's own diagnostic in the server log and Vite's overlay, the client graph refuses every
    app module (including ones Vite had cached) and the fix recovers with a reload, no restart.
    A later CI failure was traced to the harness taking its log mark before restoring files while
    child-process output arrived asynchronously. The assertion now starts after observable browser
    recovery and a bounded quiet-log boundary; scenario K re-invalidates after recovery to prove a
    new failure still closes the graph ([evidence](research/server-component-dev-recovery-ci.md)).
  - Create/delete: a new `@ServerComponent()` module gets a surrogate while Vite runs and renders
    once wired into the page; deleting it removes the stale surrogate.
  - Dogfood smoke: Relay (`/release`: SSR, rollout island hydrates, interaction, one server-owned
    text edit reloads the document, restored) and www (`/`: demo island hydrates, one click).
  - Not covered: Analog `liveReload: true` for server-owned edits, plain helper modules shared
    with client code (not tracked as server-owned), an app invalid at startup (Vite fails to start),
    streaming, Router navigation, a deployed environment.
- Server Component packed-package consumer (tarball qualified before publication, outside the workspace;
  [report](research/server-component-package-consumer.md), `pnpm test:server-component-package-consumer`):
  - Packed tarball: `pnpm pack` of the built private package, 33 files, 72,222 bytes, with a
    package-local MIT `LICENSE` (added; `pnpm pack` does not inherit the root one). Every export
    target exists; no source, test or config shipped; no workspace ranges, no absolute paths; emitted
    imports are `@angular/core`, `@angular/compiler`, `typescript`, `vite` (types), `node:fs`,
    `node:path`, all declared peers; no `tslib` import. At that baseline the package was `0.0.0`, `private`
    (published later as `0.1.0`).
  - External install: `npm install` of the tarball into a real Analog app in an OS temp directory,
    empty npm config; a real directory (no symlink), one copy, no other `@strata-sc` package; `.`,
    `/vite`, `/server-only` resolve under `consumer/node_modules` and nothing resolves into the
    repository; one Angular/TypeScript universe; no UNMET or Strata-related `npm ls` problem.
  - Declaration portability: TypeScript 6.0.3 and 5.9.2, `strict`, `skipLibCheck: false`, Bundler
    resolution, 0 diagnostics, every Strata declaration from `node_modules/.../dist`.
  - External production build: graph split (three server markers only in the Node server output, the
    client marker in the browser), 708 browser source-map sources with none of the consumer's server
    files, no compiler/plugin tooling in the browser; SSR, protocol v1, DOM-identity hydration, one
    click one effect, document navigation and Back re-entry.
  - External firewall: direct, dynamic and `?raw` imports of a server-only repository fail the
    production build with the installed plugin's diagnostic; sources restored, next build clean.
  - External dev: `vite` from the consumer's `node_modules` hydrates and, after one server-owned edit,
    reloads the document with fresh SSR and a new realm.
  - External workerd: Cloudflare Pages build, server graph in the Worker only, SSR/protocol/hydration
    and one click on the consumer's own Wrangler 4.135.0.
  - Defects found and fixed in the package: `enabled` omitted silently shipped the implementation to
    the browser (now defaults to true); the installed runtime fell back to the JIT compiler in Node SSR
    (the plugin now sets `ssr.noExternal` for it); source maps pointed at unshipped `src/`.
  - Not covered by this gate (the registry install is covered separately by
    `pnpm test:server-component-registry-consumer`): Angular/Vite versions other than the tested
    tuple, a deployed environment. Router navigation stays NO-GO.
- Server Component confidentiality, in three independent layers (fixture `/server-component-security*`,
  [report](research/server-component-data-security.md)):
  - **Module confidentiality** (PR #49, unchanged): the server-only assertion keeps marked modules
    out of the browser graph. It says nothing about the values those modules return.
  - **Data confidentiality**: a value that stays server-owned does not cross merely because a
    Server Component reads or uses it. A synthetic DATA canary used through a server-only repository
    is absent, in raw and encoded forms, from the raw SSR HTML and its comments, inline scripts,
    `ng-state`, `ngh` and `data-strata-*` attributes, every response header, the parsed protocol v1
    payload, the hydrated DOM and text before and after an interaction, cookies and storage, every
    public text/script response, `dist/client`, `dist/analog/public` and every browser source map
    (Node and workerd); it is present in `dist/ssr`, `dist/analog/server` and the Worker graph, and
    changing it in the server output changes the render (it is consumed, not merely present). A
    PUBLIC control passed through `[strataClient]` is present in the SSR HTML, the payload, the
    island's input and the hydrated DOM. A repository instance or a nested object cast into
    `[strataClient]` fails with `StrataBoundaryError` before serialization, the diagnostic naming
    only prop and type. Everything passed through `[strataClient]` is browser-public by definition.
  - **Error-response confidentiality**: a plain `Error`, an `Error` with a secret `cause` and an
    `AggregateError` thrown by the server-only repository leave the public response (status,
    headers, body, browser console and rendered document) without the secret, a stack or an
    absolute path, on Node and workerd. The response is HTTP 200 with an empty outlet
    (owned by Angular/Analog; pinned by the failure gate). The original
    error is only in the server's log, which is the operator surface, not a public one. PR #49's
    illegal-import build diagnostic prints module, importer and reason and never a source line or
    the canary.
  - **Request isolation**: Angular's public `REQUEST_CONTEXT` seam is now qualified narrowly for
    buffered Server Component SSR. The fixture allow-lists synthetic alpha/beta identities,
    consumes distinct private repository values, proves parent/child service-instance agreement,
    and passes 24 overlapping requests in both orders plus sequential and failure/recovery checks
    on Node and workerd ([isolation report](research/server-component-request-isolation.md)). This
    remains fixture-only evidence, not authentication, authorization, tenant/cache isolation or a
    Strata-owned request API. The runtime holds no global payload registry, process-wide boundary
    store or secret cache; module-level state shared between Angular SSR and Nitro (Relay's
    `processSingleton`) is a domain-state workaround, not request or tenant isolation.
  - Not covered: authorization, tenant/cache isolation, origin/CSRF, dev-server confidentiality
    beyond the live firewall below, a real deployed environment, log redaction, third-party error
    reporters.
- Server Component failure and recovery (fixture `/server-component-failures` and
  `/server-component-failure/:mode`, [report](research/server-component-failure-recovery.md)); buffered SSR and
  document navigation only, Node and local workerd:
  - Server render error (constructor, injected provider, template): the error reaches the server
    `ErrorHandler` once; the response is HTTP 200 with an empty router outlet (construction) or a
    half-rendered component whose boundary host has no `data-strata-*` attribute (template). This is
    the exact current Angular/Analog buffered behaviour, not an ideal or a Strata success response. No
    public seam (`renderApplication` and `BEFORE_APP_SERIALIZED` route errors to `ErrorHandler`; only a
    global rethrowing handler would change the status) exists, so Strata ships no recovery.
  - Serialization error: HTTP 200, one `StrataBoundaryError` on the server, no `data-strata-props` and
    no value in the HTML; the boundary host keeps `data-strata-client` and `data-strata-protocol`. The
    browser refuses it at preflight and hydrates nothing.
  - Preflight and commit failures are per host: B inert with its SSR nodes, A and C hydrated and
    working, exactly one `ErrorHandler` call and one `console.error`, no `pageerror`. Commit failure
    destroys every island that commit created (constructed = destroyed, views = baseline − B's), restores
    the same DOM nodes in place and reports the component's own `Error`. No retry or reload. Stale
    assets (protocol 999 on a host) behave the same; automatic recovery is not implemented.
  - After hydration, a throwing handler is Angular's: reported per click, no Strata intervention.
  - Document navigation into a failing route, Back (a new `back_forward` document, not bfcache) and
    re-entry are fresh lifecycles, one server report each, no stale client state.
  - Runtime: no `ErrorHandler` code was needed (Angular already catches per `afterNextRender` callback
    and does not rethrow). The preflight "invalid JSON" error no longer repeats the JS engine's message,
    which some engines build from the payload.
  - Streaming (Analog `experimental.streaming`) is unsupported and not qualified.
- Cloudflare Workers (local workerd only, nothing deployed): the same fixture built with
  `BUILD_PRESET=cloudflare-pages` passes the server-component, navigation and controller
  assertions under `wrangler pages dev`. The SPEC-003 Angular DI route fails there, because
  workerd refuses Angular's JIT code generation. Checked by
  `pnpm test:server-components:cloudflare` (in CI).
- Published package on Cloudflare Pages (`@strata-sc/server-components@0.1.0` from registry.npmjs.org, fresh
  external app, `cloudflare-pages` preset, compatibility date 2026-09-21, no flags): the **local build
  qualification** passes (Worker graph holds the three server markers, the browser graph and its source maps
  none) and the verifier passes against local workerd. The **real deployed Server Components qualification is
  GO (narrow scope)**: Actions run 38243892864 (`main` at `2c3f495c`, 2026-10-12, deployment
  `https://9b341445.strata-sc-qualification.pages.dev`) passed the whole verifier from a GitHub runner with 0
  failed checks: Node readiness (5 consecutive 200s on attempt 6, 10.9 s; attempt 1 was Cloudflare's 404), fresh
  Chromium readiness (3 consecutive on attempt 3, 0 misses), SSR and protocol v1, hydration with SSR DOM reuse,
  `Count: 0` → `Count: 1`, document navigation `/product` → `/about` → back, reload, confidentiality (HTML,
  headers, scripts, assets, source maps, Worker bundle not served, props payload) and the 5/10/25 request smoke
  (all 200; p50 35.1/137.4/210.3 ms). It is **not** a tenant-isolation result, not Angular Router navigation, not
  streaming. History: four earlier deployments (runs 38055222217, 38055684868, 38133853890, 38137809896) failed
  on readiness or Chromium receiving Cloudflare's "Deployment Not Found" 404; the cause of that edge
  disagreement was never proven, and PR #61's fresh-Chromium readiness gate is what the passing run adds. One
  passing run is one data point. Runner `pnpm test:server-components:deployed-cloudflare`, workflow
  `server-component-deployed-cloudflare.yml` ([report](research/server-component-deployed-cloudflare.md)).
  The complete Analog deployment criterion (controllers, services, bindings) is still **not qualified**.
- Not yet verified on the Analog track: a deployed Cloudflare Pages project with controllers, services and bindings, abort/timeout cleanup,
  streamed-body lifetimes. (Packed `@strata-sc/analog` consumers and non-GET methods are now covered;
  see the gaps section.)

The first gap bullet of the 2026-09-17 audit below ("No Angular/Analog/Nitro dependency, DI
integration … request API") is superseded by the table above. Its other bullets still stand.

## Audit of 2026-09-17

Inspected on 2026-09-17 at `f258fc3` (`main`, merge of SPEC-001 / PR #4). Initial working tree was clean.
Scope: all tracked source, tests, manifests, build/test/compiler configuration, CI, Changesets,
root documentation and relevant history; dependency resolution inspected in `pnpm-lock.yaml`.
Documentation, packed-consumer fixtures and qualification tooling now exist. No production package
files changed between `9d2635e` and this checkout.

## History

| Commit                         | Actual increment                                                 |
| ------------------------------ | ---------------------------------------------------------------- |
| `fb5038c`                      | OSS workspace/tooling foundation                                 |
| `80341ea`, merged by `61d0959` | Core controller/GET metadata; TypeScript decorator pre-transform |
| `b899c59`, merged by `9d2635e` | Real H3 v2 adapter and integration tests                         |
| `1929957`, merged by `a7fe88c` | Architecture/SDD documentation and SPEC-001                      |
| `f865fca`, merged by `f258fc3` | SPEC-001 tooling, executed evidence and consumer CI invocation   |

The next slice must not recreate H3 execution or packed-consumer tooling: both already exist.

## Implemented contracts

| Area                 | Evidence and limitations                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Core exports         | [Public barrel](../../packages/core/src/index.ts): `Controller`, `Get`, `Post`, `Put`, `Patch`, `Delete`, `getControllerDefinition`, definition types, `HttpMethod` and `STRATA_VERSION`                                                                                                                                                                           |
| Metadata             | Standard decorator `context.metadata`, private symbol keys, guarded `Symbol.metadata` initialization; frozen route records, definition and route array. Own-property access only: no implicit controller/route inheritance. No H3 or Angular dependency.                                                                                                           |
| Paths                | Missing/empty paths become `/`; leading slash added, repeated slashes collapsed, trailing slash removed. `HttpMethod` was only `"GET"` at this audit; see the gaps section for the current set.                                                                                                                                                                    |
| Adapter exports      | [Public barrel](../../packages/h3/src/index.ts): `registerControllers`, `ControllerClass`, `StrataH3ConfigurationError`                                                                                                                                                                                                                                            |
| Execution            | Reads core's public definition, joins paths, calls `app.on`, returns the original H3 instance. Native H3 routes coexist. Sync/async results pass to H3.                                                                                                                                                                                                            |
| Lifecycle            | One no-argument constructor invocation per controller entry per registration call; instance reused by its routes and requests. Methods receive **no request argument**. No DI or request scope.                                                                                                                                                                    |
| Configuration errors | Missing controller metadata and non-callable handlers throw during registration. This is not an atomic registration transaction.                                                                                                                                                                                                                                   |
| Runtime dependency   | Manifest `h3: ^2.0.1-rc.1`; lockfile resolves **2.0.1-rc.32**. H3 and core are externalized in adapter build.                                                                                                                                                                                                                                                      |
| Distribution         | ESM-only, `dist` exports, declarations/maps. Changesets versions: core/analog/h3 `0.1.0`. Only core and analog are published, by the manual `publish-packages.yml` under `next`, first publish pending ([ADR-004](../adr/004-experimental-npm-distribution.md)); h3 is excluded. `pnpm test:package-consumer` qualifies the packed tarballs with TypeScript 5.9.2. |

The dynamic-route test proves matching `/users/123`; its handler returns a fixed object. It does
**not** prove parameter extraction. No request, body, query or header API is implemented.

## Toolchain and checks

Repository pins pnpm 10.30.1, TypeScript 6.0.3, Vite 8.3.0, Vitest 5.0.1; lockfile resolves
Rolldown 1.2.8. Manifests declare Node `>=22`; CI selects Node 22 and runs lint, typecheck, tests
and build, then `pnpm test:consumer`. That configuration does not certify all Node versions.
The [merge CI run](https://github.com/Andersseen/Strata/actions/runs/35225050803/job/105214360278)
failed at lint (23 unresolved-type errors in adapter source/tests); later steps, including consumer
qualification, were skipped. Public core exports target `dist`, which a fresh checkout has not built
before lint. This is a separate workspace bootstrap issue, not remote reproduction of AC2. Local
`pnpm lint` passes with existing build artifacts. SPEC-002 must make the qualification reachable
from a clean checkout without disabling rules or aliasing package source.

Both packages contain a private `vite-plugin-standard-decorators.ts`. It invokes TypeScript
`transpileModule` with ES2023/ESNext before Vite, excludes dependencies and declaration files,
and only matches IDs ending in `.ts`. It is used by their Vite/Vitest configurations and is not
exported or shipped as a consumer tool. `transpileModule` does not replace type checking.

Earlier pre-SPEC-001 local check: `pnpm exec vitest run` on Node **22.23.0** passed **34 tests in 6 files**
(22 core tests, 12 adapter tests). Existing installed dependencies and built core output were used;
this was not a clean build, tarball installation or deployment test. No production source was
changed to obtain this result.

## SPEC-001: executed, runtime proven, strict type qualification blocked

The [recorded run](research/consumer-compilation.md) used baseline `a7fe88c`, Node 22.23.0,
pnpm 10.30.1, TypeScript 6.0.3, Vite 8.3.0 and H3 2.0.1-rc.32. Its implementation was merged in
[PR #4](https://github.com/Andersseen/Strata/pull/4). Review confirms:

- `tests/consumer/fixture` and `tools/consumer` build/pack both packages, install them outside the
  workspace and use consumer-local tools and public imports. `workspace:*` becomes `0.0.0`; the
  fixture's local-tarball override yields one core copy. This does not prove registry publication.
- Consumer-authored standard decorators compile through `tsc`; emitted JS runs in plain Node.
  Vite SSR bundling of that JS also runs. Both exercise real in-process H3 requests: sync/async
  controller routes, instance binding and a native route. Public metadata and preservation of an
  existing `Symbol.metadata` pass. No listening server or deployment was tested.
- Strict consumer typecheck exits 2: H3's `HTTPError.isError` uses `static override` without the
  ambient `Error.isError` in the fixed lib set (TS4113); H3's root declarations import optional
  `crossws` types even for HTTP-only consumers (TS2307). No diagnostic in this run originates in
  Strata declarations. Strata nevertheless owns qualification of its exposed dependency contract.
- JS was emitted because `noEmitOnError` defaults to false. Runtime success does not make the
  typecheck clean. The consumer does not inherit the workspace's `skipLibCheck: true`.
- Direct stock Vite builds but retains standard decorator syntax; Node rejects it. The reference
  `tsc → JS → Vite → Node` path works. This proves a consumer compilation requirement on the
  measured tuple, not a requirement to publish or reuse Strata's private plugin.
- The report records AC1/AC3–AC8 Pass and AC2 Blocked. Those are stage-level observations, not
  acceptance of the complete spec. Remote execution and exact transitive pinning need correction.

Review found the runner reports **workspace** Rolldown 1.2.8 but does not pin/measure the external
consumer's Rolldown. The retained installation and its npm lock resolve **1.2.9**. Runtime results
remain useful; an exact 1.2.8 consumer claim is unproven. Version assertions and failure ownership
must come from the measured graph/diagnostics, not the runner's hard-coded explanations.

Read-only rechecks in this audit reproduced both diagnostics with consumer-local TS 6.0.3
(`--noEmit --skipLibCheck false`). Adding only `esnext.error` removed TS4113 and left TS2307.
Node 22.23.0 reports `typeof Error.isError === "undefined"`: that lib supplies types, not a runtime
polyfill. Registry/source research and alternatives are in
[H3 consumer type compatibility](research/h3-consumer-type-compatibility.md).

**M1: Blocked, partially proven.** SPEC-001 remains Blocked. SPEC-002 has now been implemented and
executed (below) with a measured no-go; a clean type contract and reproducible remote qualification
are still required. No M2 work is authorized.

## SPEC-002: executed, no eligible candidate found (upstream-blocked)

Implemented and executed against `497a23b` (`main`, TypeScript-first tooling cleanup; no `packages/`
drift from `f258fc3`). Full measured evidence, regenerated by every `pnpm test:consumer:types` run:
[docs/research/consumer-type-closure.md](research/consumer-type-closure.md). Detailed AC-level
evidence is recorded in [SPEC-002's Implementation result](specs/002-h3-consumer-type-closure.md#implementation-result).

- **A** reproduces both historical diagnostics (TS4113 on `HTTPError.isError`, TS2307 on `crossws`)
  exactly, on the H3-only reproduction and the packed Strata consumer alike.
- **B** (`esnext.error`) removes TS4113 only; TS2307 remains. Confirms the lib correction alone is
  insufficient, as predicted.
- **C** (`crossws@0.4.12` declared explicitly) does not close the graph: crossws's own root
  declarations unconditionally import `bun` and `cloudflare:workers`/`@cloudflare/workers-types` from
  internal chunk files, producing new TS2307/TS2552 diagnostics. Declaring the peer makes the measured
  diagnostic count worse, not better.
- **D-node-only** (Bun/Workers type packages installed but not activated in `compilerOptions.types`)
  still fails: crossws's own module resolution for the bare `"bun"` import pulls in `bun-types`
  regardless of `types` filtering, conflicting with Node's own declarations; `cloudflare:workers`
  remains unresolved since that ambient module needs explicit `types` activation. This isolates the
  actual mechanism (ordinary module resolution, not `types` inclusion) behind the leak.
- **D-full-providers** (`types: ["node","bun","@cloudflare/workers-types"]`) is disqualified by
  SPEC-002's stop rule regardless of outcome, and independently fails with 125 diagnostics — mostly
  `@cloudflare/workers-types` redeclaring DOM/Node globals that conflict with the existing libs. A
  genuine double no-go, not merely a policy rejection of an otherwise-clean configuration.
- Every diagnostic across all cases traces to `h3`, `crossws`, `bun-types`/`@types/bun`, or
  `@cloudflare/workers-types` declaration files. Zero diagnostics originated in `@strata-sc/core` or
  `@strata-sc/h3` in any case — reconfirming SPEC-001's finding that Strata's own declarations are clean.
- Negative ambient controls confirm Bun/Workers globals are correctly unresolved under Node-only
  `types` and correctly resolved once activated, independent of any H3 diagnostic.
- The CI clean-checkout lint failure recorded above is fixed by build ordering alone: removing
  `packages/*/dist` and running `pnpm lint` reproduces the exact 23 unresolved-type errors from the
  merge CI run; running `pnpm build` first resolves it. `.github/workflows/ci.yml` now builds before
  lint/typecheck and runs `pnpm test:consumer:types` before the existing `pnpm test:consumer` gate.

**Verdict: upstream-blocked.** No candidate satisfies SPEC-002's promotion rules. `pnpm test:consumer`
(SPEC-001's required gate) is unmodified and remains failing on AC2, as required; no promotion was
applied to its fixture. SPEC-001/M1 remain Blocked. Astra owns acceptance of this disposition and any
further M1 direction (upstream issue, alternate closure hypothesis, or continued block).

## Gaps and review findings

- No Angular/Analog/Nitro dependency, DI integration, request API, validation,
  guards/interceptors, logging contract, component compiler, navigation protocol or deployment fixture.
- Packed-consumer runtime tests exist; strict installed-package types are blocked. No browser/e2e
  tests, browser bundle assertions or Cloudflare execution.
- Resolved: metadata is class-local (own-property reads/writes). An undecorated subclass has no
  definition; a decorated subclass gets only its own routes; siblings, parents and overrides stay
  isolated. Every HTTP route decorator rejects static, private and symbol-named methods at class definition. Covered by
  core, Analog and packed-consumer (TypeScript 5.9.2) tests. Explicit controller inheritance is not
  supported.
- Resolved (Analog): `registerControllers()` preflights the whole batch before any `router.add()`, so a
  configuration error registers nothing and reserves nothing. A second Strata route with the same
  method + final path on one router fails, within a call or across calls; non-overlapping repeated
  calls and separate routers are fine. Ownership lives in an adapter-local `WeakMap` per router.
- Open: a `router.add()` failure mid-commit propagates and cannot be rolled back (earlier routes stay);
  duplicates against native Nitro routes are not detected; `@strata-sc/h3` keeps the old per-controller
  registration; constructor failures are not specified.
- Resolved (Core + Analog): `HttpMethod` is `"GET" | "POST" | "PUT" | "PATCH" | "DELETE"`, with public
  `Get`, `Post`, `Put`, `Patch` and `Delete` decorators built on one private core primitive (same path
  normalization, class-local metadata, declaration order, frozen records and member restrictions;
  errors name the decorator used). `@strata-sc/analog` maps every method exhaustively to Nitro's
  router and runs all of them through the same planning, duplicate check (method + final path) and
  request invocation path. Verified on H3 v1 unit tests, the Analog fixture (dev and production),
  Wrangler/workerd (`pnpm test:server-components:cloudflare`) and the packed TypeScript 5.9.2
  consumer. The private `@strata-sc/h3` routes all five methods on H3 v2 (internal tests only).
  `HEAD`, `OPTIONS` and other methods have no decorator.
- Resolved (Analog, workerd): `StrataAnalogRequest` body readers failed under Nitro's Cloudflare presets,
  which attach the payload to a non-iterable mock Node request (`req.body`). They now read an attached
  body first, like H3 v1's `readRawBody`; POST/PATCH JSON bodies are asserted under Wrangler.
- Handler exceptions and `Response` passthrough are tested (later releases); the stream lifetime has dedicated
  tests since 0.7.0, and client-disconnect cancellation remains NO-GO on the pinned adapters.

These remain inputs to M1/M3, not permission for Astra to implement fixes. SPEC-002 addresses the
consumer type-contract blocker; it does not declare the remaining primitive contracts stable.
