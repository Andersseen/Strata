# Roadmap to 1.0

**RC4 publication recovery (2026-12-10, [record](research/rc4-publication-recovery.md)).** Supersedes the
`1.0.0-rc.3` statements below: Version Packages #235 versioned `1.0.0-rc.4` and is merged; RC4 is the release
candidate, unpublished. Order from here: merge the tooling PR (its merge is the candidate) → configure
`npm-publish` protection and the `main` ruleset → the maintainer's six pipeline acceptances → candidate-bound
Extended and deployed runs → the RC4 evidence PR (its merge publishes through Release) → the five post-phase
rows → the GA candidate transition. Then the persistent Node operational milestone and ForgeCMS's RC4
migration. GA stays NO-GO.

**Final audit closure (2026-12-09, [report](research/final-audit-closure-rc2.md)).**
Neither `1.0.0-rc.1` nor `1.0.0-rc.2` was published; with this branch's changesets the next candidate is
`1.0.0-rc.3`. Before it is published: repository protection, the maintainer's acceptance of the release
pipeline sequence (#208, #215, #218, #220, #230 and this branch) or a new baseline, the F5 decision (A or B),
then Version Packages, Release, and the published and frozen lanes that `pnpm release:lanes` enables. GA stays
NO-GO.

**RC1 final product stabilization (2026-12-08, [report](research/rc1-final-product-stabilization.md)).**
The product work for RC1 is done on the branch and unpublished; with #222 merged, the next version proposal is `1.0.0-rc.2`.
What remains before RC1 is not feature work: repository protection, the maintainer's review and pipeline
requalification decision, hosted Extended and the frozen capture on the merged commit, then publication through
the existing process ([exact steps](research/rc1-final-product-stabilization.md#before-publishing-rc1)). GA stays
NO-GO.

**Pre-1.0 audit remediation (2026-12-04, [report](research/pre-1.0-audit-remediation.md)).**
**RC1 is required** before 1.0: build inputs drifted from RC0 ([SPEC-006](specs/006-stable-artifact-equivalence.md)).
This supersedes "no RC1 is needed" below. First, in order: [repository protection](../REPOSITORY.md#release-governance),
dependency upgrades, RC1 through the split pipeline, then the
[operational evidence](research/pre-1.0-operational-handoff.md). Open decisions include the
[SSR failure default](research/ssr-fail-closed-decision.md) and
[Cloudflare resource guarantees](research/rc0-performance-reassessment.md#decision-the-maintainer-must-make).

**General Availability is machine-enforced (2026-11-30, [SPEC-005](specs/005-general-availability-readiness.md)).**
`pnpm release:ga:check` is the 1.0.0 release decision's evidence check. It prints NO-GO, and Release cannot publish
a stable version without its GO. ForgeCMS adopted `1.0.0-rc.0` in #130
([2026-12-03](research/real-application-production-readiness.md#forgecms-adoption-2026-12-03)): PASS 7, PARTIAL 25,
NOT RUN 0. The remaining work, machine-tracked:

1. Close #30 through its own acceptance change (tick the box and set PASS).
2. ForgeCMS operation (#2, #3, #10–#12, #15–#17, #21, #29, #31, #32): the `production-editorial` environment, a
   deployment of the adopted revision, an observation report of at least 14 days, and a real A → B → A rollback.
3. A persistent Node target (#18, #20, #21): the `persistent-node-production` environment and a run of
   `persistent-node-external.yml`, a real upgrade/rollback (workflow still to be written), at least 7 days of
   observation, and the target decision.
4. Maintainer decisions recorded as merged PRs with a `GA-Decision:` line: the API and protocol stability
   promises, `NO-UNMARKED`, the `@defer` rules, the render-failure default, the workerd JIT and `serverFn`
   limitations, the Cloudflare path and cold start/memory, `NO-DISCONNECT`, the Angular range, the post-1.0
   SemVer policy, documentation completeness, the RISKS dispositions, observation objectives and consumer
   rollback.
5. The pipeline requalification decision before any RC1 (see the
   [report](research/ga-readiness-gate.md#future-rc-pipeline-qualification)).
6. Then `changeset pre exit`, the authorization variable, and a GO on the Version Packages commit.

**Real application and production readiness (2026-11-30, [report](research/real-application-production-readiness.md#remaining-work-before-stable-10)).**
RC0 is qualified and unchanged; no RC1 is needed. What remained before stable 1.0 on that day (item 1's adoption
is since done; see above):

1. ForgeCMS adoption, authorized in ForgeCMS: apply the handoff, deploy, observe real use.
2. A maintainer-named persistent Node target: `pnpm test:persistent-node -- --external=…` and an observation
   interval, ideally behind real Caddy or nginx.
3. Maintainer decisions: Cloudflare cold start and memory, the Angular range, `NO-UNMARKED`, `NO-PROXY`, the RISKS
   dispositions, the post-1.0 SemVer policy and the API stability promise.
4. Enable private vulnerability reporting.
5. The separately authorized stable release.

Issue #117 has hosted evidence for every transition. Analog 3 is deferred as its own project.

**RC0 published (2026-11-27, [report](research/rc0-published-qualification.md)).** `1.0.0-rc.0` is on npm
(`next`, `rc`); `latest` stays on 0.x. SPEC-004 steps 5 and 6 are done, after a corrected candidate (`97d4029`).
The next steps are:

1. Step 7: freeze and qualify the published tuple, and record the five `rc-*` rows. RC0 is finished only when
   `--phase=post` prints GO.
2. The finite GA roadmap in the [report](research/rc0-published-qualification.md#ga-traceability): one external
   adoption against its checklist, one persistent Node deployment, and maintainer decisions on Cloudflare cold
   start and memory and on the Angular range, issue #117, the release audit record and the RISKS review.

No milestone closes, and RC0 is an evaluation release, not GA.

**RC0 final qualification (2026-11-26, [report](research/rc0-production-requalification.md#final-rc0-qualification-2026-11-26)).** SPEC-004 steps 3 and 4 are done on the candidate
`e030175`, the merge of the support-contract PR #200, and every pre row is recorded. The next steps are:

1. The maintainer merges the ledger PR.
2. `pnpm release:rc:check` prints GO on `main`.
3. The RC entry (step 5).

No milestone closes, and RC0 is an evaluation release, not GA.

**RC0 production requalification (2026-11-25, [report](research/rc0-production-requalification.md)).** Analog
0.13.0 is published through the corrected pipeline, and the published tuple (core 0.2.2, analog 0.13.0,
server-components 0.17.0) is frozen as `e04b7bb1180795f3` on the consolidated framework tuple. Every hosted
qualification passed on the PR branch, including S-1 on deployed Cloudflare Pages. SPEC-004 steps 1 and 2 are
done; the candidate is #198's merge commit `4888fe6`. Step 3 (Extended and Cloudflare on `main`) is next, then
the ledger PR and the maintainer's review. No milestone closes.

**Pre-RC0 consolidation (2026-11-24, [report](research/pre-rc0-consolidation.md)).** The unpublished RC0 entry
was withdrawn, the framework tuple moved (Angular 22.2.7, Analog 2.9.7, Nitro 2.13.6, Vite 8.3.8, Wrangler
4.161.0), `S-1` and `S-2` are resolved in `@strata-sc/analog`, and the prerelease rehearsal works from any
Changesets state. RC0 is back to the start of [SPEC-004](specs/004-first-release-candidate.md#publishing-an-rc):
publish the pending 0.x release through the corrected pipeline, requalify the published tuple, then qualify a
new candidate. Milestone labels are reconciled below; none is closed.

| Milestone | Highest evidence, reviewed tuple (Angular 22.2.3)                                          | On the proposed tuple (this branch)                             | Not reached                                                                     |
| --------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| M1        | runtime proven; strict consumer types BLOCKED for `@strata-sc/h3` (SPEC-001/002)           | unchanged, out of scope                                         | unblocked upstream types                                                        |
| M2        | IMPLEMENTED through DEPLOYED QUALIFIED on the synthetic full-stack fixture                 | LOCAL NODE, LOCAL WORKERD, PACKED CONSUMER; hosted pending      | REAL APPLICATION ADOPTED                                                        |
| M3        | PUBLISHED REGISTRY QUALIFIED (analog 0.12.1), HOSTED CI, DEPLOYED on the synthetic fixture | S-1/S-2: UNIT, LOCAL NODE, LOCAL WORKERD, PACKED (declarations) | shared SSR/controller DI, Angular DI on workerd, cancellation, real application |
| M4        | PUBLISHED REGISTRY QUALIFIED (server-components 0.17.0), HOSTED CI, DEPLOYED (synthetic)   | LOCAL NODE, LOCAL WORKERD, PACKED CONSUMER; hosted pending      | Router subtree navigation, streaming SSR, real application                      |
| M5        | RC process IMPLEMENTED and rehearsed; production process on hosted Linux; deployed A/B     | rehearsal fixed (UNIT, local from three real states)            | a published RC, `release-pipeline-observed` on the new tooling, GA QUALIFIED    |

**RC0 blocker closure (2026-11-06).** The technical blockers of the qualification are closed in tooling and the
gate verifies its evidence. What remains is operational and ordered in
[SPEC-004](specs/004-first-release-candidate.md#publishing-an-rc): publish 0.17.0, requalify it, enter the RC line,
qualify the candidate, publish, qualify from npm.

**RC0 qualification (2026-11-06, [report](research/rc0-production-qualification.md)).** M5 now has a defined route:
[SPEC-004](specs/004-first-release-candidate.md), a proposed [support contract](../COMPATIBILITY.md#rc0-support-contract) and
an executable gate. RC0 is NO-GO until the fixed pipeline publishes and that tuple is requalified. GA still needs
real-application adoption, a separately authorized task.

**Pre-1.0 hardening (2026-11-05, [report](research/pre1-runtime-hardening.md)).** M4: the general unexpected-render response seam is no longer
missing; an application-owned contract over public APIs is qualified (packed, local workerd, deployed),
and whether Strata exports it is the next API decision. M5: the full-stack deployed qualification and
the published A/B upgrade/rollback pass DEPLOYED for the first time; F6 is resolved. CI feedback dropped
to about 10 minutes. Still open for 1.0: real-application adoption, Angular JIT on workerd, cancellation,
Cloudflare cold start/memory, #117 transitions.

**M3/M4 contract stabilization (2026-11-05, [report](research/m3-m4-contract-stabilization.md)).** Stronger, not
closed: M3 gains the full composition matrix through installed packages (Node), a fixed production defect (keep-alive
desynchronisation after an oversized validated body), pinned inheritance/override semantics and a public API inventory
checked against installed declarations and runtime exports; M4 gains a hydration commit-rollback qualification through
the installed tarball (Node and local workerd) and negative controls for the SSR integrity classifier. CI now validates
workflow files, formatting and the internal Analog fixture on every PR, and the Extended workflow can start again.
Still open for M3: shared SSR/controller Angular DI, workerd Angular DI (upstream JIT), cancellation without a supported
signal, active-request shutdown, real-application adoption. Still open for M4: a general error-response seam for
unexpected render failures (HTTP 200 remains possible), Router subtree navigation (document navigation only),
deployed qualification of the composed path.

The M4 adversarial follow-up's local packed and published-registry qualifications passed on `test/full-stack-adversarial-security`. _Reconciled 2026-11-05:_ merged as PR #167; its PR checks and main CI (`bf00a94`) passed. Its Extended `adversarial` job never started: the workflow file was invalid until the stabilization work below. It replaces transcript-only negative controls with independently rebuilt source mutations through the existing packed consumer. See the [adversarial security report](research/full-stack-adversarial-security.md); M4 and M5 remain open.

The cross-layer tenant authorization qualification was merged as PR #166. Its packed and exact published-registry consumers passed on Node, local workerd and Chromium; PR CI, documentation and registry verification workflows passed. Source-mutated ownership/data-substitution controls and separate Extended workflow runs remain open; this does not close M4 or M5. See the [authorization isolation report](research/full-stack-authorization-isolation.md).

Baseline: [STATE](STATE.md). Milestones are capability gates, not calendar promises or mandatory
version numbers. M1–M4 may produce experimental 0.x releases; M5 produces release candidates.
Each future slice gets its spec immediately before implementation. SPEC-001 and SPEC-002 were
executed and remain Blocked; SPEC-003 is implemented and in review (see [specs](../specs/README.md)).

**Two tracks (reconciled 2026-09-24).** The diagram below was drawn as one sequence. In practice the
M1 blocker belongs to `@strata-sc/h3`'s H3 v2 declarations, and `@strata-sc/analog` never exposes them. So:

- **H3 consumer qualification track** (M1): upstream-blocked; stays Blocked and visible. It still
  gates any claim that `@strata-sc/h3` consumers typecheck strictly, and any M3+ stabilization that
  relies on `@strata-sc/h3`.
- **Analog integration / Server Component feasibility track** (M2): proceeds on `@strata-sc/analog`,
  which has its own runtime and bundle evidence. Its experiments do not claim M1, and M1 does not
  pretend they have not happened.

```text
M0 existing core + H3 GET
  → M1 consumer compilation evidence
  → M2 integration and strict Server Component feasibility (go / no-go)
  → M3 usable HTTP architecture + stable Analog integration
  → M4 production component/navigation contract
  → M5 deployment hardening + real consumer
  → 1.0 release audit
```

M2 deliberately precedes broad HTTP feature work: the riskiest requirement determines whether the
1.0 destination is viable. M2 has sequential, separately specified experiments, not one large
implementation assignment. Baseline prototype endpoints are sufficient to exercise them.

## M0 — Existing experimental primitives

**Status:** implemented baseline, not a stable release.

- Capability: declarative `Controller`/`Get` metadata executes on a caller-owned H3 v2 app.
- Hypothesis already exercised: an independent metadata core can drive a thin runtime adapter.
- Evidence: 34 existing tests pass locally; limitations and missing cases are in STATE.
- Still changeable: all public experimental APIs, metadata/lifecycle details and package policy.

## M1 — A consumer can compile and run the primitive

**Status:** Blocked, partially proven. SPEC-001 executed; strict consumer types still fail.

- Capability: a fresh external consumer uses packed Strata packages and its own standard-decorated
  controller with a reproducible TypeScript/Vite compilation recipe.
- Hypothesis: internal test transforms have not hidden broken package exports, symbol initialization,
  metadata emission or consumer build requirements.
- Evidence: [SPEC-001](specs/001-packed-consumer-compilation.md) proves packed installation,
  dependency rewriting/single core, standard-decorator metadata and both Node runtime paths with
  real H3/native requests. Direct Vite retains decorators and fails in Node; that is successful
  characterization, not a failure of the reference runtime path.
- Blocker: AC2 remains unsatisfied by H3 declarations (TS4113 lib mismatch and TS2307 optional
  peer type leakage). Adding `esnext.error` alone is insufficient. Exact external Rolldown pinning
  also needs repair; remote CI currently stops at pre-build lint, before consumer qualification.
- SPEC-002 result: executed, no eligible closure; upstream-blocked (see [STATE](STATE.md)). Its
  original framing follows. [SPEC-002](specs/002-h3-consumer-type-closure.md) tests one bounded hypothesis: a declared,
  pinned TypeScript/lib/type-dependency closure can qualify the existing H3 v2 consumer without
  suppression or dependency patches. If falsified, retain an upstream reproduction and keep M1
  Blocked; completed investigation is not gate completion. Primitive semantic gaps remain in STATE.
- Gate: installed tarballs, public declarations, executable production output and route behavior
  verified without workspace source aliases. Evidence must distinguish package build from user-code
  compilation. A clean strict typecheck remains mandatory; successful emitted JS cannot replace it.
  No public compiler package is needed to pass this gate. M2 claims that depend on `@strata-sc/h3`
  remain gated on M1; the Analog-track experiments do not depend on it (see the two-track note).
- Still changeable: consumer build recipe, package boundaries, distribution and all framework APIs.

## M2 — Prove the integration path and the hardest UI requirement

**Status (reconciled 2026-11-24):** in progress on the Analog track. The integration path is implemented and,
on the reviewed tuple, deployed-qualified on a synthetic fixture; it is not real-application adopted, so it is
not production-ready. The paragraph below is the original record. M1 remains
Blocked for `@strata-sc/h3` (see the two-track note above). Experiment 1 is partially evidenced by the
[Analog integration baseline](research/analog-integration-baseline.md): Nitro 2 / H3 v1 seam,
`@strata-sc/analog` rather than an H3 bridge, standard decorators in dev and production, and Angular-graph
decorator failures recorded. Base paths, cookies, abort and Workers are still open. Experiment 2 has a
**CONDITIONAL GO** ([SPEC-003](specs/003-analog-request-lifecycle-angular-di.md),
[report](research/analog-di-feasibility.md)). Experiment 3 is next.

Capability: a pinned minimal Analog fixture demonstrates, or falsifies, the route from a Strata
controller to request services and from a server-only component to an interactive Angular child.

Experiments, in dependency order:

1. **Runtime and compiler seam.** Resolve exact Angular/Analog/Nitro/H3/TS/Vite versions. Compare a
   narrow H3 v1 adapter path, an explicit Web Request/Response bridge around H3 v2, and an upstream
   supported newer runtime if actually available. Verify base paths, headers/cookies, errors and
   abort behavior. Exercise consumer decorators with Angular AOT in dev and production; prove
   transform order and metadata retention. Select neither multiple-major support nor a plugin by fiat.
2. **Angular DI.** Trace the request injector as described in ARCHITECTURE; test identity, scopes,
   concurrency, cleanup, synchronous `inject()` and server-function coexistence. A private hook or
   fork must be identified, not disguised as stable integration. _Result (SPEC-003):_ no supported
   Analog seam exposes the SSR or server-function injector. Consumer-owned `createApplication()` +
   per-request `createEnvironmentInjector()` via `controllerFactory`/`onCleanup` passes isolation,
   identity and cleanup tests on Node. The [HTTP composition qualification](research/analog-di-http-composition.md)
   adds consumer-owned guards, interceptors, Standard Schema input, provider overrides and a 24-request
   mixed matrix on Node. It remains a separate DI universe from SSR and server functions and needs the
   JIT compiler in the Nitro bundle. Local workerd refuses Angular JIT factory compilation
   (`Code generation from strings disallowed`), so Angular DI on that Worker tuple remains NO-GO;
   abort cleanup and packed Angular DI remain open. See the
   [cross-runtime lifecycle report](research/analog-di-cross-runtime-lifecycle.md).
3. **Component compiler/graph PoC** (next bounded step). Build on SPEC-003's lifecycle: one
   server-only component/service plus one interactive Angular child, with production bundle
   assertions. Server data service plus `ProductDetails` absent from every
   browser artifact, interactive `AddToCartComponent` present and actually hydrated after SSR.
   Prove template compilation and boundary ownership, direct/transitive import rejection and
   production bundle assertions. Attempt the same minimal output under a Workers runtime.
4. **Navigation feasibility probe.** Exercise a second route with document navigation and assess
   whether a client-router subtree approach has a supported Angular lifecycle. Record tradeoffs and
   failures; the final protocol is specified in M4, after these results.

Hypotheses: supported framework extension points can preserve the strict graph split, share request
services and hydrate explicit children without a second DI container or shipping server code.

Gate: reproducible fixtures and a go/no-go report for every experiment; one pinned viable runtime
path, a documented consumer compilation strategy and strict component graph/hydration evidence.
If only SSR works, record no-go and keep 1.0 blocked. If upstream work is required, record its public
issue and version dependency and replan before broad API work. Do not turn a prototype into support.

Still changeable: component declaration syntax, compiler/plugin packaging, DI bridge, H3 target for
Analog and navigation strategy. Write relevant ADRs only after the evidence exists.

## M3 — Usable HTTP domains inside Analog

**Status (reconciled 2026-11-24):** in progress. Published (analog 0.12.1) and deployed-qualified on the synthetic
fixture; S-1 and S-2 are resolved on this branch, unpublished. Open: shared SSR/controller DI, Angular DI on
workerd, cancellation, real-application adoption. Original record: the 0.5.0 candidate adds the typed HTTP error and
response contracts, and extends real Node/workerd and packed-consumer checks.
Broader M3 adoption and lifecycle gates remain open; see the
[HTTP contract report](research/analog-http-contract-v05.md).

- Capability: controllers and services handle real HTTP domains inside an Analog app with defined
  request lifetimes and native H3 escape hatches.
- Hypothesis: a small explicit architecture covers those needs without replicating a backend platform.
- Capability delivered in the 0.5.0 candidate: close the initial application error/response gap;
  existing Post/Put/Patch/Delete, Standard Schema, guards and interceptors compose through one
  request cleanup scope. The remaining work is qualification and adoption, not another duplicate
  HTTP error layer.
- Capability delivered in the 0.6.0 candidate: a deterministic HTTP routing and API boundary (JSON 404,
  405 with `Allow`, derived `HEAD`, opt-in `OPTIONS`) that does not shadow native Nitro routes, Analog pages
  or server functions ([report](research/analog-http-routing-v06.md)).
- Capability delivered in the 0.7.0 candidate: an explicit, opt-in streaming lifetime (`streamResponse()`)
  that holds the request cleanup scope until the body completes, fails or is cancelled, and a real compiled
  Analog `serverFn` executed beside controllers, native routes, the API boundary and Server Component SSR on
  Node. Client-disconnect cancellation stays **NO-GO** on the pinned Nitro adapters, Cloudflare Pages buffers
  the body, and `serverFn` is **NO-GO** on workerd (Angular JIT)
  ([report](research/analog-stream-lifecycle-v07.md)). M3 is not marked complete.
- Capability delivered in the 0.8.0 candidate: an opt-in `onRequestSettled` observation of each Strata
  invocation's end (route template, finite outcome, cleanup state, monotonic durations; streams only at a
  supported terminal outcome), synchronous and isolated from the response, with no request or error data. It is
  not an observability SDK; client disconnect and the API boundary's own answers stay unobserved
  ([report](research/analog-request-observability-v08.md)). M3 is not marked complete.
- Capability delivered in the 0.12.0 candidate: opt-in `requestCorrelation` (a random per-invocation id on
  `request.correlationId` and the `onRequestSettled` observation; no tracing, no propagation, no response header,
  not an identity). Local and packed-consumer evidence only ([report](research/analog-request-correlation-v012.md)).
  M3 is not marked complete.
- Capability delivered in the 0.9.0 candidate: opt-in `validateHeaders(schema)` completes the params/query/headers/body
  Standard Schema input set (lowercase string snapshot, native duplicate combination, safe `source: "headers"` 400, no
  authentication claim) ([report](research/analog-header-validation-v09.md)). Request validation is therefore no longer
  open work; M3 is not marked complete.
- Capability in the 0.10.0 candidate: opt-in `readValidatedForm(schema)` adds bounded Standard Schema v1 validation for
  URL-encoded forms. It preserves ordered repeated values and literal keys, rejects malformed percent/UTF-8 input,
  limits bodies to 1 MiB and fields to 10,000, and shares request-local body ownership with validated JSON. Local
  unit, real Node/dev/workerd fixture and packed-consumer checks pass; hosted CI evidence is pending
  ([report](research/analog-validated-forms-v010.md)). This does not complete M3.
- Capability in the 0.11.0 candidate: registration preflight rejects equivalent static/named-parameter
  route templates across Strata-owned registrations, including when Nitro shares parameter names
  across HTTP methods. This does not inspect native routes, model unsupported Nitro syntax, or complete
  M3 ([report](research/analog-registration-integrity-v011.md)).
- Remaining M3 work: close metadata/member/registration contracts;
  settle params/query/body/headers and Standard Schema contracts with external consumers; qualify safe errors;
  Angular providers/lifetimes; guards and interceptors with explicit
  order, cancellation and logging; stabilize consumer compilation and Analog integration.
- Gate: core/adapter contracts, installed consumers, Analog SSR and existing server functions remain
  compatible; concurrent request isolation and error/authorization tests pass on Node and Workers.
  Consumer compilation is a prerequisite to calling Analog integration stable. Request-input and
  lifecycle decisions must precede their public APIs.
- Still changeable: HTTP names and ergonomics through experimental releases; component protocol
  remains provisional. Breaking changes require explicit migration notes.

## M4 — Server Components with a production rendering contract

The 0.12.0 candidate validates client reference identity at runtime (expected versus actual
Angular selector, conflicting selector ownership) inside the existing host preflight. It is an
incremental integrity check, not completion of M4; see the
[candidate evidence](research/server-component-reference-integrity-v012.md).

The 0.13.0 test-only qualification adds a real Chromium unknown-reference refusal on Node and local
workerd, and reruns the installed 0.13.0 package consumer. It demonstrates host-local atomic refusal,
ErrorHandler/observer delivery, DOM identity and sibling interaction for that selector case. It does
not qualify malformed descriptors in a browser, the installed-package reference-negative matrix,
warm Vite optimizer cache transitions, or a deployment; M4 remains open. See the
[browser integrity report](research/server-component-browser-integrity-v014.md).

The installed-island qualification slice (feature branch) adds the installed-package build-time and
browser-time reference matrices, package upgrade and cache characterization, confidentiality canaries and
measurements described in the [installed-island report](research/server-component-installed-island-qualification.md). It is PACKED-CONSUMER QUALIFIED locally only: hosted CI,
a deployed run, third-party libraries and production adoption are not claimed, and M4 remains open.

The 0.11.0 candidate adds per-host browser preflight budgets (128 owned boundaries and 1 MiB of
serialized payload UTF-8). This is an incremental bound on hydration work, not completion of M4; see
the [candidate evidence](research/server-component-hydration-budgets-v011.md).

**Status (reconciled 2026-11-24):** in progress, not planned: published (server-components 0.17.0) and
deployed-qualified on the synthetic fixture for the reviewed tuple. Open: Router subtree navigation,
streaming SSR, real-application adoption. The line it replaces said "planned; depends on M2 component
feasibility and M3 request/security contracts".

The 0.3.0 candidate advances one bounded part of this milestone: structured client-boundary data
and protocol v2, with v1 compatibility. It does not close M4: protocol stability, router subtree
navigation, streaming, deployment qualification, complete production adoption and the remaining
security gates are still open. Evidence is tracked in
[the boundary v2 report](research/server-component-boundary-v2.md).

The document-navigation candidate makes the one supported navigation path first-class
(`StrataDocumentLink`, `StrataDocumentNavigator`, hardened `strataDocumentNavigationGuard`); it does
not add SPA subtree navigation ([report](research/server-component-document-navigation-v04.md)).

Explicitly registered Angular package islands were first explored on a branch whose packed consumer had
not yet passed npm installation; that was superseded. They were merged (#107) and released in 0.4.0, and the
packed Node/workerd consumer now gates them on every pull request. Bundle cost, production adoption and a
deployment of the package shape remain open ([report](research/server-component-package-islands.md)).

The server-only graph hardening candidate (0.6) extends the build-graph firewall to Vite aliases,
tsconfig paths, index files, aliased re-export chains, package modules that assert server-only and
importer-aware diagnostics; it does not add package crawling, SPA subtree navigation or streaming
([report](research/server-component-graph-security-v06.md)).

The optimizer firewall increment (0.9) closes a reproduced `vite` dev bypass: Vite 8 pre-bundles dependencies with
Rolldown, so a package module that asserts server-only, or a barrel or dynamic import reaching it, was served to the
browser. The plugin now fails the optimizer run through the public `optimizeDeps.rolldownOptions.plugins` seam and
keeps `[strata]` dev errors free of source; it adds no option, no package crawl and no claim for unmarked packages
([report](research/server-component-optimized-dependency-firewall-v09.md)).

The production SSR integrity increment (0.7) turns an intermittent SSR failure into a build-time error: a
reproduced Analog multi-environment compilation race is serialized by the plugin and a post-transform gate
fails builds that contain uncompiled Angular classes or unlinked partial declarations; qualification suites
classify SSR answers instead of trusting HTTP 200. It does not add a render-error response seam, streaming or
SPA navigation ([report](research/server-component-ssr-integrity-v07.md)).

The deployment-skew increment (0.8) adds the one piece of "deployment-version skew" the work item below
names that can be qualified locally: an opt-in application build identity, a classified `build-mismatch`
refusal before islands exist, and an opt-in bounded document reload. It does not close M4: protocol
stability, router subtree navigation, streaming, a deployed qualification and production adoption remain open
([report](research/server-component-deployment-skew-v08.md)).

The 0.10 candidate adds an opt-in browser observer for one terminal result per Strata host transaction.
It reports commit, preflight refusal or rollback-complete commit failure without taking over Angular's
`ErrorHandler` or `@defer` scheduler. The implementation does not complete M4; Node, dev, workerd, packed
consumer, and hosted CI evidence must be recorded separately ([report](research/server-component-hydration-observability-v010.md)).

- Capability: strict server-only UI composes Angular interactive descendants under a defined initial
  SSR and navigation strategy.
- Hypothesis: the PoC remains correct across navigation, nested boundaries, errors and optimization.
- Work: choose document navigation or a justified router protocol; specify serialization, boundary
  identity, authorization, caching, error recovery and deployment-version skew. Integrate ordinary
  hydration, incremental hydration and `@defer`; declare supported composition rules and reject the
  rest clearly. Add build-time forbidden-import diagnostics and production graph assertions.
- Gate: SSR, browser interaction and navigation tests pass; no server implementation or transitive
  server dependency in any browser output; adversarial leak tests fail closed; selected strategy
  works on both target runtimes. Freeze the protocol through evidence-backed ADRs, not the example API.
- Still changeable: ergonomics and tuning before RC; security invariants cannot be weakened.

## M5 — Production evidence and release candidates

**Status (reconciled 2026-11-24):** in progress, not planned. The RC process, gate and rehearsal are
implemented; no RC is published; GA is not qualified. The line it replaces said "planned; depends on M4".

- Capability: a deployed production fixture and a real application use the complete path.
- Hypothesis: deployment, packaging, upgrades and real traffic do not invalidate fixture guarantees.
- Work: qualify a small exact compatibility matrix; deploy Node and the selected Cloudflare shape;
  enforce measured bundle/runtime budgets, load/concurrency and cleanup tests; verify published
  package candidates; exercise upgrade/rollback and safe diagnostics; finish examples and migrations.
  Adopt in ForgeCMS only after fixtures pass, or document another real consumer.
- Evidence so far (2026-11-02): the published tuple `core` 0.2.2 + `analog` 0.12.0 + `server-components` 0.13.0
  is PUBLISHED-REGISTRY and DEPLOYED qualified on the synthetic full-stack fixture
  ([report](research/full-stack-registry-qualification.md)). It is one tuple and not a real consumer; M5 stays planned.
- Evidence (2026-11-02): local upgrade/rollback between the published pairs `server-components` 0.12.0 → 0.13.0
  (same `core` 0.2.2 and `analog` 0.12.0) is qualified on Node and local workerd, including stale-asset skew in
  both directions and bounded recovery ([report](research/full-stack-registry-upgrade-rollback.md)). A real
  deployed upgrade/rollback is NOT RUN; M5 stays planned.
- Evidence (2026-11-05, [M5 report](research/m5-production-qualification.md)): a frozen, reproducible published candidate
  (`318670103337b243`) passes the full-stack consumer from its captured lock; the benchmark gained the
  controller/provider scaling dimension, a mixed failure burst with cleanup accounting and peak RSS; the
  published pair server-components 0.13.0 → 0.14.0 passes local upgrade/rollback plus a deployment-aware
  rehearsal. Cloudflare isolate cold start and Worker memory remain NOT MEASURED; no real consumer. M5 stays
  planned (in progress).
- Gate: every [1.0 exit criterion](RELEASE-1.0.md) has evidence for the same candidate and supported
  matrix; real consumer uses controllers/services and production Server Components, including the
  selected navigation path. Agree consumer-specific observation duration and service objectives
  before trial, record results and regressions, and repeat after material fixes.
- Still changeable: fixes and explicit RC migrations. No new broad platform capabilities.

- Evidence (2026-12-04, [RC1 work](research/rc1-product-runtime-excellence.md)): runtime and diagnostic fixes
  are on a branch, unpublished and partial. RC1 is still required and not started as a release.
- Evidence (2026-12-09, [RC3 performance qualification](research/rc3-final-performance-qualification.md)): 8-, 32- and 128-island profiles; the next
  candidate is `1.0.0-rc.3`, pending pipeline acceptances, pre-publication evidence and governance settings.

## 1.0.0 — Release decision

Astra reviews evidence and architectural coherence; maintainers accept the release audit. A demo,
passing unit tests or an unpublished consumer branch cannot substitute for production proof.
Anything missing from RELEASE-1.0 keeps the candidate below 1.0. Future milestones may change
through new evidence, but 1.0 cannot quietly become “controllers work.”
