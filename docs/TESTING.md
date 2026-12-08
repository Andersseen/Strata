# Testing strategy and evidence

RC0 blocker closure ([report](research/rc0-production-qualification.md)): no mandatory job or command was added.
`tools/server-components/wrangler-startup.test.ts` (in `pnpm test:release`) runs real Wrangler: collision, held ports,
simultaneous and successive starts, group cleanup. The performance smoke proves hydrated and replayed interaction
separately on both island profiles, counted in the page; never replace either with a click-until-it-changes loop.
`tools/release/lib/rc-readiness.test.ts` is adversarial: a change to the gate must keep every refusal. The prerelease
rehearsal now needs built packages, because it packs and installs the rc.0 tuple.

RC0 qualification ([report](research/rc0-production-qualification.md)): Extended gains the `rc0` suite: `pnpm test:node-production`
(source-packed and `:frozen`), `pnpm test:server-component-ssr-duplicate-install` (nine arms with positive and negative
controls) and `pnpm release:rc:rehearse`. `tools/release/lib/publication-visibility.test.ts` replays Release run
42181130222 on a virtual clock. No mandatory job or command was added. Not reproducible locally: hosted Release
transitions, real publishing, and public Cloudflare deployment.

SSR failure contract ([report](research/ssr-failure-contract.md)): unit tests of request-owned failure
tracking (`packages/server-components/src/ssr/failure-contract.test.ts`), package-boundary checks for
the `/ssr` entry, and the existing mandatory full-stack packed consumer, which now imports the contract
from the installed tarball and adds non-`Error` rejection, render-set header, handled-error and
application-404 cases, exactly-once redacted logging and leak-predicate negative controls on Node and
local workerd. The packed Server Components consumer is the not-opted-in control (native HTTP 200 pinned).
No new CI job or command.

Pre-1.0 hardening ([report](research/pre1-runtime-hardening.md)): mandatory CI runs in eleven jobs whose command set is fixed by
`tools/ci/required-commands.json` and checked by `pnpm test:ci`. New: `pnpm test:full-stack-multi-isolate`
(F6 reproduction across independent Node and workerd instances, mandatory), read receipts and the
read-before-deny negative control in every full-stack `httpSuite` run, a fourth adversarial mutation
(read before authorization), the SSR failure-contract checks (500/no-store/no partial output/overlap),
and the keep-alive-after-413 socket check on Nitro node-server (0.12.0 is the negative control).

The full-stack security fixture now runs source-mutated external production consumers. The ownership-removal, data-substitution and browser-marker mutations passed actual Node, workerd and Chromium paths; the registry consumer also passed at exact published versions. Hosted PR checks remain pending. See [full-stack adversarial security](research/full-stack-adversarial-security.md) for evidence limits and run details.

The protected external full-stack tenant fixture passed its 402-check packed consumer and 395-check exact published-registry consumer on Nitro Node, local workerd and Chromium, including concurrency, status/cache, graph and credential/private-marker scans. PR #166 hosted CI, documentation and registry verification workflows passed. Source-mutated ownership-removal and tenant-substitution controls and separate Extended workflow runs remain open. See the [authorization report](research/full-stack-authorization-isolation.md).

Tests should prove observable contracts and failure boundaries. The existing suite is summarized in
[STATE](STATE.md). The M1 packed-consumer tooling now exists and has executed; later milestone
requirements below remain future evidence.

The Server Components hydration-budget candidate adds exact/over-limit preflight tests for the
128-boundary and 1 MiB UTF-8 per-host limits. Its Node production, Analog dev, local workerd,
Chromium and packed-consumer qualification remains pending until recorded in the
[candidate evidence report](research/server-component-hydration-budgets-v011.md).

The 0.12.0 reference-integrity candidate adds package unit tests that use real Angular component
metadata (valid, duplicate selector, directive, plain class, selector mismatch) and surrogate
descriptor assertions; integration and packed-consumer status is recorded in the
[candidate report](research/server-component-reference-integrity-v012.md).

`pnpm test:server-component-installed-island` (a step of the `consumers` CI job) packs Strata and two versions of
the private Angular library, installs them with npm outside the workspace and runs: the linker/AOT proof, the
canary confidentiality scan with a negative control, the browser-time reference matrix on Node and local workerd
(`/mixed`, two Server Components), the build-time reference matrix, and the upgrade/downgrade and cache series.
`pnpm test:server-component-installed-island-performance` is manual and never gates on a time. Set
`STRATA_INSTALLED_WORKDIR` to reuse a prepared workspace during development (not for qualification). See the
[installed-island report](research/server-component-installed-island-qualification.md).

The 0.13.0 test-only browser follow-up adds an unknown-reference selector refusal to the existing
failure harness and passes it on Chromium with Nitro Node and local workerd. Assertions include one
ErrorHandler delivery, one `reference` terminal observer event with zero commits and no skew,
pre-script SSR node identity, no island creation or hydrated marker, sibling interaction and no
reload. The packed 0.13.0 consumer also passes its existing external-install positive matrix and
budget refusal. Descriptor-invalid browser cases, installed-package selector mismatch/conflict
negatives, Vite warm-cache characterization and performance measurements remain open; see the
[qualification report](research/server-component-browser-integrity-v014.md).

