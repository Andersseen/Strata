# Strata 1.0 exit criteria

**RC4 publication recovery (2026-12-10, [record](research/rc4-publication-recovery.md)).** No item is ticked;
the matrix is unchanged (PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0) and still evaluates the published
`1.0.0-rc.0`. RC4 is versioned, unpublished and not yet authorized; the GA candidate moves only after RC4's
post-phase GO, and every criterion is then reassessed. Verdict: **NO-GO**.

**RC3 final performance qualification (2026-12-09, [report](research/rc3-final-performance-qualification.md)).** No item is ticked; the matrix is
unchanged (PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0; 7/7 verified). The report consolidates the open
`GA-Decision` scopes into one record (the SSR one is `render-failure-default`); none is accepted. Verdict:
**NO-GO**.

**RC1 final product stabilization (2026-12-08, [report](research/rc1-final-product-stabilization.md)).**
No item is ticked and the matrix is unchanged (PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0). The report carries
[proposals](research/rc1-final-product-stabilization.md#ga-contract-proposals) for the open GA contract
decisions; none is an accepted decision, and no GA requirement is removed. Verdict: **NO-GO**.

**Pre-1.0 audit remediation (2026-12-04, [report](research/pre-1.0-audit-remediation.md)).**
No item is ticked. A stable `1.x` additionally needs identical build inputs and equivalent tarball contents
([SPEC-006](specs/006-stable-artifact-equivalence.md)); current `main` has neither, so RC1 is required. Operational
proofs now use [structured records](specs/005-general-availability-readiness.md#operational-evidence).

**ForgeCMS adoption recorded 2026-12-03 ([report](research/real-application-production-readiness.md#forgecms-adoption-2026-12-03)).**
ForgeCMS #130 adopted the exact `1.0.0-rc.0` tuple (`067154e60521cf7fd82d87773e1b60183a2b2628`, hosted consumer CI
46967782518). The matrix is PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0: #29, #31 and #32 move from NOT RUN to
PARTIAL. No item is ticked, including #30, which needs its own acceptance change. The application is not deployed
or in use. Verdict: **NO-GO**.

**Machine-enforced 2026-11-30 ([SPEC-005](specs/005-general-availability-readiness.md), [report](research/ga-readiness-gate.md)).**
The 32 criteria below now have stable ids and required proofs in `tools/ga/lib/ga-catalog.ts`, and their state
is recorded in `tools/ga/ga-evidence.json`. `pnpm release:ga:check` re-reads every proof from GitHub, git and npm.
Release cannot publish a stable `1.x` without its GO for that exact commit, in addition to
`STRATA_RELEASE_STABLE_1_0=authorized`. This document stays the human-readable contract. Its wording and ticks
are checked against the catalog and ledger on every run, so a box ticked here without a verified PASS (or the
reverse) is itself a NO-GO. No item is ticked by this change, and the matrix is unchanged (PASS 7, PARTIAL 22,
BLOCKED 0, NOT RUN 3). Verdict: **NO-GO**.

**Real application and production readiness 2026-11-30 ([report](research/real-application-production-readiness.md#ga-traceability-reassessed)).** Six
release-audit criteria are ticked on published-RC evidence (#4, #5, #7, #8, #22, #23); the matrix is now PASS 7,
PARTIAL 22, BLOCKED 0, NOT RUN 3 (#30 moves to PARTIAL: ForgeCMS is chosen and its consumer passes on the RC, but
had not adopted it then; superseded by #130 above). No real-application, deployment or resource criterion closes: the ForgeCMS consumer ran out
of tree and undeployed, and the persistent Node recipe is a local rehearsal with no authorized target.

**RC0 published 2026-11-27 ([report](research/rc0-published-qualification.md#ga-traceability)).** No item is ticked;
the matrix is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). The report traces every criterion to its RC
evidence and lists what still needs a real application or a persistent deployment. Publishing a release candidate
closes no GA criterion.

**RC0 final qualification 2026-11-26 ([report](research/rc0-production-requalification.md#final-rc0-qualification-2026-11-26)).** No item is ticked, and the matrix is unchanged. The
pre-publication RC rows pass on the candidate `e030175`. That authorizes at most an evaluation release, and it is
not GA evidence.

**RC0 production requalification 2026-11-25 ([report](research/rc0-production-requalification.md)).** No item is
ticked; the matrix is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). The published baseline (core 0.2.2,
analog 0.13.0, server-components 0.17.0) is frozen and qualified on the PR branch, locally and on hosted and
deployed runs. That is RC evidence, not GA evidence: real-application adoption, persistent Node and Cloudflare
cold start and memory remain open.

**Pre-RC0 consolidation 2026-11-24 ([report](research/pre-rc0-consolidation.md)).** No item is ticked; the matrix
is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). The RC0 entry was withdrawn before any RC was published,
and every pre-phase RC evidence row was reset, because the framework tuple, the candidate's code and the release
tooling changed. Evidence on the proposed tuple is local (Node, workerd, packed consumers) until hosted CI,
Extended and the Cloudflare qualification take it again. Real-application adoption remains outside the RC
tooling.

**RC0 blocker closure 2026-11-06.** No item is ticked; the matrix is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN
4). The four real-application requirements stay open and the RC tooling cannot mark them: they have no proof kind.
Cloudflare isolate cold start and memory stay unmeasured, with the decision on them pending. Stable requirement ids
live in [SPEC-004](specs/004-first-release-candidate.md#requirements) and the
[support contract](../COMPATIBILITY.md#rc0-support-contract).

**RC0 qualification 2026-11-06 ([report](research/rc0-production-qualification.md)).** No item is ticked; the matrix is
unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). This checklist stays authoritative for GA; the
[RC process](specs/004-first-release-candidate.md) is a step before it and ticks nothing. Stronger: #15 (a broken
`/ssr` integration now fails closed), the Node entry (first hosted production-process run, not a deployment), one
identified frozen candidate on published 0.16.0. Issue #117 stays open.

**Installed package graph (branch `fix/server-only-installed-package-graph`, [report](research/installed-package-graph-hardening.md)).**
No item is ticked; the matrix is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). #7, #8, #9 and #23 stay PARTIAL with
stronger evidence. Query access, `new URL()` and worker graphs shipped marked modules in successful builds and are now
refused; package re-exports are refused at the entry with the full chain. Protected: explicitly marked modules and supported
installed-package re-exports. Not protected: unmarked package dependencies (ownership only). Not analyzed: package exports a
consumer never imports. Evidence is packed consumer, local Node, local workerd and Chromium; see the report for hosted CI. No
real deployed run of this change.

**SSR failure contract (branch `feat/ssr-failure-contract`, [report](research/ssr-failure-contract.md)).**
No item is ticked; the matrix is unchanged (PASS 1, PARTIAL 27, BLOCKED 0, NOT RUN 4). #15 stays
PARTIAL with stronger evidence: the unexpected-render contract is now an opt-in Strata API
(`@strata-sc/server-components/ssr`) qualified through the installed package on Node and local workerd (Chromium
hydration and navigation unchanged in the same opted-in app), instead of fixture code each consumer copies. Still open for #15: no real application uses it,
it is opt-in rather than default, streaming stays unsupported, and the published deployed qualification
of the new entry waits for a release.

**Pre-1.0 hardening 2026-11-05 ([report](research/pre1-runtime-hardening.md)).** No item is ticked. Matrix: PASS 1, PARTIAL 27, BLOCKED 0,
NOT RUN 4. The render-failure item (#15) moves from BLOCKED to PARTIAL: a supported public seam exists
and an application-owned contract is qualified packed, on local workerd and deployed, but Strata does
not provide it as API and no real application uses it. First DEPLOYED GO for the published A/B
upgrade/rollback (#21) and the authorization fixture (F6 resolved); the versioning policy for #26 is
written in [COMPATIBILITY](../COMPATIBILITY.md) and awaits review. Issue #117 stays open.

**M5 qualification 2026-11-05 ([report](research/m5-production-qualification.md)).** No item is ticked or unticked. The report holds a
traceability matrix of all 32 criteria: 1 PASS (already ticked), 26 PARTIAL, 1 BLOCKED (unexpected render
failures answer HTTP 200), 4 NOT RUN (real application). Stronger now: a reproducible frozen published
candidate; resource evidence with a controller/provider scaling dimension, cleanup under a failure burst and
the 413 keep-alive regression; upgrade/rollback on the newer published pair with a deployment-aware phase.

**Reconciliation 2026-11-05 ([stabilization report](research/m3-m4-contract-stabilization.md)).** No item below is
ticked or unticked by this work: every one still lacks a qualified release candidate, hosted and deployed evidence or a
real application. Items that became **stronger**: Angular/Analog integration (full composition matrix through the packed
consumer on Node, workerd NO-GO characterized as failing safely), stable public API (machine-checked inventory of the
installed surface), failure behavior (hydration commit rollback through the installed tarball; SSR classifier negative
controls), positive-control leak detectors (consumer DI markers on Node and Pages builds), compatibility matrix
(current tuple and evidence levels in COMPATIBILITY). One production defect was found and fixed (keep-alive connection
desynchronisation after an oversized validated body, `@strata-sc/analog` patch). Issue #117 stays open: hosted Release
runs show success and a blocked non-successful source CI (run 41421263824), but cancelled, pending and stale-main
transitions have not been observed. Two Release failures were dist-tag read-after-write lag, now handled with a bounded
re-read (unit evidence only).

The source-mutated authorization and confidentiality consumer qualification passed locally for packed and published-registry artifacts; hosted PR checks remain pending. This is test evidence only. It does not qualify production tenant isolation or close M4/M5/1.0 criteria.

The full-stack authorization fixture has packed and published-registry Node/workerd/Chromium evidence, and PR #166 CI, documentation and registry verification workflows passed. Source-mutated ownership/data-substitution controls and separate Extended workflow runs remain open. It does not close the M4/M5 tenant-isolation gate or support a 1.0 claim. See [the report](research/full-stack-authorization-isolation.md).

Analog's opt-in Standard Schema v1 input methods are additive experimental
APIs. The bounded JSON and safe client-input response contract has local Node,
workerd and packed-consumer fixture evidence; this does not certify M3 or
Strata 1.0. See
[the validation evidence](research/analog-input-validation.md).

The 0.10.0 candidate adds bounded, opt-in URL-encoded form validation. Its unit
suite, real Node production, Analog dev, local workerd fixture and packed consumer
pass; hosted CI and deployed qualification remain open. Its 1 MiB byte limit
and 10,000-field cap, strict malformed-encoding response and body-reader
ownership do not provide CSRF protection. See
[the form evidence](research/analog-validated-forms-v010.md).

The 0.11.0 Analog candidate adds configuration-preflight protection for Strata-owned equivalent
route templates on Nitro/H3 v1. It does not detect undeclared native route collisions, roll back
arbitrary `router.add()` failures, or cover Nitro syntax outside the supported shape grammar. This
candidate alone does not close M3; see [the registration integrity evidence](research/analog-registration-integrity-v011.md).

Separately, empty Changesets must not suppress publishing; the release state classifier and post-release registry
verification address this (unit-qualified only, see [the report](research/release-pipeline-reliability.md)).

The same candidate replaces Release's push-to-main trigger with an exact-CI
`workflow_run` gate for issue #117. This is not a release-safety closure until
the merged workflow has been observed handling the hosted success, failure,
cancelled, pending and stale-main transitions; see the verification evidence
and remaining live checks in the [form report](research/analog-validated-forms-v010.md).

Analog's opt-in request guards are also experimental. They delegate identity
verification and authorization to the application and do not qualify
production authentication, tenant isolation, CSRF handling or real application
adoption. Request-scoped interceptors are now implemented experimentally,
with their own ordering and `next()` contract; they do not provide
authentication, cancellation qualification or production tracing. See the
[guard report](research/analog-request-guards.md) and
[interceptor report](research/analog-http-interceptors.md).

The 0.5.0 candidate adds safe typed application HTTP errors and native JSON / 204
helpers with local Node, workerd and external packed-consumer evidence. It does
not qualify a production authentication policy, a deployed runtime, cancellation
through the current Nitro adapters, streamed-response cleanup or real-application
adoption. These checks do not complete M3 or Strata 1.0; see the
[HTTP contract report](research/analog-http-contract-v05.md).

The 0.8.0 candidate adds an opt-in Server Components build identity and bounded recovery for deployment skew
(local Node and workerd evidence only; no deployed run, no hosted-CI record when written). The "version-skew
behavior" item below stays open: protocol stability and a deployed qualification are not shown. M4 and M5 are not
marked complete.

The 0.10.0 Server Components candidate adds `provideStrataHydrationObserver()` for an immutable, privacy-safe
terminal observation of Strata's per-host commit attempt. Evidence levels and remaining qualification gaps are
recorded in the [candidate report](research/server-component-hydration-observability-v010.md). This does not
complete M4 or Strata 1.0 and does not monitor Angular after the host transaction.

The 0.8.0 candidate adds an opt-in `onRequestSettled` request observation (safe route/outcome/cleanup/duration
facts, exactly once after cleanup, streams at a supported terminal outcome, isolated from the response).
Implemented, unit tested, locally integrated (Node, dev, local workerd) and packed-consumer qualified; not
hosted-CI qualified when written, not deployed, not adopted. It does not observe client disconnect and does not
complete M3 or Strata 1.0 ([report](research/analog-request-observability-v08.md)). Publishing is still not gated
on CI (issue #117).

The 0.12.0 candidate adds opt-in `requestCorrelation` (a random per-invocation id shared by guards, interceptors,
factory, handler and the `onRequestSettled` observation). Implemented, unit tested, locally integrated (Node, dev,
local workerd) and packed-consumer qualified; hosted CI is recorded on the pull request; not deployed, not
adopted. It is not tracing or telemetry, does not observe client disconnect and does not complete M3 or Strata 1.0
([report](research/analog-request-correlation-v012.md)).

The 0.9.0 candidate adds opt-in `validateHeaders(schema)` (Standard Schema v1, safe `source: "headers"` 400, cleanup-first,
observed as `input-rejected`). Implemented, unit tested, locally integrated and packed-consumer type-qualified; not
hosted-CI qualified, deployed or adopted. It does not complete M3 or Strata 1.0, and #117 still blocks a safe publish
([report](research/analog-header-validation-v09.md)).

The 0.7.0 candidate adds `streamResponse()`, an opt-in streaming lifetime for the request cleanup scope, and
executes a real compiled Analog `serverFn` next to Strata in the fixture. Locally integrated on Node (production
and dev) and local workerd, and packed-consumer qualified on Node and workerd; not hosted-CI qualified at the time
of writing, not deployed, not adopted. Still **NO-GO**: client-disconnect cancellation through the pinned Nitro
adapters (no abort signal reaches the body, so a streamed body must be finite), incremental delivery on the
Cloudflare Pages preset (the body is buffered), a client-visible failure signal after a body fails mid-stream on
either runtime, and `serverFn` on workerd (Angular JIT). It does not complete M3 or Strata 1.0
([report](research/analog-stream-lifecycle-v07.md)).

The 0.6.0 candidate adds an opt-in HTTP routing and API boundary (JSON 404, 405 with `Allow`, derived
`HEAD`, opt-in `OPTIONS`) with local Node, workerd and packed-consumer evidence. It is not an authentication,
CORS or CSRF policy, did not exercise a real Analog server function (the 0.7.0 report now does), and does not qualify a deployed runtime;
it does not complete M3 or Strata 1.0 ([report](research/analog-http-routing-v06.md)).

**Current status: none of these production gates is certified.** This checklist is authoritative
for release readiness. Fill each item with evidence for one release candidate and its qualified
compatibility matrix; do not check it based on intent or a demonstration.

## Framework

- [ ] Stable documented public API with supported member/inheritance/registration semantics.
      _Evidence so far (not certified):_ the installed surface of all three packages is machine-checked
      (declarations = runtime exports = reviewed `tools/package-consumer/public-api.json`), and override /
      factory-dispatch semantics are pinned (2026-11-05). Every API is still experimental; no stability
      promise exists.
- [ ] Controllers, request inputs, validation, safe errors, providers/lifetimes and authorization
      are usable in real applications; the chosen guard/interceptor execution model is tested.
- [ ] Angular/Analog integration and consumer compilation pass development and production checks
      through the documented supported extension points.
      The 2026-10-20 [DI HTTP composition report](research/analog-di-http-composition.md)
      qualifies the internal fixture on Node; the minimal external packed Node profile was only
      partially qualified ([report](research/analog-packed-di-consumer.md)). _2026-11-05:_ the packed
      consumer now runs the full validation/failure/cleanup/confidentiality matrix through installed
      packages on Node and characterizes the workerd JIT path as a safe NO-GO
      ([report](research/m3-m4-contract-stabilization.md)). Shared SSR/controller DI, real application
      adoption, hosted/deployed evidence and the workerd JIT limitation remain open, so this release
      gate stays unticked.
- [x] Strata uses no legacy decorators, parameter decorators, `emitDecoratorMetadata` or
      `reflect-metadata`; compiler coexistence with Angular is demonstrated.
      _2026-11-30:_ audit of the published `1.0.0-rc.0` tarballs; standard and Angular decorator projects
      type-check side by side on TS 6.0 and 5.9 ([report](research/real-application-production-readiness.md#ga-traceability-reassessed)).
- [x] Core remains independent of H3/Angular/Nitro; packages each have an owned responsibility.
      _2026-11-30:_ published core has no dependency and no external import; analog depends on core and
      `@standard-schema/spec` only; server-components imports Angular only ([report](research/real-application-production-readiness.md#ga-traceability-reassessed)).
- [ ] Native H3 routes and escape hatches coexist; internal RPC remains compatible with Analog
      server functions.

## Server Components

The 0.11.0 candidate adds bounded browser hydration preflight (128 owned client boundaries and
1 MiB aggregate serialized payload UTF-8 per host). This is an incremental defensive bound and does
not close the M4 gate. Runtime and packed-consumer evidence is tracked in the
[candidate report](research/server-component-hydration-budgets-v011.md); no M4/1.0 certification is
claimed from this change.

The 0.12.0 candidate adds runtime client reference identity validation (expected versus actual
selector, conflicting selector ownership). It narrows an M4 integrity gap and does not close M4;
see the [candidate report](research/server-component-reference-integrity-v012.md).

The installed-island slice adds locally packed-consumer-qualified installed-package reference, upgrade and
confidentiality evidence and a measured cost series ([installed-island report](research/server-component-installed-island-qualification.md)). It does not provide hosted CI,
deployed, third-party-library or production-adoption evidence, and does not complete M4 or Strata 1.0.

The 0.13.0 test-only follow-up qualifies an unknown client-reference selector refusal in real
Chromium on Nitro Node and local workerd and reruns the packed 0.13.0 consumer. It does not qualify
malformed descriptors in-browser, installed-package selector conflicts, warm optimizer cache
transitions, performance or deployment. It adds no production API or version bump and does not
complete M4, M5 or Strata 1.0; see the
[browser integrity report](research/server-component-browser-integrity-v014.md).

- [x] Actual server/client graph split, including compiled implementation/template code.
      _2026-11-30:_ frozen, registry and deployed RC graph checks with positive controls; a real consumer's
      leak scan on the RC ([report](research/real-application-production-readiness.md#ga-traceability-reassessed)).
- [x] Server implementation excluded from every browser chunk, asset and public source map.
      _2026-11-30:_ as above, plus every asset as served by the proxy and the consumer's hidden maps.
- [ ] Server-only dependencies excluded transitively; direct, re-exported and dynamic illegal
      imports fail closed with useful diagnostics.
      _Evidence so far (not certified):_ the private package's
      `import "@strata-sc/server-components/server-only"` assertion fails real production builds
      for direct, dynamic `import()`, `@defer`-lazy, barrel, chained-barrel, `?raw` and `?url`
      browser imports, each with a diagnostic naming the module, the importer, the reason (with the
      re-export chain) and the fix; a legal Server Component → marked repository build and a shared
      module imported by both a marked module and an island build. A synthetic canary and the marked
      modules are present in the Node SSR/Nitro and Worker server graphs and absent from browser JS,
      assets and source maps, with plugin-off positive controls (fixture, www and Relay; see
      [STATE](STATE.md), "Server-only modules"). Not ticked: no release candidate; the dev server is
      qualified for Analog's default configuration ([report](research/server-component-dev-hmr.md): live
      firewall, regeneration, fail-closed recovery) but that is not a release certification;
      aliased re-exports (Vite aliases, tsconfig paths, index files) are followed by the pre-scan
      and a package module that asserts server-only fails the client build, with the importer and
      import chain the bundler knows (0.6 candidate,
      [report](research/server-component-graph-security-v06.md)); a package entry that asserts or
      re-exports an asserting module is refused at the entry through Vite's client resolution, and
      query, `new URL()` and worker access is refused too
      ([report](research/installed-package-graph-hardening.md)); a package that leaks without asserting
      is not detected; in dev, pre-bundled package
      modules that assert are refused by the optimizer firewall (0.9 candidate,
      [report](research/server-component-optimized-dependency-firewall-v09.md)) but the importer above an optimizer entry is unavailable, a warm cache
      survives an in-place edit, and a failed first optimizer run ends `vite` dev; local Node and
      workerd only.
- [ ] Normal interactive Angular descendants are shipped and hydrated without shipping the server
      parent; DOM reuse and exactly-once events are asserted.
- [ ] Initial SSR, direct URL loading and server-side service access work with request isolation.
      _Evidence so far (not certified):_ Angular's public `REQUEST_CONTEXT` provider seam is
      qualified narrowly for buffered Server Component SSR on Nitro node-server and local
      workerd with 24 overlapping alpha/beta requests in both orders
      ([request-context report](research/server-component-request-context.md)); this does not
      qualify tenant isolation, authorization, Router navigation or streaming.
      The follow-up service-isolation fixture uses distinct synthetic alpha/beta
      private values, explicit allow-listed identity resolution, shared parent/child
      service-instance evidence, failure/recovery checks and the same Node/workerd
      overlap gate ([isolation report](research/server-component-request-isolation.md)).
- [ ] One navigation strategy is explicitly selected, documented and production-safe. Explicit
      document navigation is supported through `StrataDocumentLink`, `StrataDocumentNavigator` and
      `strataDocumentNavigationGuard` ([report](research/server-component-document-navigation-v04.md)),
      still a full reload, not seamless SPA navigation; unguarded Router activation is still the
      empty surrogate. Unsupported client subtree hydration is not
      advertised and Strata 1.0 remains unqualified.
- [ ] Ordinary/incremental hydration and `@defer` coexist under documented composition rules,
      including nested/interacting boundaries and clear errors for unsupported shapes.
      _Evidence so far (not certified):_ `@defer` inside a `[strataClient]` component is
      Angular-owned and qualified for `hydrate on interaction` (lazy chunk on the trigger, event
      replay, DOM reuse) and `hydrate on viewport`, under a server-owned child, on local Node and
      workerd, with bundle evidence and Relay dogfood; every `@defer` in a server-owned template
      fails the build with a shape-specific diagnostic (see [STATE](STATE.md), "Server Components
      and Angular `@defer`"). Still open: other hydrate triggers, defer inside an island nested in
      another island's subtree, Angular Router navigation into such a route, Analog's
      `ngServerMode` SSR define (app-level workaround), and a deployed environment.
- [ ] Serialization value set, limits, escaping, boundary identity and version-skew behavior are
      stable and tested. Services, arbitrary closures and secrets cannot cross implicitly.
      _Evidence so far (not certified):_ preview protocols v1 and v2 cover flat primitives and
      bounded structured JSON respectively (see [STATE](STATE.md), "Client boundary protocol v2"
      and its research report). Still open: the protocol is experimental, production support is
      unqualified, and this increment does not close the remaining M4/M5 gates.
- [ ] Render, serialization, navigation and hydration failures have tested safe behavior; any
      streaming mode defines failure after headers, or streaming is explicitly unsupported.
      _Evidence so far (not certified; box left unticked):_ for the preview, buffered-SSR and
      document-navigation contract only, `pnpm test:server-component-failures` (Node and local workerd,
      [report](research/server-component-failure-recovery.md)) pins render, serialization, preflight, commit
      rollback, sibling-host isolation and navigation/Back/re-entry failures with one `ErrorHandler`
      report each and no retry; streaming is explicitly **unsupported** (not qualified). Still open: a
      Server Component render error answers HTTP 200 (empty outlet or half-rendered component) unless
      the application opts into `@strata-sc/server-components/ssr`, which answers a generic HTTP 500
      before the buffered response is written ([report](research/ssr-failure-contract.md)); it is opt-in
      and unused by any real application. The narrow consumer-owned expected-service
      recovery fixture passes HTTP 503/no-store on Node and local workerd, but is not a general
      fallback API and does not close this criterion ([report](research/server-component-ssr-response.md)).
      The 0.7 candidate adds a build-time production compilation gate and class-labelled SSR integrity
      assertions (an HTTP 200 alone no longer passes a qualification), so a missing compilation, the one
      observed cause of an HTTP 200 shell, is stopped before deployment; it does not change the status of
      any other render error ([report](research/server-component-ssr-integrity-v07.md)).
      Router navigation into a Server
      Component subtree is NO-GO, the complete Analog deployment is unqualified (Server Components alone: narrow Cloudflare Pages GO, see the [deployed report](research/server-component-deployed-cloudflare.md)) (dev/HMR is qualified for Analog's default configuration, see the
      [dev report](research/server-component-dev-hmr.md)), and release-candidate
      evidence is absent.
- [ ] Authorization, direct payload access if present, tenant/cache isolation, error redaction and
      code/data-leak negative tests pass. Passing graph checks alone does not satisfy this item.
      _Evidence so far (not certified):_ synthetic-canary leak qualification of server-owned data
      on HTML, headers, boundary payload, hydrated DOM, network, browser output, source maps,
      secret-bearing production errors and build diagnostics, with a PUBLIC positive control and a
      server-graph positive control, on Node and local workerd
      ([report](research/server-component-data-security.md),
      `pnpm test:server-component-security`). Still open, and why this stays unchecked: authorization,
      tenant and cache isolation, broader request-context lifecycle contracts, origin/CSRF rules, log
      redaction and a real deployed environment. A follow-up fixture now provides narrow synthetic
      authorization evidence (`pnpm test:server-component-authorization`) with an opaque HttpOnly
      test cookie, server-side ownership checks before repository access, 401/403/404 no-store
      responses, Node/workerd overlap and browser navigation ([report](research/server-component-authorization-isolation.md)).
      It does not qualify production authentication, sessions, tenant-aware caching or this 1.0 item.

## Deployment

- [ ] Production fixture with controllers/services and Server Components deployed successfully.
- [ ] Supported Node version and actual built server entry point validated.
- [ ] Cloudflare deployment validated with the complete Analog SSR/component path; Workers execution,
      deployment shape, Nitro preset, compatibility date/flags and bindings are recorded.
      _Evidence so far (not certified; box left unticked):_ the published `@strata-sc/server-components@0.1.0`
      builds for Cloudflare Pages in an external app and passes the full verifier on local workerd
      (preset, compatibility date and flags recorded in
      [the report](research/server-component-deployed-cloudflare.md)). The real deployment to the isolated
      `strata-sc-qualification` project is **QUALIFIED for Server Components only (GO, narrow)**: the fifth
      deployment (Actions run 38243892864, `main` at `2c3f495c`, 2026-10-12) passed the whole verifier from a
      GitHub runner with 0 failed checks (readiness, SSR, protocol v1/v2, hydration, interaction, document
      navigation, confidentiality, 5/10/25 request smoke). The first four runs failed and are kept in the report.
      This item also asks for the complete Analog SSR/controller path and bindings, which the external fixture
      does not cover, so it **stays unticked**.
- [ ] Resource use, cold start, concurrent requests, cancellation and cleanup measured; agreed
      service and bundle budgets pass on each claimed runtime.
  - Partial evidence only (2026-10-16): [bundle-size and warm HTTP/SSR baseline](research/full-stack-performance-baseline.md) on Node and local workerd. Cold start, Worker memory, cancellation/cleanup and deployed latency are NOT MEASURED; budgets are unenforced proposals. **Not closed.**
  - Scaling evidence (2026-10-16): [one versus three distinct islands](research/full-stack-performance-scaling.md) on local and GitHub-hosted runners; the Server Components browser overhead did not grow, the PR #86 candidate budgets are still unenforced proposals and the server budget lacks a controller/provider-count dimension. **Still not closed.**
  - Benchmark repair (2026-11-02): the scheduled hosted baseline failed on a dependency-tree mismatch (`@standard-schema/spec`); the fixture and guard were fixed and both profiles re-run locally ([report](research/full-stack-performance-dependency-regression.md)). Hosted re-verification pending. **Still not closed.**
- [ ] Release/rollback procedure tested, including client assets from an older deployment.
  - Partial evidence (2026-11-02): local upgrade/rollback between the published `server-components` 0.12.0 and
    0.13.0 (with `core` 0.2.2, `analog` 0.12.0) passes on Node and local workerd, with genuine stale A/B assets in
    both directions, bounded recovery and a healthy rolled-back page
    ([report](research/full-stack-registry-upgrade-rollback.md)). Real deployed upgrade/rollback, other
    versions and a real consumer are NOT RUN. **Not closed.**

## Quality and distribution

- [x] Unit, adapter, Angular/Analog integration, SSR, browser hydration and navigation tests pass.
      _2026-11-30:_ for rc.0: candidate CI 45981200362, Extended 45981218495 and 46057150465; `main` CI 46375822506.
- [x] Production bundle assertions and adversarial leak detectors include positive controls.
      _2026-11-30:_ positive controls in every published-RC consumer run, on both Angular lanes.
- [ ] Small explicit compatibility matrix with exact tested tuples, engine/peer ranges and CI links.
- [x] Published candidate installs cleanly outside the workspace; exports, declarations, dependency
      rewriting and documented consumer build instructions work. Evidence for
      `@strata-sc/server-components` **only** (`core`/`analog` are covered by `test:package-consumer`;
      not a 1.0 claim): `@strata-sc/server-components@0.1.0` is on npm (`next` → `0.1.0`) and the
      registry consumer (`pnpm test:server-component-registry-consumer`, rerunnable via the
      "Verify published Server Components" workflow) passes against it: fresh `npm install` of the
      exact version outside the workspace, real non-symlink install, no workspace resolution,
      production build, graph isolation, SSR, protocol v1/v2, hydration, one interaction and the
      server-only firewall ([report](research/server-component-first-release.md#publication-and-registry-evidence)).
      The packed-tarball consumer stays GO, with declarations qualified under TypeScript 6.0.3 and
      5.9.2 and consumer setup documented in the package README
      ([report](research/server-component-package-consumer.md)).
      External Angular package islands are a separate experimental candidate: their partial-compiled
      tarball fixture exists, but its npm install/AOT/runtime gate has not passed, so arbitrary package
      components are not a 1.0 capability
      ([report](research/server-component-package-islands.md)).
      `pnpm test:full-stack-package-consumer` adds one app using all three packed packages together
      (controller API + hydrated island + Server Component, Node and local workerd;
      [report](research/full-stack-external-consumer.md)). It is a fixture: it does not close real-application
      adoption, deployment, shared controller/SSR DI or this gate.
      `pnpm test:full-stack-deployed-cloudflare` and the manual `full-stack-deployed-cloudflare.yml` add the
      machinery to deploy that same app (source-packed candidate) to the isolated
      `strata-fullstack-qualification` project; locally it passes the Cloudflare build and a workerd
      rehearsal. The real deployment was dispatched twice on 2026-10-15 and **both runs are NO-GO** (second run: all
      functional checks passed publicly, the concurrency smoke had one anomaly), so the complete-path deployment gates
      above stay unticked ([report](research/full-stack-deployed-cloudflare.md)). A later manual run on a
      diagnostic branch ([38741663534](https://github.com/Andersseen/Strata/actions/runs/38741663534)) passed
      every check for that source-packed fixture; the anomaly's cause remains unconfirmed and a fixture
      pass does not close the criterion ([report](research/full-stack-cloudflare-concurrency.md)).
      Published-registry check (2026-11-02): `core` 0.2.2, `analog` 0.12.0 and `server-components` 0.13.0
      installed from npm pass the same fixture on Node, local workerd and the isolated Pages project
      ([run 41409890385](https://github.com/Andersseen/Strata/actions/runs/41409890385),
      [report](research/full-stack-registry-qualification.md)). That is one exact tuple on a synthetic fixture;
      the unticked criteria above stay unticked.
- [ ] SemVer, prerelease handling, deprecation and migration policy documented; upgrades exercised.
  - One local upgrade exercised (2026-11-02, see the rollback item above); the policy itself is not written.
- [ ] Public documentation, examples, error diagnostics and native H3 escape-hatch guidance complete.
- [ ] Architectural/security blockers in RISKS have evidence-backed dispositions; no unresolved
      requirement is relabeled unsupported merely to pass the release audit.

## Real-world proof

- [ ] At least one real application uses the production path: controllers/services, strict Server
      Components, interactive descendants and selected navigation strategy.
- [ ] Prefer ForgeCMS after controlled fixtures pass; if replaced, record suitability and equivalent
      coverage. Strata has no dependency on that application's APIs or schema.
- [ ] Record consumer revision, installed candidate, deployment, automated e2e/bundle evidence,
      actual operational use and agreed observation objectives/results. A fixture alone is not enough.
- [ ] Consumer migration and rollback verified; material issues resolved and evidence rerun.

## Release record

At M5 create a dated release evidence record linking each item to tests, CI artifacts, deployment
results and consumer evidence, including candidate digest and exact tuple. Astra records its
architectural review and maintainers record the release decision. Do not create a fictional
completed release record now. Any unchecked required item keeps Strata below 1.0.