Analog request guards and HTTP interceptors extend `pnpm test:analog` and the Analog package unit
suite. The current feature-branch report records the execution contract and
passing Node/workerd and packed-consumer evidence; hosted CI is pending:
[request guards](research/analog-request-guards.md). Guards do not complete M3.

The interceptor report records ordered execution and `next()` contract checks.
Node/workerd and packed-consumer qualification passed; the evidence and the
separate website E2E failure are recorded in the
[HTTP interceptors](research/analog-http-interceptors.md) report.

The 0.5.0 HTTP contract candidate adds the redacted application error and native
response-helper checks to `pnpm test:analog`, local workerd, and the packed
full-stack consumer. `pnpm test:server-components:cloudflare` qualifies local
Pages/workerd only and does not deploy. Pinned Nitro/H3 does not pass a
trustworthy client-abort signal into Strata, so transport cancellation is not
part of the public API; cleanup remains scoped to handler/interceptor settlement.
See the [HTTP contract report](research/analog-http-contract-v05.md).

The 0.6.0 routing candidate adds the shared HTTP assertions in `tools/consumer/lib/http-routing.ts` to
`pnpm test:analog` (dev and production) and to `pnpm test:full-stack-package-consumer` (Node production and
local workerd, plus a hydrated browser probe), with 24 or more gated overlapping requests and negative controls
that must fail for their own reason. The Analog dev server answers `OPTIONS` through Vite's CORS middleware, so
the `OPTIONS` policy is qualified on production builds only. See the
[routing report](research/analog-http-routing-v06.md).

The 0.7.0 integrity increment changes what an SSR qualification may count as a pass. `tools/server-components/lib/ssr-integrity.ts`
classifies each answer (`build-compilation`, `server-bootstrap`, `incomplete-ssr`, `boundary-serialization`,
`client-hydration`, `graph-confidentiality`) from the document and the server log, so an HTTP 200 empty shell
fails. `pnpm test:server-components`, `pnpm test:server-components:cloudflare` and
`pnpm test:server-component-package-consumer` apply it; the packed consumer also scans every built output for
uncompiled Angular classes and unlinked partial declarations, fails two deliberately broken builds for the
intended reason (a page outside Angular's program, an installed package whose partial declaration was not
linked), builds under an adversarial client/ssr environment schedule, and sends eight overlapping first
requests to cold servers behind a barrier. `STRATA_INTEGRITY_BUILDS` (default 2) sets the independent
rebuild-and-cold-start repetitions; the extended workflow raises it. Set `STRATA_DIAGNOSTICS_DIR` to keep the
server logs and a content-free JSON record of a failed assessment. See
[the report](research/server-component-ssr-integrity-v07.md).

## Progressive gates

Analog HTTP input validation adds coverage to `pnpm test:analog` (real Analog
Node production and dev HTTP), `pnpm test:server-components:cloudflare` (local
Wrangler/workerd using the Pages preset), and the packed package consumer
qualification. The Analog package tests cover Standard Schema transformations,
safe error responses, byte limits, cleanup precedence and request isolation.
See [the validation evidence](research/analog-input-validation.md); these new
checks do not replace the broader M3 and 1.0 gates below.

The [Angular DI HTTP composition report](research/analog-di-http-composition.md)
extends the real Node dev/production runner with the existing guard,
interceptor, Standard Schema and cleanup contracts. Its 24-request matrix is
run as three concurrent eight-request batches with an eight-party rendezvous.
The existing workerd Angular JIT negative qualification remains required.

`pnpm test:analog-packed-di-consumer` builds and installs the branch tarballs outside the workspace
and verifies strict TypeScript 6.0.3 and 5.9.2 declarations, production Nitro HTTP composition,
consumer-owned root/request injector lifetimes, authorization, 24-request isolation, streaming,
cleanup and close-hook destruction. Since 2026-11-05 it also runs the **full composition matrix**
through the installed packages and consumer-owned code
([stabilization report](research/m3-m4-contract-stabilization.md)): the exact lifecycle order Strata
ran (recorded by consumer code, closed by `onRequestSettled` keyed by `requestCorrelation`) for
success, denial, validation, factory/provider/constructor/handler/interceptor failures, `next()`
misuse, native and replaced responses; a consumer-written Standard Schema; JSON 400/413/415;
`StrataAnalogHttpError` versus cleanup-failure precedence; exactly-once cleanups; 24 concurrent mixed
requests with a deterministic rendezvous; a raw keep-alive connection after a 413; server-only DI
markers, tokens and credentials absent from browser files and hidden source maps (Node and Pages
builds, with server-side positive controls); and a **local workerd NO-GO characterization**: the
Angular JIT path answers a generic 500, denials still answer 401 before any factory, every cleanup
runs, and supported Worker routes keep serving. Active-request shutdown is **not qualified**: Nitro
exposes no public drain seam the consumer can observe.

Contract checks added by the same work, and where they run:

- `packages/analog/src/body-limit-connection.test.ts` (`pnpm test`): a real `node:http` + H3 v1
  server and a raw socket; an oversized validated body answers 413 and the same keep-alive
  connection then serves the next request. Its deterministic regression (the still-incomplete
  message is not destroyed when the 413 is sent) fails on the previous reader.
- `tools/server-components/ssr-integrity.test.ts` (`pnpm test:release`, part of `pnpm test`):
  negative controls for the SSR integrity classifier — an HTTP 200 empty shell, a missing
  `app-root`, partial renders, error/JIT log lines, boundary defects and escaped canaries never pass.
- Public API inventory (`pnpm test:full-stack-package-consumer`, and `--registry` in Extended):
  every installed `exports` subpath has types and runtime targets, declared value exports equal
  runtime exports, and the whole surface equals `tools/package-consumer/public-api.json`.
  Regenerate it only for a reviewed change: `STRATA_UPDATE_PUBLIC_API=1`.
- Hydration commit rollback through the installed tarball (`pnpm test:server-component-package-consumer`,
  Node and local workerd): one host of `/pair` fails inside `setInput` after three islands were
  created; it rolls back with node identity intact and one `ErrorHandler` report while the sibling
  host commits and stays interactive.
- CI `static` now validates every workflow with a pinned actionlint and runs `pnpm format:check`;
  CI `runtime` runs `pnpm test:analog`, which no workflow had invoked since September.

| Gate | Required tests                                                                                                                                   | Evidence retained                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| M1   | Existing units/in-process H3 tests plus packed consumer types, compilation and execution                                                         | Exact tuple, tarball manifests/digests, commands, outputs and raw Vite characterization                            |
| M2   | Minimal Angular/Analog runtime mounting, DI concurrency/disposal, AOT and strict graph PoC; SSR plus one hydrated child; Workers smoke           | Pinned fixture, source/hook trace, build graphs and a go/no-go report                                              |
| M3   | Core semantics; H3 adapter integration; verbs/input validation/errors/guards/interceptors; Angular providers and Analog SSR/serverFn coexistence | Contract tests through public APIs, failure/abort cases, Node/Workers results                                      |
| M4   | SSR, hydration, incremental hydration/@defer, navigation, serialization, graph assertions and negative leaks                                     | Production browser/e2e reports, client/server graph artifacts and negative-test diagnostics                        |
| M5   | Node/Cloudflare deployment, package publication, load/cleanup, compatibility matrix and real application e2e                                     | Candidate digest, deployment records, runtime versions/config, consumer revision, operational and rollback results |

## Current M1 evidence and next checks

`pnpm test:consumer` builds/packs both packages and installs an external consumer. SPEC-001 proves
its metadata and real H3 behavior through both emitted-JS and Vite reference outputs; direct Vite
fails at Node parsing. The strict typecheck remains a required failing gate, not an expected-failure
success. See [original evidence](research/consumer-compilation.md).

[SPEC-002](specs/002-h3-consumer-type-closure.md) defines the next exact type-closure controls and
promotion criteria. A clean typecheck and runtime proof must come from the same allowed candidate;
`noEmitOnError: true` prevents a failing candidate from being promoted on emitted output alone.
Diagnostic matrix success or installation of all platform type packages is not compatibility proof.

Use actual consumer-local H3/TS/Vite/Rolldown resolution, effective options, diagnostic origins and
fresh outputs. SPEC-001's runner reported workspace Rolldown while the consumer resolved a different
patch. Preserve the historical report and write new evidence separately. Classify unknown compiler
errors and installation failures without assigning hard-coded upstream blame.

The merge CI stopped at lint before building core's exported declarations; consumer qualification
was skipped. Build prerequisites before type-aware lint on a fresh checkout, retain all gates, and
link the remote result. Local lint with preexisting `dist` does not prove that bootstrap path.

## Fresh install versus frozen candidate (2026-11-05)

`pnpm test:full-stack-registry-consumer` installs the published tuple fresh (transitive versions float) and
detects ecosystem drift; with `STRATA_CANDIDATE_CAPTURE=<dir>` a fully passing run writes the qualified tree.
`pnpm test:full-stack-frozen-candidate` reinstalls the committed `tests/full-stack-candidate` with `npm ci` and
refuses any identity difference. Both run the same consumer contract. The scaling benchmark profile is
`STRATA_PERF_ISLANDS=3 STRATA_PERF_CONTROLLERS=8 pnpm test:full-stack-performance`. Both are Extended-only
(registry access, long runtime). See [the M5 report](research/m5-production-qualification.md).

## CI layout

`ci.yml` runs five parallel jobs behind one aggregate `Verify` check (branch protection and `deploy-www` depend
on that name): `static` (lint, typecheck, unit tests), `graph` (graph, navigation, defer, server-only, dev server),
`runtime` (confidentiality, request context, failures, SSR response, authorization on Node + workerd),
`consumers` (packed-package consumers, Cloudflare rehearsal, TypeScript 5.9) and `apps` (website and Relay).
Each job builds the packages itself through `.github/actions/setup`, so wall time is the slowest group, not the sum.
`extended.yml` holds what must not slow or gate pull requests, weekly (Monday 04:00 UTC) and on demand: the
performance baseline, the published-package Cloudflare rehearsal and the H3 type-closure experiment.

## Full-stack performance baseline

`pnpm test:full-stack-performance` (`tools/performance/full-stack.ts`) is an explicit measurement command, not
a CI gate: it builds four arms of one application from the packed tarballs outside the workspace, asserts
correctness strictly (tuple identity, packed-package identity, build/confidentiality marker matrix, API/SSR
contract, hydration smoke, six live negative controls) and records sizes and latencies **without any
performance threshold**. Its deterministic self-tests (compression, file classification, reachable-graph
totals, deltas, formatting, missing metrics and zero baselines, report completeness, invalid-response exclusion,
tuple mismatch, contaminated baseline, broken variants) run in normal CI as `pnpm test:performance-tools`
(part of `pnpm test`). `.github/workflows/extended.yml` runs it weekly and on demand (`workflow_dispatch`, with custom repetitions,
requests, warm-up and concurrency) on a GitHub-hosted runner: no deployment, publication or secrets, JSON uploaded. See the
[report](research/full-stack-performance-baseline.md).

`STRATA_PERF_ISLANDS=1|3` (default 1) selects the island profile; the same four arms are built with one or with three distinct interactive
islands and the three-island profile adds a multi-island hydration/interaction smoke (original nodes reused, one request and one state update per
click, no cross-island effect), boundary-identity and canary checks, and five more negative controls. `pnpm test:full-stack-performance:compare
<one report> <three report>` renders the scaling tables and refuses an incomparable pair (package versions, dependency tuple, Node/wrangler,
compression, presets, arm definitions, an incomplete report or a failed arm); it applies no threshold. The manual workflow takes `islands:
one | three | both`; `both` runs the two profiles in one job on one runner and uploads both reports, the comparison and a redacted environment file.
Self-tests grew from 94 to 163 and then 172 (`pnpm test:performance-tools`; the 2026-11-02 dependency-tree regression added the Standard Schema, missing-dependency, altered-integrity, framework-duplication and fixture-pin cases, [report](research/full-stack-performance-dependency-regression.md)). The runner also rejects any third-party Strata dependency the shared fixture does not pin. See the [scaling report](research/full-stack-performance-scaling.md).

## Current Server Component evidence

The package-island candidate extends `pnpm test:server-component-package-consumer` with a private
library fixture that is partial-compiled, packed independently, installed from a tarball and imported
from a Server Component. It is intended to assert package exports, aliased protocol-v2 input,
Node/workerd SSR, DOM reuse, browser interaction and server-only isolation. In the 2026-10-21 local
attempt, the library partial compile and pack passed, but npm could not resolve the Angular 22.2.3
fixture package in the restricted environment. No app AOT or runtime claim is made from that run;
rerun after the fixture update to the repository's actual locked tuple. Details:
[package-island report](research/server-component-package-islands.md).

Server-only vs the dependency optimizer (0.9; [report](research/server-component-optimized-dependency-firewall-v09.md)):
`optimizer.test.ts` covers the Rolldown plugin (no assertion, assertion, importer chain, cycles, sanitized paths,
no state across runs) and `plugin.test.ts` the config seam; `pnpm test:server-component-optimized-deps` packs a fixture
package and the plugin, installs them with npm outside the repository and drives real Vite dev servers (cold, warm,
force, HTML-entry scan, `include`, `exclude`, linked package) and `vite build` / `--ssr` builds, asserting the Strata
diagnostic, the absence of private markers in bodies, error payloads, assets and source maps, and a positive control that
the markers exist and are served with the firewall off.

Installed-package graph ([report](research/installed-package-graph-hardening.md)): `server-only.test.ts` covers the
re-export walk (forms, shortest chain, cycles, limit), the installed-file facts and the emitted-output check;
`pnpm test:server-component-optimized-deps` adds re-export forms, an Angular Package Format tarball, cross-package
chains, `?raw`/`?url`/worker/`new URL()` access, direct dev requests and cache states, each refusal with its firewall-off
exposure measured (encoded data URLs included); `pnpm test:server-component-package-consumer` repeats the forms in a real
Analog build (`@defer`, an ngc-compiled barrel, a worker, an Angular error alongside the refusal) and renders a Server
Component that imports a server-only package module on Node, local workerd and Chromium.

Server-only graph security (0.6 candidate; [report](research/server-component-graph-security-v06.md)):
`resolve.test.ts` covers module identity (relative, index, `.js`, Vite string/RegExp aliases, tsconfig
paths, packages never resolved) and alias-aware taint with cycles; the plugin tests cover the client
`resolveId` over aliases and packages; `pnpm test:server-component-server-only` builds legal and
illegal alias/barrel/cycle/query shapes; `pnpm test:server-component-dev` scenario O edits an aliased
barrel live; and `pnpm test:server-component-package-consumer` runs the packed tarball with consumer
aliases, a browser-safe and a server-only package, a package barrel and a registered package island
that asserts server-only. Negative controls assert the intended diagnostic (module, importer, reason),
not merely a non-zero exit.

`pnpm test:server-component-deployment-skew` (0.8; [report](research/server-component-deployment-skew-v08.md)):
packs the package, installs an external consumer with npm, builds releases A, B and a no-identity release for
Nitro Node and for the Cloudflare Pages preset, runs each on its own real server (Nitro Node; local
`wrangler pages dev`) behind an edge that serves a document of one release with the script of another, and
drives Chromium through matched builds, both mismatch directions, classification, a spliced mixed document,
opt-in recovery (success, persistence, repeat, blocked storage), rollback, Back/Forward and a client-output
confidentiality scan. Edited-document scenarios are labelled negative controls and are never the evidence for
the two-build claims. `STRATA_SKEW_RUNTIMES=node` limits it to Node; local workerd is not a deployed project.

The experimental `@strata-sc/server-components` package has unit tests for its isolable logic
(template boundary discovery, rejected module shapes, surrogate content, runtime import purity).
They do not replace the production-build runners, which remain the authority for graphs and
hydration:

- `pnpm test:server-components`: a plugin-off control build that must leak every server canary,
  then the split build. Browser output must lack the implementation, repository, transitive and
  server-only-import canaries, `@angular/compiler`, the TypeScript compiler, the Vite transform and
  Node built-ins; the server output must contain them. Then HTTP SSR and Chromium hydration by DOM
  node identity, one island, one increment per click.
- `pnpm test:server-component-navigation`: direct SSR, document navigation, `StrataDocumentLink`
  (SSR-rendered encoded `href`, one document request, new realm, Navigation Timing, hydrated once,
  Ctrl/Cmd-click, middle-click and `target=_blank` opening a new tab natively),
  `StrataDocumentNavigator`, the fixture's consumer-owned Router document fallback (RouterLink and
  `navigateByUrl`), Back/Forward, query/fragment preservation, the isolated Angular Router empty-surrogate control (pinned as
  the recorded NO-GO), and island teardown through fixture-owned probes.
- `pnpm test:server-components:cloudflare`: the same contract, including the document fallback,
  on local workerd via Wrangler.
- `pnpm test:server-components` and `pnpm test:server-component-failures`: the opt-in terminal host
  event on the Analog fixture, including successful hosts, preflight refusal, rollback-complete commit
  failure, original `ErrorHandler` delivery, and healthy siblings. These are local fixture checks and
  do not qualify deployed delivery.
- `pnpm test:server-component-ssr-response`: the consumer-owned expected-service recovery contract
  on Nitro node-server and local Wrangler/workerd. It checks 200 success, 503/no-store generic
  recovery, 400 invalid-context fallback, response/body confidentiality, overlap isolation and
  document navigation/Back/re-entry. Constructor, injected-service and template render failures
  remain explicit HTTP 200 controls; this gate does not claim a general Angular render-error
  status bridge, streaming, or SPA subtree navigation.
- `pnpm test:server-component-authorization`: fixture-only request-bound authorization for two
  synthetic tenants. It uses one opaque HttpOnly cookie as the trusted principal, rejects missing,
  invalid and duplicate credentials, ignores route/query/header identity overrides, proves the
  repository is called only after ownership authorization, checks 200/401/403/404 no-store
  responses, mixed 24-request overlap, browser cookie confidentiality and document navigation on
  Nitro node-server and local workerd. It does not qualify production authentication or tenant-aware
  caching.
- `pnpm test:server-component-dev`: the real Analog/Vite **dev** server and Chromium. Edits the
  fixture's `server-component-dev/*` files while `vite` runs (every byte restored) and proves: a
  server-owned edit regenerates the graph and replaces the JS realm with one document reload; a
  client island edit is not reloaded by Strata; a module that starts asserting server-only is
  refused live (import, `import()`, `?raw`, `?url`) with no canary in any response; invalid edits
  fail the client graph closed with the analyzer's diagnostic and recover when fixed. Its recovery
  checks use a bounded quiet-log boundary after browser recovery is observable and include a second
  invalid event-binding edit after recovery as a negative control. See the
  [CI recovery regression evidence](research/server-component-dev-recovery-ci.md).

- `pnpm test:server-component-package-consumer`: builds and `pnpm pack`s the private package, installs
  the tarball with `npm` into a real Analog app copied to an OS temp directory outside the workspace
  (`tests/server-component-package-consumer/fixture`), and proves tarball layout, export targets,
  dependency/peer closure, declarations under TypeScript 6.0.3 and 5.9.2, a Node production build
  (graph split, hidden source maps, SSR, protocol v1 and v2, typed structured input, browser hydration,
  keyboard interaction, document navigation), the server-only
  firewall (direct, dynamic, `?raw`) from the installed plugin, `vite` dev with one server-owned edit and
  a Cloudflare build on local workerd. Nothing is published; the package stays private.

- `pnpm test:full-stack-package-consumer`: packs `@strata-sc/core`, `@strata-sc/analog` and
  `@strata-sc/server-components`, installs the three tarballs with `npm` into one Analog app outside the
  workspace (`tests/full-stack-package-consumer/fixture`) and proves tarball/lock/single-core identity,
  declarations (TypeScript 6.0.3 and 5.9.2, `skipLibCheck: false`), a Strata controller API
  (routing, 404, request-scoped lifecycle, native route), a server-only `@ServerComponent()`, a hydrated
  island calling the API (one click, one request, one update), document navigation with
  `strataDocumentNavigationGuard`, graph/canary scans and the server-only firewall on Node and local
  workerd. It does not share Angular DI with the controller and is not production adoption. The
  separate SPEC-003 consumer-owned Angular DI experiment remains NO-GO on workerd because JIT
  code generation is blocked; its evidence and unqualified composition cases are recorded in
  [the lifecycle report](research/analog-di-cross-runtime-lifecycle.md).

- `pnpm test:full-stack-deployed-cloudflare`: the same external consumer built from the source-packed
  tarballs for Cloudflare Pages (preset, Worker/browser graph, canary scans, build-time firewall), then the
  URL-agnostic black-box verifier (controller API, SSR, hydrated island, document navigation and the
  navigation guard, public-surface confidentiality, 5/10/25 request smoke) against local workerd. This
  PR-safe rehearsal is NOT a deployment and prints `REAL DEPLOYMENT: NOT RUN`. The same command with
  `STRATA_FULLSTACK_DEPLOY=1` and the Cloudflare secrets is run only by the manually dispatched workflow
  `full-stack-deployed-cloudflare.yml` against the isolated `strata-fullstack-qualification` project
  (`STRATA_FULLSTACK_REQUIRE_DEPLOYED=1` fails anything but a GO deployment). Two dispatches so far, both
  NO-GO (see the deployment record). A third dispatch of the corrective branch passed
  ([run 38741663534](https://github.com/Andersseen/Strata/actions/runs/38741663534)). See
  [the report](research/full-stack-deployed-cloudflare.md).
- `pnpm test:full-stack-registry-consumer`: the same external consumer and verifier as
  `test:full-stack-package-consumer`, but `@strata-sc/core`, `analog` and `server-components` come from
  https://registry.npmjs.org at exact versions (`STRATA_REGISTRY_CORE_VERSION`, `..._ANALOG_VERSION`,
  `..._SERVER_COMPONENTS_VERSION`; default the manifests). It checks registry integrity, lock resolution,
  byte identity with the downloaded tarball, single copies and no workspace/`file:` substitution, then
  Node and local workerd. A version that is not on npm exits 3 (NOT AVAILABLE), a dist-tag or range exits 2.
  `pnpm test:full-stack-registry-deployed-cloudflare` is the registry variant of the deployed runner; the manual
  workflow takes `source=registry`. Manual/hosted only: it depends on the network and on already
  `pnpm test:release` also runs the release-state classifier, registry reader and publication-verification cases
  (empty-only Changesets, partial release, 404 vs registry errors, dependency mismatch, no-op publish); see
  [the report](research/release-pipeline-reliability.md).
  published versions. Pure selection and lock-verifier negative controls run in `pnpm test:release`.
  See [the report](research/full-stack-registry-qualification.md).
- `pnpm test:full-stack-registry-upgrade-rollback`: two published tuples installed from npm into two external
  consumers (A and B; `STRATA_UPGRADE_{A,B}_{CORE,ANALOG,SERVER_COMPONENTS}_VERSION`, default
  `server-components` 0.12.0 → 0.13.0 on `core` 0.2.2 / `analog` 0.12.0), each built independently with its own
  `STRATA_BUILD_ID`. Per runtime (`STRATA_UPGRADE_RUNTIMES`, default Node and local workerd): each release's full
  full-stack contract, the two-build edge (matched, both mismatches, sibling hosts, converging and
  non-converging recovery, an A → B → A tab with Back/Forward), negative controls, and a rollback that restarts
  A's byte-identical artifact. Exit 3 means a version is not on npm. Manual/scheduled only (`extended.yml`
  `registry` suite): network-dependent, and local workerd is not a deployment. Pair selection is unit tested in
  `pnpm test:release`. See [the report](research/full-stack-registry-upgrade-rollback.md).
- `pnpm test:full-stack-cloudflare-concurrency` is a read-only, bounded (at most 1500 requests per URL)
  controller concurrency diagnostic with correlation ids, response classification and fault-injection
  negative controls; set `STRATA_FULLSTACK_DEPLOYED_URL` to include an existing isolated-project deployment.
  It is not a release verdict. See [the report](research/full-stack-cloudflare-concurrency.md).

These cover one code shape. Items 5 and 6 of the strict bundle proof below (forbidden-import
fixtures with import-chain diagnostics, renamed/barrel/dynamic imports) are still open.

## HTTP and DI

The Analog registration integrity suite uses the locked H3 v1 router to assert same-method and
cross-method parameter ownership, controller/call order, boundary timing, router isolation and
preflight atomicity. Unsupported path syntax outside an owned API boundary retains Nitro behavior.
The 0.11.0 candidate report records real-router baseline outcomes and the separately qualified Node,
dev, workerd, packed-consumer and performance checks; those checks remain pending until actually run.

Unit tests establish path normalization, metadata ownership/immutability, allowed method shapes and
input/validation behavior. H3 integration must exercise actual HTTP semantics: method/path matching,
params, status/headers, repeated cookies, `Response`, supported streams, errors and cancellation.
Test native H3 routes beside controllers and document collision behavior.

`pnpm test:analog-streaming` ([evidence](research/analog-stream-lifecycle-v07.md)) drives the real fixture
(`@strata-sc/analog` `streamResponse()`, a real compiled Analog `serverFn`, native Nitro routes, the API
boundary and Angular SSR in one app) on the Node production server, the Vite dev server and local workerd. It
first classifies the transport with a native Nitro route that has no Strata code on the path, then asserts the
matching suite: incremental delivery with a deterministic barrier (the producer polls a flag another request
sets, never a shared promise, which workerd cancels), reader lifetime and exactly-once release, overlapping
streams, guard denial, interceptor replacement, HEAD, producer and cleanup failure, client disconnect and a
private canary. `STRATA_STREAMING_RUNTIMES=node,dev,workerd` selects runtimes. The packed consumers
(`test:package-consumer`, `test:analog-packed-di-consumer`, `test:full-stack-package-consumer`) stream from
installed tarballs; unit coverage is `packages/analog/src/stream-lifecycle.test.ts`.

`pnpm test:analog-headers` ([evidence](research/analog-header-validation-v09.md)) drives `validateHeaders` on the real fixture
(Node production, Vite dev, local workerd): transformed and async validation, missing/invalid headers, cleanup before
observation, a throwing validator as `failed`, 24 overlapping requests with distinct canaries, and unchanged native routes
and `serverFn`. `STRATA_HEADERS_RUNTIMES=node,dev,workerd` selects runtimes. Unit coverage is
`packages/analog/src/header-validation.test.ts`; the packed full-stack consumer type-checks it under strict TypeScript.

`pnpm test:analog-forms` ([evidence](research/analog-validated-forms-v010.md)) drives `readValidatedForm` on the real
fixture using Node production, Vite dev and local workerd. It covers a transformed URL-encoded order, repeated tags,
malformed percent and UTF-8 input, 1 MiB and 10,000-field limits, safe 400/413/415 responses, 24 overlapping requests,
cleanup-first observations, cleanup failure, native Nitro coexistence and no automatic validation on unrelated routes.
`STRATA_FORMS_RUNTIMES=node,dev,workerd` selects runtimes. Unit coverage stays in
`packages/analog/src/register-controllers.test.ts`; the packed-consumer qualification must compile and run the
installed tarball before release.

`pnpm test:analog-correlation` ([evidence](research/analog-request-correlation-v012.md)) drives the real fixture
on the Node production server, the Vite dev server and local workerd: one id shared by guard, interceptor,
factory, handler (across an `await`), cleanup and observer; 24 overlapping requests with distinct synthetic
identities; denial, rejected input, unexpected error and stream; no id in any response; canary absence; native
routes and `serverFn` unchanged. `STRATA_CORRELATION_RUNTIMES=node,dev,workerd` selects runtimes. The same probe
runs against the installed tarballs in `test:full-stack-package-consumer`, and
`pnpm test:analog-correlation-performance` compares enabled and disabled (relative, same machine). Unit coverage is
`packages/analog/src/request-correlation.test.ts`.

`pnpm test:analog-observability` ([evidence](research/analog-request-observability-v08.md)) drives the real
fixture with a consumer-owned structured logger on the Node production server, the Vite dev server and local
workerd, and verifies the observer's records through an unobserved route, independently of the HTTP response:
one observation per request, cleanup before it, unchanged client-visible status and body for an ordinary, an
expected-error, an unexpected and a streamed request, no private canary, native routes unobserved and the real
`serverFn` unchanged. `STRATA_OBSERVABILITY_RUNTIMES=node,dev,workerd` selects runtimes. Unit coverage is
`packages/analog/src/request-observation.test.ts`; `test:package-consumer` exercises the packed exports.

Use overlapping authenticated requests to expose accidental instance/global reuse. Verify request
services and provider disposal under success, validation/auth rejection, thrown/rejected handler,
aborted request and navigation cancellation. Identity checks must cover controller/SSR/serverFn
paths if a shared request is promised. Test injectors with provider overrides; mocks alone do not
qualify an Analog integration.

## Strict bundle proof

Every supported production build must generate an auditable browser/server module inventory. The
compiler must reject illegal browser-to-server imports before optimization; byte scanning alone
can miss renamed/minified code. Combine graph provenance with artifact inspection:

1. A server component depends on a marked service and an ORM-like transitive test module. Give each
   synthetic canaries and actually exercise the dependency in SSR so tree shaking cannot make an
   unused example pass. Use fake secrets, never production credentials.
2. Confirm the server graph includes the implementation and dependencies and its response reflects
   their execution. Confirm the browser graph excludes all three transitively, including renamed
   modules, shared barrels, dynamic imports and lazy chunks.
3. Inspect every emitted browser asset, publicly served source map, manifest and preload reference;
   inspect initial HTML, transfer state, component props/payloads and error responses for private
   canaries. Server artifacts must not be served under public asset URLs.
4. Confirm the interactive child exists in the client graph and responds to user input after
   hydration. Assert server-created DOM is reused and listeners run once, not merely that CSR
   recreated a clickable button.
5. Add deliberately forbidden direct, transitive, re-exported and dynamic imports to a browser
   entry. Each fixture must fail with a useful import-chain diagnostic. Test type-only imports
   separately; erased references must not be mistaken for runtime leaks.
6. Run a positive-control fixture that deliberately exposes a canary and confirm the leak detector
   fails. Missing inventories/output must fail the assertion, not produce an empty passing scan.

Run minified production builds as well as development checks. Repeat graph assertions after
framework/compiler upgrades and against the installed/published package path. Passing one code
shape is insufficient; nested components, aliases, barrel exports and code splitting need coverage.

## SSR, browser and navigation

Test a direct initial request with meaningful server HTML and no browser execution, then hydration
with interactive children, including an event before a deferred boundary hydrates. Cover ordinary
hydration, incremental triggers, nested `@defer`, nested boundaries and conventional Angular siblings.
Watch for console hydration errors, duplicated handlers and cross-request state.

For the chosen navigation strategy test links and programmatic transitions, deep links, forward/back,
query/parameter changes, redirects, abort/races, slow/failing responses, stale deployment IDs,
refresh, mixed CSR/server-component routes, focus and scroll. Document navigation must prove that
all server-component transitions obtain a new document. A payload strategy must prove cleanup,
authorization and a supported Angular attach/hydrate lifecycle. Test unsupported combinations fail
clearly rather than fetching server implementations.

Serialization tests enumerate accepted values and rejected functions/services/cycles, hostile HTML
strings, oversized input, missing boundary IDs and cross-version payloads. Security tests must cover
authorization on direct endpoints, cache partitioning, error redaction and origin/CSRF handling for
any state-changing operation. Server code exclusion does not make returned data automatically safe.

## Deployment, consumer and performance evidence

Local workerd tests cannot replace an actual Cloudflare deployment. Qualify the complete Analog
SSR/controller/component path on the selected Cloudflare shape and Node output. Capture exact
compatibility flags/date, bindings, build/preset versions and artifact digest; synthetic secrets
must remain unavailable to browser assets and responses. Exercise cold start, concurrent users,
cancellation and safe failures in the deployed runtime.

Pack/install checks must avoid workspace aliases. At RC, repeat against the published candidate:
types/exports, dependency ranges, README example, build output, source maps and registry contents.
An npm dry run does not prove installation works.

Compare native Analog, Strata controllers and Strata components on the same fixture and machine or
deployment class. Record JS bytes (raw/compressed), SSR response latency, memory, build overhead and
cold start. Agree justified regression budgets from measurements before M5; avoid arbitrary scores.

Only after controlled fixtures pass, run equivalent e2e and graph checks in ForgeCMS or the selected
real app. Record app/Strata revisions, deployment path, real use, observed objectives and rollback.
The consumer is evidence; its domain model must not become a Strata dependency.

## Evidence format

Each spec/report records baseline commit, exact versions/lockfile, commands, expected/actual result,
test names, artifact locations and limitations. A release record links CI runs and deployment
results for one candidate. Mark unavailable checks as **not run**, never passed. Required remote
checks can run in CI later but keep their gate open until their result exists.

The request-context isolation fixture additionally uses two distinct synthetic
private canaries and an identity allow-list. Its gate must prove parent, nested
child and server-only repository agreement across 24 overlapping requests in
both orders, fresh sequential contexts, invalid identity inputs, repository
failure/recovery, Node and local workerd. A rejected fixture identity must render
only the empty safe state; it must never select another actor's data.

The Analog 0.11.0 route-integrity candidate adds a real H3 v1 reproduction and startup benchmark to the
registration contract. Unit tests cover both registration orders, same and different methods, batches,
router isolation, static/parameter coexistence and atomic failed preflight. `pnpm test:analog-registration-performance`
measures 1/100/400 route registration; no request-time shape scan is added. Local Node/dev/workerd and packed
consumer evidence is in [the candidate report](research/analog-registration-integrity-v011.md). Hosted CI and
deployed qualification remain separate gates.

## Adoption recipe and extra browsers

`pnpm test:adoption-recipe` installs `examples/full-stack-recipe` from npm outside the workspace and verifies it
as documented (Extended `registry` suite). `pnpm test:adoption-paths` assembles the three adoption paths of
`examples/full-stack-recipe/paths/` (Controllers only, Server Components only, both) from the packed candidate
and checks that each installs only its own packages, type-checks, builds, renders and works in a browser (same
suite). `STRATA_ALL_BROWSERS=1 pnpm --filter @strata-sc/www exec playwright
test` adds Firefox, WebKit and mobile viewports; it is manual.
