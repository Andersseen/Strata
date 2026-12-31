# Compatibility policy

The full-stack authorization fixture's protected paths passed with the packed and exact published-registry tuples on Node, local workerd and Chromium. This adds no package support-matrix claim. See [the authorization report](archive/research/full-stack-authorization-isolation.md).

Policy date: 2026-09-17. There is **no production support matrix yet**. Distinguish manifest ranges,
locally exercised versions, researched candidates and qualified release combinations.

## Versioning, deprecation and migration policy (pre-1.0)

Written 2026-11-05 for 1.0 criterion #26 ([hardening report](archive/research/pre1-runtime-hardening.md)). It
governs the published packages `@strata-sc/core`, `@strata-sc/analog` and `@strata-sc/server-components`
until 1.0; `@strata-sc/h3` stays private. It is a release rule, not a support promise: every API is
still experimental.

**Version numbers (SemVer 0.x, owned by Changesets).**

- A **patch** (`0.y.Z`) never changes the public API inventory
  (`tools/package-consumer/public-api.json`), a documented behavior, a wire format or a peer range. It
  fixes a defect, with a regression that fails on the previous version (example: analog 0.12.1, keep-alive
  after 413).
- A **minor** (`0.Y.0`) may add API and, before 1.0, may also change or remove experimental API. Every
  such change names itself as breaking in its Changeset and in the CHANGELOG entry, with the migration
  steps below.
- No change is published without a Changeset; tooling-, test- and documentation-only work uses an empty
  Changeset and publishes nothing.
- Prereleases use Changesets pre mode and the `next` dist-tag; stable versions move `latest`, and `next`
  is never left behind `latest` ([ADR-005](adr/005-npm-dist-tag-channels.md)). Publishing happens only
  from the Release workflow after a successful `Verify` of the exact main SHA (issue #117).

**Deprecation.** A public export that will be removed or changed incompatibly is first marked
`@deprecated` in its declaration with the replacement, and listed in the CHANGELOG, in a release that
still contains it. Before 1.0 a removal may follow in the next minor; after 1.0 removal waits for the
next major. Security fixes may skip the deprecation step and say so.

**Migration requirements for a breaking minor.** The CHANGELOG entry carries the steps; the reviewed
public API inventory is updated in the same PR; the packed consumers pass with the new version; and when
the change touches the client boundary protocol, build identity or anything a deployed browser holds,
`pnpm test:server-component-deployment-skew` passes, which mixes documents and scripts of two builds.

**Declared ranges versus the qualified tuple.** Peer and engine ranges say what a package accepts; only
the frozen candidate below says what was qualified. A tuple outside the candidate is not supported even
if it installs. Strata does not promise arbitrary Angular, Analog, Nitro or TypeScript versions inside
a declared range: any Angular upgrade re-runs the graph and package-consumer qualifications (RISKS R21).

**Supported runtime shapes (all experimental).** Nitro `node-server` on Node 22 and the Nitro
`cloudflare-pages` preset (compatibility date 2026-09-21, no flags) for controllers, SSR and Server
Components with buffered responses. Not supported: consumer-owned Angular DI and Analog `serverFn` on
workerd (Angular JIT), streaming SSR, client-disconnect cancellation through the Nitro adapters,
incremental streamed delivery on Cloudflare Pages, Router activation into a Server Component subtree.
Native H3 routes remain the escape hatch and coexist with Strata routes on Nitro/H3 v1; the H3 v2
adapter is private (strict consumer types upstream-blocked).

**Server Component protocol guarantees.** Protocols v1 (flat primitives) and v2 (bounded structured
JSON) are experimental. Within one deployment, a payload the server writes is one the browser of the
same build accepts. Across deployments the only guarantee is fail-closed: with build identity, a
document and script of different builds are refused as a build mismatch (and, when opted in, recovered
by one bounded reload), never hydrated across versions. No wire compatibility between two minors is
promised before 1.0.

**Unexpected SSR render failures.** Native Analog answers them with HTTP 200 and an incomplete
document; an application that does not opt in keeps exactly that. From server-components 0.15.0 the
opt-in `@strata-sc/server-components/ssr` entry provides the contract over public Angular/Analog APIs
only: `provideStrataSsrFailureHandler(RESPONSE)` (an application-level `ErrorHandler` that marks the
per-request Analog `RESPONSE`) and `withStrataSsrFailureContract(render(...))`, which turns a marked or
rejected buffered render into a generic HTTP 500 (`no-store`) before the response is written
([report](archive/research/ssr-failure-contract.md)). Strata does not install it implicitly. Published tuples
that predate the entry (server-components ≤ 0.14.x, including the frozen candidate below) are
qualified with the equivalent consumer-owned recipe
(`tests/full-stack-package-consumer/recipes/ssr-failure-contract.ts`). Streaming SSR and
already-committed responses are not covered.

## RC5 support contract

`1.0.0-rc.5` was published on 2026-12-24 (`next` and `rc`; `latest` stays on 0.x). It keeps the contract reviewed for
`1.0.0-rc.4` and changes what the package changelogs list: Server Components build with Analog 3, body readers decode
split characters correctly and stop at 1 MiB by default, and [`/ssr` answers 404](#migration-ssr-after-100-rc4) when no
route matches.
Ids are stable; cite them instead of a table position.

### Packages and npm channels

| Package                        | Role                                                                   |
| ------------------------------ | ---------------------------------------------------------------------- |
| `@strata-sc/core`              | `@Controller` and HTTP method decorators (standard decorators)         |
| `@strata-sc/analog`            | Registers controllers on the Nitro router that Analog runs on          |
| `@strata-sc/server-components` | Server Components with explicit `[strataClient]` islands, document SSR |
| `@strata-sc/h3`                | **Private, not published.** H3 v2 adapter, blocked upstream (SPEC-002) |

The public packages are released together ([ADR-005](adr/005-npm-dist-tag-channels.md)):

| Channel      | Versions                                                  | Use it for                           |
| ------------ | --------------------------------------------------------- | ------------------------------------ |
| `latest`     | core `0.2.2`, analog `0.13.0`, server-components `0.17.0` | existing 0.x applications            |
| `next`, `rc` | all three at `1.0.0-rc.5`                                 | evaluating the 1.0 release candidate |

Install exact versions (`pnpm add -E`) and commit the lockfile. The contract covers all three packages at the same
`1.0.0-rc.N`; `@next` moves with every candidate, so a later install would mix or replace versions. A mix with any
other version, including a `0.x` line, is outside the contract.

### Framework versions

Exact versions, not a range. Two combinations that differ only in Analog: every test runs on 2.9.8, and the recipe of
[Getting started](GETTING-STARTED.md) installs 3.2.1.

| Component  | Version                                                                   |
| ---------- | ------------------------------------------------------------------------- |
| Node.js    | 22                                                                        |
| Angular    | 22.3.2 (`@angular/build` 22.3.0)                                          |
| Analog     | 3.2.1 (the recipe) or 2.9.8: platform, router, Angular and Nitro plugins  |
| Nitro, H3  | nitropack 2.14.0, h3 1.15.11                                              |
| Vite       | 8.4.1                                                                     |
| TypeScript | 6.0.3 or 5.9.2                                                            |
| Cloudflare | Wrangler 4.171.0, compatibility date `2026-09-21`, no compatibility flags |

The declared peer ranges (`@angular/*` `^22.1.7`, TypeScript `^5.9.0 || ^6.0.0`, Vite `>=8.3.0 <9`) are what npm
accepts, not a support claim: another version is unqualified (`NO-OTHER`). On **Analog 3**, from `1.0.0-rc.5`, the tests
cover the recipe (types, Node, local workerd, a browser) and a new `create-analog@latest` application on every change.
The failure, load and deployed runs below were made on Analog 2.

### Contract

| Term                      | RC5 contract                                                                                                                                                                                                     | Ids                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Decorators                | Explicit standard decorators with parentheses; legacy, bare or misapplied decorators are refused                                                                                                                 | `SC-API`                            |
| Routing and authorization | Application-owned; controller registration options and route paths are validated                                                                                                                                 | `SC-AUTHORIZATION`                  |
| Framework tuple           | Exact versions: Node 22, Angular 22.3.2 (`@angular/build` 22.3.0), Analog 3.2.1 or 2.9.8, Nitro 2.14.0, H3 1.15.11, Vite 8.4.1, Wrangler 4.171.0 (workerd 1.20261201.1), compatibility date 2026-09-21, no flags | `NO-OTHER`                          |
| Server-only code          | Confidential only when explicitly marked; the build refuses a marked module reached from the browser graph and prints the chain                                                                                  | `SC-CONFIDENTIALITY`, `NO-UNMARKED` |
| Hydration                 | Host-atomic: a host whose first change detection throws stays server markup and reports `commit-failed`                                                                                                          | `SC-ISLANDS`                        |
| Composition               | The supported shapes of the [composition matrix](#composition-matrix) only; nested boundaries and conditional-slot projection are refused                                                                        | `EX-DEFER`                          |
| SSR                       | Buffered rendering                                                                                                                                                                                               | `SC-SSR`, `NO-STREAMING-SSR`        |
| SSR failure protection    | Opt-in; enforced when configured (both halves, and no application `ErrorHandler` in the server config)                                                                                                           | `SC-SSR-FAILURE`                    |
| Navigation                | Document navigation                                                                                                                                                                                              | `SC-NAVIGATION`, `NO-SPA`           |
| Request cancellation      | General cancellation unsupported; a finite Node stream ends at the next `yield` after a disconnect                                                                                                               | `NO-DISCONNECT`                     |
| Streaming responses       | Finite bodies, experimental                                                                                                                                                                                      | `EX-STREAM`                         |

Persistent Node, a real application in production, Cloudflare cold start and memory, and a real TLS-terminating
proxy remain outside the evidence (accepted RC risks, [SPEC-004](archive/specs/004-first-release-candidate.md)).

### Supported for RC evaluation

| Id                   | Capability                                                                 | Evidence                                                                                                    |
| -------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `SC-NODE`            | Node 22 with Nitro `node-server`                                           | PRODUCTION PROCESS on hosted Linux; no persistent deployment                                                |
| `SC-PAGES`           | Cloudflare Pages preset, pinned compatibility settings                     | DEPLOYED, source-packed and published                                                                       |
| `SC-API`             | Standard decorators and the reviewed public API                            | installed declarations = runtime exports = inventory                                                        |
| `SC-CONTROLLER-CTOR` | Controllers with constructor parameters, built by a typed factory          | installed declarations, TypeScript 6.0 and 5.9; unit                                                        |
| `SC-REQUEST-URL`     | `request.url` path and query; origin trusted only with `publicOrigin`      | unit (Node HTTP/TLS), Node production, Vite dev, local workerd; DEPLOYED Pages, source-packed and published |
| `SC-SSR`             | Buffered Server Component SSR                                              | packed, published, deployed                                                                                 |
| `SC-SSR-FAILURE`     | Opt-in `/ssr` failure handling, the safe SSR configuration of this profile | packed, deployed; integration refusal on Node and local workerd                                             |
| `SC-NAVIGATION`      | Explicit document navigation                                               | Chromium, packed and deployed                                                                               |
| `SC-ISLANDS`         | Client islands: one and three per page, installed Angular library islands  | packed, Chromium, hydrated and replayed interaction                                                         |
| `SC-AUTHORIZATION`   | Application-owned authorization, request isolation                         | packed, multi-isolate, adversarial, deployed                                                                |
| `SC-CONFIDENTIALITY` | Graph confidentiality of **explicitly marked** code                        | tarballs, Node and workerd builds                                                                           |
| `SC-PROTOCOL`        | Serialization and boundary protocol v1/v2                                  | unchanged; `1`/`2` accepted as documented                                                                   |
| `SC-BUILD-IDENTITY`  | Build identity, and one bounded reload on deployment skew                  | deployed A/B on published tuples                                                                            |
| `SC-ROLLBACK`        | Release, retained-artifact rollback                                        | deployed A/B on published tuples                                                                            |

`SC-SSR-FAILURE` is required for the supported SSR profile: both halves, `withStrataSsrFailureContract` around the
real Angular render and `provideStrataSsrFailureHandler` in the server application configuration. Without
them a failed render can still answer HTTP 200.

**Dependencies the contract carries.** The build plugin reads `@angular/compiler` template-AST exports ([R21](RISKS.md))
and islands hydrate from the `ngh` annotation Angular writes. Both are why this is one exact tuple: another Angular
version is outside the contract until it is qualified.

**Request URL (S-1).** What `request.url` may be trusted for
([details](../packages/analog/README.md#request-url-what-requesturl-may-be-trusted-for)):

- **Deployment identity.** Only an origin set with the `publicOrigin` option of `registerControllers()` is the
  application's identity. It is the only origin a same-origin or CSRF check may compare with.
- **Routed target.** `request.url.pathname` and `request.url.search` are authoritative, with or without
  `publicOrigin`; the exact query string is kept.
- **Forwarding headers.** `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Forwarded-Port` and `Forwarded` are never
  trusted and never change `request.url`.
- **Transport origin.** Without `publicOrigin` the origin is what the runtime received (the runtime's URL, or on
  Node the checked `Host` header and the socket's TLS state). It describes the connection, not the deployment,
  and is no substitute for `publicOrigin`.
- **Fallback.** `http://strata.invalid` when no usable origin exists (for example a malformed `Host` on Node);
  path and query are kept, and it never displaces `publicOrigin`.

Qualified from the installed packages on Node, local workerd and **deployed Cloudflare Pages**, both
source-packed and from the published npm tuple: `publicOrigin` held against forwarded spoofs, a guard built on it
refused the transport origin, and forwarded headers sent by the client did not reach `request.url`
([evidence](archive/research/rc0-production-requalification.md#s-1-and-s-2-from-installed-packages)). **Not tested:** a
real TLS-terminating reverse proxy in front of Node. Behind one, the transport origin is the proxy's plain
`http://` hop, so set `publicOrigin`; the expected behavior there is unit evidence only.

**Separate injectors.** Controller Angular DI and SSR rendering do not share an injector, and a request's
controller scope is not visible to a Server Component. They are two runtimes that happen to use the same library.

### Experimental

| Id                 | Capability                         | Limitation                                                                       |
| ------------------ | ---------------------------------- | -------------------------------------------------------------------------------- |
| `EX-DEFER`         | `@defer` and hydration composition | the combinations in `pnpm test:server-component-defer` only; no real application |
| `EX-SERVERFN`      | Controller `serverFn` coexistence  | Node only                                                                        |
| `EX-STREAM`        | `streamResponse()`                 | finite bodies; no failure signal after a body fails; buffered on Pages           |
| `EX-OBSERVATION`   | Observation and correlation hooks  | not tracing or telemetry                                                         |
| `EX-CONTROLLER-DI` | Angular DI in controllers          | Node; not shared with SSR                                                        |

### Unsupported

| Id                 | Capability                                                                                     | Reason                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `NO-JIT-WORKERD`   | Angular JIT-dependent integrations on workerd, including Angular DI controllers and `serverFn` | upstream; fails safely                                          |
| `NO-STREAMING-SSR` | Streaming SSR                                                                                  | the `/ssr` contract covers buffered rendering only              |
| `NO-SPA`           | Server Components through SPA or Router subtree navigation                                     | document navigation only                                        |
| `NO-DISCONNECT`    | Client-disconnect cancellation                                                                 | no transport signal through the pinned adapters                 |
| `NO-H3-V2`         | `@strata-sc/h3` and its H3 v2 adapter                                                          | private; upstream strict-type blockers (SPEC-002)               |
| `NO-UNMARKED`      | Confidentiality of unmarked modules                                                            | ownership only; mark them `server-only`                         |
| `NO-DUPLICATES`    | Duplicated Strata or Angular installs                                                          | `/ssr` refuses incompatible ones; other entries are unqualified |
| `NO-FORWARDED`     | Request origin from `X-Forwarded-*` or `Forwarded`                                             | never trusted; set `publicOrigin`                               |
| `NO-PROXY`         | A TLS-terminating reverse proxy in front of Node                                               | local TLS rehearsal only; no real Caddy/nginx or deployed run   |
| `NO-OTHER`         | Other package compositions or framework versions, including another Angular inside `^22.1.7`   | not qualified                                                   |

### Upgrade and roll back

- **Upgrade:** change all three versions at once and deploy with a new `RELEASE_ID`; opt into
  `provideSkewRecovery({ reload: true })` for tabs on the previous build
  ([deployment compatibility](../packages/server-components/README.md#deployment-compatibility)).
- **Roll back:** redeploy the retained previous build and keep every retained release's hashed assets
  available ([Deploying on Node](DEPLOYMENT-NODE.md)). Never unpublish a version from npm.

### Troubleshooting

| Symptom                                                                                                  | Cause and fix                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It installs, but behaves differently from these docs                                                     | **Unsupported Angular.** npm accepts any `@angular/*` inside `^22.1.7`; only 22.3.2 is qualified. Pin every `@angular/*` to 22.3.2 (`@angular/build` to 22.3.0).                                                                                                                                                                                                                                     |
| `npm ls @strata-sc/core` shows two versions, or a `0.x` beside an RC                                     | **Wrong package tuple.** Install all three at the same exact version with `-E`. A mix of RC and `0.x` is outside the contract.                                                                                                                                                                                                                                                                       |
| Every SSR page answers 500 (phase `integration`) after adding a library                                  | **Duplicate installation.** `/ssr` refuses a `@strata-sc/server-components` copy ≤ 0.16 next to a newer one, and a library that loads its own second `@angular/core` (add it to `ssr.noExternal`). Deduplicate so `npm ls` shows one copy of each (`NO-DUPLICATES`).                                                                                                                                 |
| Every SSR request answers HTTP 500, or the server bootstrap is rejected                                  | **Missing SSR integration half.** A wrapper without `provideStrataSsrFailureHandler` fails every request; a provider without a compatible wrapper rejects the bootstrap. Register both ([guide, step 6](GETTING-STARTED.md#6-answer-errors-with-the-right-status)).                                                                                                                                  |
| A failed render answers HTTP 200 with an empty component                                                 | **Neither SSR half is registered.** That is Angular and Analog's buffered behaviour; add both halves ([guide, step 6](GETTING-STARTED.md#6-answer-errors-with-the-right-status)).                                                                                                                                                                                                                    |
| `vite build` fails naming a server-only module and the island that reaches it                            | **Server-only import violation.** An island's graph reaches a module marked `server-only` (directly, through an alias, a barrel or a package). Share only DTO types with islands; move the import to the Server Component.                                                                                                                                                                           |
| An island renders but never becomes interactive; `ErrorHandler` reports `StrataBoundaryError`            | **Hydration refusal.** Preflight refused that host (invalid or over-budget props, an unknown client reference). The whole host stays inert and its SSR DOM is kept; the error's `category` names the reason. Observe it with `provideStrataHydrationObserver`.                                                                                                                                       |
| `StrataBuildMismatchError` (`build-mismatch`), and the page reloads once                                 | **Build identity mismatch.** The document and the browser script come from different deployments. Expected during a rollout with `provideSkewRecovery({ reload: true })`; persistent mismatches mean old documents are cached or assets are not retained.                                                                                                                                            |
| A same-origin or CSRF check rejects real users, or accepts a spoofed host                                | **Incorrect `publicOrigin`.** Without it, `request.url.origin` describes the connection (behind a proxy, its plain `http://` hop). Set `publicOrigin` to the public origin and compare only with it ([guide, step 7](GETTING-STARTED.md#7-optional-add-an-http-controller)).                                                                                                                         |
| `TypeError: Cannot read properties of undefined (reading 'metadata')` when a controller class is defined | **Legacy decorators.** The controller was compiled with `experimentalDecorators: true`, so `@Controller` received no decorator context. Compile server code with standard decorators ([controller contracts](CONTROLLER-CONTRACTS.md#standard-decorators-and-type-checking)).                                                                                                                        |
| `@Get() can only decorate methods with a string name.` on an ordinary public method                      | **Legacy decorators**, as above: the method decorator received a property key instead of a context. The message is misleading in `1.0.0-rc.0`; the fix is the same.                                                                                                                                                                                                                                  |
| A controller using Angular DI or `serverFn` fails on Cloudflare Pages                                    | **Unsupported workerd JIT integration** (`NO-JIT-WORKERD`). It fails safely; use a plain TypeScript `controllerFactory` on workerd.                                                                                                                                                                                                                                                                  |
| A controller registered under `/api` answers 404, and the server log shows the path without `/api`       | **Analog's API middleware.** Without a `src/server/routes/api` directory, Analog strips the `/api` prefix and forwards the request, so `/api/users` is looked up as `/users` and the controller is never reached. Add a native route in that directory (the `health.get.ts` of [guide, step 7](GETTING-STARTED.md#7-optional-add-an-http-controller) is enough) so Nitro's own router serves `/api`. |
| `vite build` warns that no module imports `@strata-sc/server-components/ssr`                             | **The SSR failure contract is not imported.** The build read the imports of the SSR graph, nothing more. Register both halves ([guide, step 6](GETTING-STARTED.md#6-answer-errors-with-the-right-status)), or pass `ssrFailureContract: "ignore"` to the plugin to keep Angular and Analog's behaviour on purpose.                                                                                   |

## RC1 candidate (released as RC4)

**Published 2026-12-11 as `1.0.0-rc.4`.** The paragraphs below were written before publication and are kept as
the record; the [RC5 support contract](#rc5-support-contract) is current.

**RC4 candidate (2026-12-10, [record](archive/research/rc4-publication-recovery.md)).** `1.0.0-rc.4` (versioned by #235,
unpublished) contains every change listed in this section; the tuple below is unchanged and resolved exactly.
Until it is on npm, `1.0.0-rc.0` remains the only installable RC and its contract below applies.

**RC3 candidate (2026-12-09, [report](archive/research/rc3-final-performance-qualification.md)).** The proposed tuple below is frozen for `1.0.0-rc.3` as resolved
(`pnpm release:lanes`: the lockfile resolves `tools/release/rc-tuple.json` exactly); no dependency changed. The
benchmark adds an installed partial-compiled Angular library (`@strata-perf/widgets`, test-only) to every arm.

Not published, and not part of any contract until an RC contains it. `1.0.0-rc.0` and the RC0 contract below are
unchanged. Reports: [RC1 final product stabilization](archive/research/rc1-final-product-stabilization.md) and
[RC1 product and runtime excellence](archive/research/rc1-product-runtime-excellence.md).

### Proposed RC1 framework tuple

Read from the lockfile and the installed tools on 2026-12-08. It is a proposal: the frozen capture, Extended
and deployed qualification of an RC1 candidate have not run, so the RC0 tuple stays the only supported one.

| Component                        | RC0 tuple            | Proposed RC1 tuple                      |
| -------------------------------- | -------------------- | --------------------------------------- |
| Node                             | 22                   | 22 (measured on 22.23.1)                |
| pnpm (repository only)           | 10.30.1              | 10.30.1                                 |
| Angular, compiler, compiler-cli  | 22.2.7               | 22.3.2                                  |
| `@angular/build`                 | 22.2.7               | 22.3.0 (as resolved)                    |
| Angular CDK (sites only)         | not used by packages | 22.3.2                                  |
| Analog platform and Vite plugins | 2.9.7                | 2.9.8                                   |
| Analog router                    | 2.8.1                | 2.9.8                                   |
| Nitro                            | 2.13.6               | 2.14.0                                  |
| H3                               | 1.15.11              | 1.15.11                                 |
| Vite                             | 8.3.8                | 8.4.1                                   |
| Rolldown                         | 1.2.16               | 1.3.4 (`@angular/build` resolves 1.3.1) |
| TypeScript                       | 6.0.3 or 5.9.2       | 6.0.3 or 5.9.2                          |
| Wrangler                         | 4.161.0              | 4.171.0                                 |
| workerd                          | 1.20261110.1         | 1.20261201.1                            |
| Playwright                       | 1.65.0               | 1.65.2                                  |
| Compatibility date and flags     | 2026-09-21, none     | 2026-09-21, none                        |

The declared Angular range stays `^22.1.7` and remains an installation range, not a support claim. The
website alone sets `nodejs_compat`; no qualification fixture does.

### Composition matrix

Every row was exercised against a production build. "Browser" means a real browser on the built site
(`apps/www/e2e/demos.spec.ts`, `/demos/server-components/composition`); "build" means the analyzer's tests
(`projection.test.ts`, `package-template.test.ts`). Statuses: **supported**, **experimental** (works in the
listed shape, not promised), **refused** (build error), **upstream-blocked**.

| Shape                                                                         | Status           | Evidence                      |
| ----------------------------------------------------------------------------- | ---------------- | ----------------------------- |
| Signal inputs on an island, from server data                                  | supported        | browser                       |
| Signal outputs handled inside an island                                       | supported        | browser                       |
| An island's output bound in a server-owned template                           | refused          | build                         |
| Sibling islands; one island used several times                                | supported        | browser                       |
| A boundary inside `@if`, `@for` or `@switch`                                  | supported        | browser                       |
| Server-owned components nested to any depth                                   | supported        | browser                       |
| Server content projected through a server-owned component                     | supported        | browser                       |
| Static server content projected into an island's unconditional `<ng-content>` | experimental     | browser                       |
| Server content projected into an island's conditional slot                    | refused          | build                         |
| A boundary inside another boundary, directly or through forwarding wrappers   | refused          | build                         |
| Content projected into a package island whose template can be read            | experimental     | build                         |
| Content projected into a package island whose template cannot be read         | refused          | build                         |
| `@defer` in an island's own template                                          | supported        | `test:server-component-defer` |
| `@defer` hydrate triggers around an island                                    | experimental     | `test:server-component-defer` |
| `@defer`, event or two-way bindings in a server-owned template                | refused          | build                         |
| Server-owned subtree updated by SPA navigation                                | upstream-blocked | document navigation only      |

### Migrating from 1.0.0-rc.0 to the RC1 candidate

No public export was removed or renamed, and no wire format changed. Each item below is a correction that can
turn a build or a startup that used to pass into an error.

| You see                                                                         | Why                                                               | What to do                                                                    |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `StrataAnalogConfigurationError` for an unknown `registerControllers()` option  | A misspelled option (`guard`) used to register routes unguarded   | Fix the option name                                                           |
| A route path refused at registration                                            | `?`, `#`, whitespace, unnamed or repeated parameters are rejected | Correct the path                                                              |
| `TypeError` when a controller class is defined                                  | Legacy, bare (`@Get`) or misapplied decorators are refused        | Use standard decorators with parentheses; turn `experimentalDecorators` off   |
| Build error: boundary inside a boundary                                         | The inner island was never hydrated                               | Render it beside the outer island, or pass data as props                      |
| Build error: projection into a conditional slot or an unreadable package island | Removed content never came back                                   | Render the content from the island's own template, or pass data as props      |
| A host stays as server markup and the observer reports `commit-failed`          | An island's first change detection threw                          | Fix the error; the host no longer stays half-interactive                      |
| Build warning about the SSR failure contract                                    | The SSR graph has Server Components and never imports `/ssr`      | Opt in as the README shows, or set `ssrFailureContract: "ignore"` on purpose  |
| A stream's cleanups run earlier on Node                                         | A client disconnect now ends the body at the next `yield`         | Nothing, unless a producer relied on running to completion after a disconnect |

Framework versions: move every framework package to the proposed tuple in one step. `@analogjs/router` moves
from 2.8.1 to 2.9.8, the same line as the platform.

### Migrating to the next candidate (after the versioned, unpublished `1.0.0-rc.2`)

From the final audit closure ([report](archive/research/final-audit-closure-rc2.md)). These corrections apply only to an
application that opted in to the `/ssr` failure contract or builds with Analog.

| You see                                                                                   | Why                                                                                                                                                                                                            | What to do                                                                                                                                  |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Every server render answers 500 with `StrataSsrIntegrationError` ("another ErrorHandler") | An application `ErrorHandler` registered after `provideStrataSsrFailureHandler()` in the server config replaced it, so failed renders answered **HTTP 200** with an incomplete page in `1.0.0-rc.0` and 0.15.x | Keep your `ErrorHandler` in the browser config only, and receive server failures through `withStrataSsrFailureContract(render, { report })` |
| Build warning naming one missing half of the SSR failure contract                         | The SSR build imports the wrapper without the provider, or the reverse; every render is refused at runtime                                                                                                     | Add the missing half                                                                                                                        |
| The SSR failure contract warnings now appear in Analog builds                             | Analog 2.9.8's `build.rollupOptions.onwarn` drops every plugin warning; Strata now writes these through Vite's logger                                                                                          | Nothing new to do; act on the warning, or set `ssrFailureContract: "ignore"` on purpose                                                     |

## RC0 support contract

**Superseded by the [RC5 support contract](#rc5-support-contract)**, which now carries the capability tables
(`SC-*`, `EX-*`, `NO-*`). This section keeps what applied to `1.0.0-rc.0`.

Proposed 2026-11-06 and reviewed in #186 ([report](archive/research/rc0-production-qualification.md),
[SPEC-004](archive/specs/004-first-release-candidate.md)). Revised 2026-11-24 by the
[pre-RC0 consolidation](archive/research/pre-rc0-consolidation.md): the framework tuple moved, S-1 and S-2 are
resolved, and the unpublished RC0 entry was withdrawn. Aligned 2026-11-26 with the deployed evidence of the
[RC0 requalification](archive/research/rc0-production-requalification.md): S-1 on deployed Cloudflare Pages, and the
declared Angular range kept apart from the qualified version. Reviewed by the maintainer's merge of #207 for the
corrected candidate `97d4029`, and published as **`1.0.0-rc.0`** on 2026-11-27 (`next`; `latest` stays on 0.x;
[record](archive/research/rc0-published-qualification.md#publication-2026-11-27)). This narrows what an RC may
promise. Ids are stable; cite them instead of a table position.

**Strata tuple.** `@strata-sc/core`, `@strata-sc/analog` and `@strata-sc/server-components`, all at the same
`1.0.0-rc.N`. A mix with any other version, including a `0.x` line, is outside the contract.

**Framework tuple (the RC evaluation tuple).** Node 22; Angular 22.2.7; Analog 2.9.7 (router 2.8.1); Vite
8.3.8 (Rolldown 1.2.16); Nitro 2.13.6; H3 1.15.11; TypeScript 6.0.3 or 5.9.2; Wrangler 4.161.0 (workerd
1.20261110.1); compatibility date 2026-09-21, no flags; Chromium through Playwright 1.65.0. One exact tuple, not
a range. It replaces the tuple reviewed in #186 (Angular 22.2.3, Analog 2.7.2, Vite 8.3.0, Nitro 2.13.4,
Wrangler 4.135.0). The published 0.x baseline is qualified on it, hosted and deployed; the RC candidate's
hosted and deployed rows are taken on the commit that publishes this text.

**Angular: declared range, qualified version, supported tuple.** Three different things, and only the last is
a promise.

| What                          | Value                        | Meaning                                                                          |
| ----------------------------- | ---------------------------- | -------------------------------------------------------------------------------- |
| Declared installation range   | `@angular/*` `^22.1.7`       | what `@strata-sc/server-components` lets npm install; not a support claim        |
| Actually qualified version    | 22.2.7                       | the only Angular any fixture, frozen tree or deployed qualification runs         |
| Supported RC evaluation tuple | 22.2.7, with the tuple above | another Angular, even one npm accepts inside `^22.1.7`, is outside this contract |

**Development compatibility lane (2026-11-30).** The published `1.0.0-rc.0`, installed from npm and built
with Angular 22.3.0, passes the full registry consumer, and a real consumer passes its suites on it
([report](archive/research/real-application-production-readiness.md#angular-2230-compatibility)). That is compatibility
evidence for a later decision, not qualification: 22.3.0 has no frozen capture, Extended or deployed run, so it
stays outside this contract. Run the lane with `STRATA_COMPAT_ANGULAR=<version> pnpm test:full-stack-registry-consumer`.

The range is neither widened nor narrowed for the RC. Widening would claim versions nothing has run. Narrowing
(for example to `>=22.2.7 <22.3.0`) is a manifest change under `packages/`: it moves the candidate, so every
candidate-bound row would be taken again, and it cannot be made in the RC entry itself, because the release gate
lets the publishing commit differ from the authorized candidate only by what versioning writes. No technical
requirement for it has been demonstrated: no known defect ties Strata to 22.2.7, other versions are simply
unqualified.

### Migration: `/ssr` after 1.0.0-rc.4

`StrataSsrFailurePhase` gains `"not-found"`: no route matched the URL and nothing else failed. The answer is
404 instead of 500, and the default report does not log it. An exhaustive `switch` or a `Record` over the phases
must handle it, and a custom `report` now receives it.

### Migration: `/ssr` in server-components 0.17.0

0.17.0 changes the public types of the opt-in entry, and it changes behaviour.

| Change                                                                            | What to do                                                                                          |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `provideStrataSsrFailureHandler` returns `EnvironmentProviders`, not `Provider[]` | Register it in the server `ApplicationConfig`. It no longer spreads, and a component cannot host it |
| `StrataSsrFailurePhase` gains `"integration"`                                     | An exhaustive `switch` or a `Record` over the phases must handle it                                 |
| A wrapper without a connected provider fails every request with HTTP 500          | Register both halves. A provider without a compatible wrapper rejects the bootstrap                 |
| The inner render must be a real Angular render                                    | Do not wrap a cache of finished documents                                                           |

The recommended form is compiled in the installed consumer on TypeScript 6 and 5.9
(`tests/full-stack-package-consumer/fixture/src/check/ssr-migration.ts`). Duplicated copies are refused or
work only where [the matrix](archive/research/rc0-production-qualification.md#ssr-installation-integrity) says so:
two copies both at 0.16 or older cannot be detected, and an old wrapper beside a new provider that loads a
second Angular still answers HTTP 200.

## Frozen baseline (2026-11-25): `e04b7bb1180795f3`

Current. The published 0.x baseline after `@strata-sc/analog` 0.13.0 (S-1, S-2), captured from npm by the
[RC0 production requalification](archive/research/rc0-production-requalification.md#frozen-baseline) with
`STRATA_CANDIDATE_CAPTURE` and reproduced with `npm ci` (`pnpm test:full-stack-frozen-candidate`). It is the
`baseline` tuple of [SPEC-004](archive/specs/004-first-release-candidate.md) step 2; its hosted rows are taken on the
merge commit of that requalification.

| Field            | Value                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Strata           | core 0.2.2 `sha512-Xr6bMt7f…`, analog 0.13.0 `sha512-AI3Rioay…`, server-components 0.17.0 `sha512-SOrJTSac…` |
| Angular          | 22.2.7 (core, common, compiler, compiler-cli, platform-browser, platform-server, router, build)              |
| Analog           | platform, Angular Vite plugin and Nitro plugin 2.9.7; router 2.8.1                                           |
| Server and build | nitropack 2.13.6, h3 1.15.11, Vite 8.3.8, Rolldown 1.2.16, esbuild 0.27.7                                    |
| Language         | TypeScript 6.0.3 (consumer) and 5.9.2 (declaration consumer); rxjs 7.8.2, tslib 2.9.1, zod 4.6.7             |
| Cloudflare       | Wrangler 4.161.0, workerd 1.20261110.1, compatibility date 2026-09-21, no flags                              |
| Toolchain        | Node 22 (captured on 22.23.1), npm 10.9.8, Playwright 1.65.0 (Chromium 158.0.8127.18)                        |
| Trees            | consumer lock 832 packages, TypeScript 5.9 lock 86                                                           |
| Captured         | 2026-11-25 at `cf137c5`, fixture source digest `19d8e3e8…`                                                   |

**Request URL (S-1) on deployed Pages.** Verified from the installed packages on deployed Cloudflare Pages,
packed and registry, on the requalification branch (45698725389, 45699513690), and again for this published
tuple on `main` at `9a9a943` (registry, 45779695332, deployment `9cf0f7a2.strata-fullstack-qualification.pages.dev`).
A real TLS-terminating reverse proxy in front of Node is not covered
([requalification](archive/research/rc0-production-requalification.md#s-1-and-s-2-from-installed-packages)).

**Declared Angular peers versus the qualified Angular (reviewed 2026-11-25).** `@strata-sc/server-components`
0.17.0 declares `@angular/*` `^22.1.7`; only 22.2.7 is qualified, and nothing exercises 22.1.7 any more. The
range is left unchanged on the 0.x line: narrowing it is a package change that would need another publish and
another baseline, and widening it would claim untested versions. An installed Angular other than 22.2.7 is
outside the exact tuple even though npm accepts it. Decided 2026-11-26: the RC keeps `^22.1.7` too, and the
contract separates the declared range from the qualified version ([above](#rc0-support-contract)). Narrowing
could not be part of the RC entry anyway: the gate accepts only versioning between the candidate and the
publishing commit ([requalification](archive/research/rc0-production-requalification.md#angular-peer-range)).

The [pre-RC0 consolidation](archive/research/pre-rc0-consolidation.md) moved the fixtures to this framework tuple but
did not recapture: the 2026-11-24 text here said it had, which was wrong. Between `983f7131e39574e0` and this
capture the Strata change is analog 0.12.1 → 0.13.0; the framework change is the consolidated tuple. The
consumer lock shrank from 869 to 832 packages and the TypeScript 5.9 lock grew from 80 to 86, both from the
framework updates (no Strata package gained a dependency).

## Frozen release candidate (2026-11-07)

Historical since 2026-11-24 and superseded by `e04b7bb1180795f3` on 2026-11-25; kept in git at `d85a60c`: `983f7131e39574e0` (core 0.2.2 / analog 0.12.1 / **server-components 0.17.0**), the RC0 baseline: the published
`/ssr` installation-integrity protocol, imported from the installed `/ssr` entry, not a recipe. Captured from npm at
`3b497d9`, reproduced with `npm ci`; consumer lock 869 packages (Rollup 4.68.0 is the only transitive change), TS 5.9
lock 80, framework tuple and toolchain unchanged. Integrities: core `sha512-Xr6bMt7f…`, analog `sha512-0ytlP1rp…`,
server-components `sha512-SOrJTSac…`. Source-packed work is a separate candidate
([report](archive/research/rc0-production-qualification.md#update-rc0-release-train-2026-11-07)).

## Previous frozen candidate (2026-11-06)

Then current: `893a15145303f585` (core 0.2.2 / analog 0.12.1 / server-components 0.16.0), the first line with the real
`/ssr` export and the PR #175 graph hardening as published.

## Earlier frozen candidate (2026-11-05, recaptured)

Then current: `402f33e953f9a04b` (core 0.2.2 / **analog 0.12.1** / server-components 0.14.0), recaptured from
a passing fresh registry run and reproduced with `npm ci`; consumer lock 869 packages, TS 5.9 lock 80,
same toolchain as below ([report](archive/research/pre1-runtime-hardening.md)). The previous candidate,
kept as history below, used analog 0.12.0.

### Previous candidate

The exact qualified combination is now a committed, reproducible artifact, `tests/full-stack-candidate`
(id `318670103337b243`, [report](archive/research/m5-production-qualification.md)): Strata core 0.2.2 / analog 0.12.0 / server-components 0.14.0 with
their npm integrities, the complete consumer lock (869 packages) and the TypeScript 5.9 declaration lock, the
resolved framework tuple (as below, plus `@analogjs/vite-plugin-nitro` 2.9.6, Rolldown 1.2.0, workerd
1.20260918.1) and the toolchain (Node 22, Playwright 1.62.1, Wrangler 4.135.0, compatibility date 2026-09-21,
no flags). It is one exact tuple, not a support range. Manifest peer and engine ranges are **not** narrowed:
the lower Angular bound (22.1.7) is exercised by the performance fixture and 22.2.3 by the full-stack
fixture, so the evidence does not contradict `^22.1.7`, but it does not qualify the whole range either.

## Current tested tuple and evidence levels (2026-11-05)

This section is the current reconciliation; the sections below keep their historical record. It is
evidence for one exact tuple on synthetic fixtures, **not** a support range
([stabilization report](archive/research/m3-m4-contract-stabilization.md)).

**Published versions (npm, 2026-11-05):** `@strata-sc/core` 0.2.2, `@strata-sc/analog` 0.12.0,
`@strata-sc/server-components` 0.14.0 (`latest` and `next` agree). `@strata-sc/h3` is private and
unpublished. The pending Changeset makes `@strata-sc/analog` 0.12.1 (patch: an oversized validated
body no longer desynchronises a Node keep-alive connection); no public API changes.

**Manifest ranges (what the packages declare, not what is qualified):** every package `engines.node`
`>=22`. `@strata-sc/server-components` peers: `@angular/core`, `@angular/compiler`,
`@angular/common` (optional), `@angular/router` (optional) `^22.1.7`; `typescript` `^5.9.0 || ^6.0.0`;
`vite` `>=8.3.0 <9`. `@strata-sc/analog` declares no peer; it depends on `@strata-sc/core` (exact
version) and `@standard-schema/spec` 1.1.0. Nitro, H3 and Analog are not declared: they come from
the host application.

**Exact tested tuple (direct dependencies, pinned by the external fixtures):** Node 22.23.1 locally
(Node 22 on hosted runners); Angular 22.2.3 (core, compiler, common, platform-browser,
platform-server, router, compiler-cli) with `@angular/build` 22.1.8; Analog platform, router and
Angular Vite plugin 2.7.2; nitropack 2.13.4; h3 1.15.11; Vite 8.3.0; TypeScript 6.0.3 (declarations
also 5.9.2); Wrangler 4.135.0 with compatibility date 2026-09-21 and no `nodejs_compat`; Playwright
1.62.1 Chromium. Each external consumer is a fresh `npm install` without a lockfile, as a real
consumer would do, so **transitive** versions follow the registry on the day of the run and are
recorded per run, not pinned: on 2026-11-05 `@analogjs/vite-plugin-nitro` resolved 2.9.6 (2.9.5 on
2026-11-02) and Rolldown 1.2.0.

| Evidence level     | What it means here                                                                                                  | Current state                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest range     | What `package.json` accepts                                                                                         | Above. Broader than anything tested; not a claim.                                                                                                             |
| Exact tested tuple | The versions the fixtures pin, plus the recorded transitive set                                                     | Above, Node + local workerd.                                                                                                                                  |
| Packed consumer    | Branch tarballs installed outside the workspace, strict TS 6.0.3/5.9.2, Node production (+ workerd where supported) | Mandatory CI. Public API inventory (installed declarations = runtime = reviewed baseline) added 2026-11-05.                                                   |
| Published registry | The same consumers installing exact npm versions                                                                    | 2026-11-02 tuple (sc 0.13.0) qualified; Extended `registry` suite now runs the full-stack registry consumer weekly.                                           |
| Local workerd      | `wrangler pages dev` of the Cloudflare Pages preset                                                                 | Supported: controllers, SSR, Server Components, streaming lifecycle. **NO-GO**: consumer Angular DI and `serverFn` (Angular JIT `EvalError`), fails safely.   |
| Hosted CI          | GitHub-hosted `ubuntu-latest`, the `Verify` aggregate                                                               | Every PR. Extended (weekly/manual) could not start from PR #167 until this work repaired its workflow file.                                                   |
| Real deployment    | Isolated Cloudflare Pages projects, manual workflows                                                                | Server Components alone: narrow GO (2026-10-12). Full-stack fixture: one published-tuple GO (2026-11-02), earlier NO-GO runs kept. No Node server deployment. |
| Production support | A maintained, documented promise                                                                                    | **None.** No Strata package is production-supported; every API remains experimental before 1.0.                                                               |

**Experimental or unsupported, precisely:** the H3 v2 adapter (`@strata-sc/h3`, private, strict
consumer types upstream-blocked); consumer-owned Angular DI and Analog `serverFn` on workerd (NO-GO);
client-disconnect cancellation through the pinned Nitro adapters (no signal reaches Strata);
incremental streamed delivery on Cloudflare Pages (buffered); streaming SSR; Angular Router
activation into a Server Component subtree (document navigation only); arbitrary npm Angular packages
as islands (one package shape qualified); a module that does not itself assert `server-only` is not
protected by the firewall. The Vite plugin reads Angular template ASTs through `@angular/compiler`
exports (`parseTemplate`, `TmplAst*`, `CssSelector`), which Angular does not version as application
API: any Angular upgrade must re-run the graph and package-consumer qualifications (RISKS R21).

## Baseline and target selection

_Historical (2026-09-17, M1 target selection). Superseded for the current tuple by the section above;
kept as recorded._

| Layer           | Evidence today                                                                                                                     | Initial qualification policy                                                                                                                                                                                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node            | Manifests `>=22`; CI configured for 22; local tests on 22.23.0                                                                     | Initially qualify Node 22 at a concrete patch satisfying all consumer engines. Reassess maintained Node lines before RC; `>=22` is not a promise of every future major.                                                                                                    |
| H3              | Adapter range `^2.0.1-rc.1`, lock/consumer 2.0.1-rc.32; runtime passes, strict types blocked                                       | Initial standalone adapter baseline is the locked v2 RC. Pin exact test resolutions; no v1 claim. Resolve Analog mismatch at M2.                                                                                                                                           |
| Angular         | Fixture only: 22.1.7 (core/compiler/platform-server), `@angular/build` 22.1.8; no support claim                                    | First investigate a published Angular 22 tuple compatible with TS 6.0.3; verify exact compiler/SSR/core versions together. No support claim yet.                                                                                                                           |
| Analog          | Fixture only: platform and Angular Vite plugins 2.7.2, router 2.8.1; dev + `node-server` production measured                       | Pin a coherent released platform/router/Angular-plugin/Nitro-plugin set in M2. Verify required server-function APIs exist; mutable `main` is not a release.                                                                                                                |
| Nitro           | Fixture only: nitropack 2.13.4 on H3 1.15.11, as Analog resolves it                                                                | Test the version Analog actually resolves. Do not substitute Nitro 3 documentation or config without a migration experiment.                                                                                                                                               |
| TypeScript      | 6.0.3 in repository and isolated consumer; explicit libs omit `esnext.error`                                                       | M1 baseline 6.0.3; consumer compiler must satisfy Angular's exact peer constraints. No assumption that an Angular 21 app accepts it.                                                                                                                                       |
| Vite / Rolldown | Vite 8.3.0; workspace Rolldown 1.2.8, retained consumer 1.2.9                                                                      | Qualify dev and production builds on the pinned tuple; broad upstream peers do not validate transform order.                                                                                                                                                               |
| Cloudflare      | Analog controller HTTP contract passes on local Pages/workerd with Nitro cloudflare-pages; no deployment                           | Pin workerd/Wrangler, compatibility date, flags and Nitro preset. Local workerd HTTP evidence does not qualify a deployment. `Request.signal` is available in native Workers only with `enable_request_signal`, but the pinned Nitro adapter does not expose it to Strata. |
| Browser         | Chromium via Playwright 1.62.1 on Node and local workerd for the locked Angular 22.2.3 fixture tuple; no production browser policy | Record the exact browser binary/version and adopt the selected Angular version's browser policy in M4/M5. Local Chromium fixture checks do not establish a supported browser matrix.                                                                                       |

The 0.11.0 Server Components candidate introduces per-host browser budgets of 128 owned boundaries
and 1 MiB aggregate serialized payload UTF-8. They do not alter protocol v1/v2 or server writer
limits. These candidate limits are not yet qualified across the compatibility matrix; see the
[hydration budget evidence](archive/research/server-component-hydration-budgets-v011.md).

The 0.12.0 candidate widens `provideClientReferences` additively: entries may be component types
(unchanged) or `{ type, expectedSelector }`. Hand-written arrays of types keep working, with the
runtime checks that need no descriptor (component metadata present, no selector conflict). It uses
only public Angular `reflectComponentType`; see the
[reference integrity report](archive/research/server-component-reference-integrity-v012.md).

The installed-island qualification slice (feature branch) exercises one private, partial-compiled Angular
library (two versions) installed from npm tarballs on the existing tuple (Angular 22.2.3, Vite 8.3.0, TypeScript
6.0.3, Nitro Node and local workerd). It qualifies only that package shape (standalone components with public
inputs from an APF FESM entry with partial declarations, registered explicitly) and adds no peer range. An
arbitrary npm Angular component is not claimed as supported. See the [installed-island report](archive/research/server-component-installed-island-qualification.md).

The 0.13.0 test-only follow-up (with an empty Changeset and no version bump) exercises one actual browser `reference` refusal (an unregistered
boundary selector) on Node and local workerd, plus the existing packed consumer. It makes no new
Angular, Vite, browser or deployment support claim. Descriptor negatives and installed-package
reference conflicts remain unqualified; see the
[browser integrity report](archive/research/server-component-browser-integrity-v014.md).

Upstream constraints and source links are in [RESEARCH](archive/RESEARCH.md). A supported tuple must include
all these layers together, the Strata candidate digest and the fixture lockfile. Individual compatible
ranges do not establish that their cross-product is supported.

The Analog 0.10.0 candidate adds `readValidatedForm()` without changing the dependency tuple or adding a
runtime peer. Its local Node production, Vite dev and local workerd checks use the locked Analog 2.7.2 /
Nitro 2.13.4 / H3 1.15.11 tuple and Wrangler 4.135.0. This remains fixture evidence, not a production
support matrix or a deployed Cloudflare claim; the packed npm consumer passes, while hosted CI is pending
([report](archive/research/analog-validated-forms-v010.md)).

Server Component boundary protocol v1 and v2 remain experimental, even when the package manifest
supports the listed Angular, TypeScript and Vite peer ranges. V1 carries flat primitives; v2 carries
bounded nested JSON data. The documented Node and local workerd rehearsals are evidence for those
specific fixture tuples, not a production support matrix or a 1.0 guarantee.

The 0.10.0 candidate's optional host observation provider adds no peer range. Its event is browser-side
and uses the application's Angular injector. Qualification remains tied to the lockfile tuple and the
specific Node, Analog dev, local workerd, and packed-consumer evidence in the
[observation report](archive/research/server-component-hydration-observability-v010.md); it does not establish
a broader compatibility matrix.

External Angular package islands add no new peer range. The fixture is intended to use the actual
locked tuple (core/compiler 22.1.7, common 22.2.3, platform-browser 22.2.3, platform-server 22.2.2,
router 22.2.2, Analog Router 2.8.1, Vite 8.3.0 and TypeScript 6.0.3, with a 5.9.2 declaration
check). The independent library partial compile succeeded locally, but the isolated npm install
failed before AOT linking; package-island support is therefore **not qualified** yet. See the
[package-island report](archive/research/server-component-package-islands.md).

_Update (2026-10-22):_ the sentence above records the first, failed install attempt. The installed-package
shape was later qualified by the packed consumer (independently partial-compiled library, AOT linking in the
Node and workerd builds, SSR and hydration), shipped in 0.4.0 and has gated every pull request since. It
remains bounded to that package shape.

Server-only module resolution (0.6 candidate) adds no peer range. It reads Vite's resolved
`resolve.alias` (Vite >= 8.3.0, the existing peer) and parses the app's tsconfig with the
`typescript` peer (5.9 or 6.x, `ts.resolveModuleName` in bundler mode); it does not touch Angular
private APIs. The packed consumer checks the declarations under TypeScript 6.0.3 and 5.9.2 with
`strict` and `skipLibCheck: false`. See [the report](archive/research/server-component-graph-security-v06.md).
The dependency-optimizer firewall (0.9) relies on `optimizeDeps.rolldownOptions.plugins` and Vite's public dev error
middleware chain, verified on Vite 8.3.0 with Rolldown 1.2.8 ([report](archive/research/server-component-optimized-dependency-firewall-v09.md)).

The optional `@strata-sc/server-components/navigation` entry adds no new peer range: it uses the
public `Router`, `UrlSerializer`, `ActivatedRoute`, `Location` and `DOCUMENT` APIs of the same
`@angular/router`/`@angular/common` tuple. It is Angular partial-compiled and linked by Analog's
build optimizer; the Vite plugin pre-bundles it for `vite` dev when the app resolves
`@angular/router`. It assumes a path-based location strategy (a hash strategy cannot render
Server Components); an absolute `APP_BASE_HREF` on another origin is rejected. See the
[document-navigation report](archive/research/server-component-document-navigation-v04.md).

The optional `@strata-sc/server-components/ssr` entry adds no new peer range: it imports only
`@angular/core` (`ErrorHandler`, `inject`) and receives the host's response token from the
application, so it has no Analog, Nitro or H3 dependency. It is qualified with Analog 2.7.2's buffered
`render()` on Nitro `node-server` and local workerd (Cloudflare Pages preset); `renderStream` is
unsupported. See the [SSR failure contract report](archive/research/ssr-failure-contract.md).

## Current M1 consumer contract: experimental and blocked

[SPEC-001](archive/specs/001-packed-consumer-compilation.md) proves the external package/runtime path,
not a clean strict type contract. Its TypeScript 6.0.3 / NodeNext / ES2023 consumer, with libs
`ES2023`, `DOM`, `DOM.Iterable`, `esnext.decorators` and Node types, fails in H3 rc.32 declarations.
Workspace `skipLibCheck: true` is not the consumer policy; the installed-package gate must check
all reachable declarations without suppression.

The [current review](archive/research/h3-consumer-type-compatibility.md) verified that H3 npm `latest` is
still rc.32 and no later inspected code change fixes this. TypeScript npm `latest` is 7.0.2, but
Strata remains on 6.0.3: upgrading the compiler is not an established remedy.

- Adding `esnext.error` removes the H3 override error in a measured TS 6.0.3 probe, but does not
  resolve crossws. It is an eligible **new experimental lib requirement**, not an accepted change
  to the original SPEC-001 result. It supplies ambient types, not Node runtime implementation.
- H3's optional crossws peer leaks into the mandatory root declaration graph. crossws 0.4.12 in
  turn exposes platform adapter types. Neither declaring a peer nor adding a consumer devDependency
  proves that the graph is closed. Do not impose Bun/Workers ambient environments on a Node GET
  consumer to call it qualified.
- [SPEC-002](archive/specs/002-h3-consumer-type-closure.md) fixes the candidate versions and go/no-go rules.
  It may qualify an explicit temporary consumer recipe; it does not change shipped peer/dependency
  policy. No clean recipe means an upstream reproduction and continued M1 blocking, not M2 work.
- **SPEC-002 executed: measured no-go.** Declaring `crossws@0.4.12` as an explicit dependency (case C)
  does not close the graph — crossws's own root declarations unconditionally import `bun` and
  `cloudflare:workers`/`@cloudflare/workers-types` from internal chunk files, regardless of whether the
  HTTP-only consumer ever touches WebSockets. Installing Bun/Workers type providers without activating
  them (case D-node-only) still fails, because crossws's `"bun"` import is resolved by ordinary module
  resolution, not by TypeScript's `types` filtering. Activating those providers (case D-full-providers)
  is disqualified by policy for a Node-only consumer regardless of outcome, and independently produces
  125 diagnostics from `@cloudflare/workers-types` redeclaring DOM/Node globals. See
  [measured evidence](archive/research/consumer-type-closure.md) and
  [SPEC-002's implementation result](archive/specs/002-h3-consumer-type-closure.md#implementation-result).
- Pin and report actual consumer transitive versions. SPEC-001's workspace Rolldown value does
  not establish its isolated consumer version. Clean-checkout CI must reach the qualification step.

A compatibility claim needs **both** zero strict consumer diagnostics and successful runtime output
on the same measured tuple. Do not patch dependency declarations, add ambient stubs, cast away the
H3 boundary or set `skipLibCheck` to satisfy that claim. A release upgrade or declaration repair
must be independently qualified before changing this temporary blocked disposition.

## H3 transition

[ADR-002](adr/002-core-and-h3-target.md) preserves the existing v2 experiment. The adapter encapsulates
version-sensitive routing, events, response/error mapping and any bridge; core remains independent.

M2 must compare a dedicated v1 execution path, a tested Web Request/Response bridge and a supported
upstream runtime upgrade. Explicitly test repeated headers/cookies, streaming if supported (the 0.7.0 evidence qualifies the Nitro 2 /
H3 v1 Node and local-workerd behaviour of `streamResponse()` only; H3 v2 is not covered), status,
base paths, context ownership, abort and error behavior. Never cast an H3 v1 app/event into v2 types.

Support more than one major only if a real consumer needs it and each path has its own CI fixtures,
documented API boundary, maintained dependency floor and accountable maintenance. Otherwise choose
one qualified integration target and document its limits. Reject duplicate runtime packages or
peer conflicts rather than hiding them behind overrides. An override is an experiment, not support.

No new API range may be claimed merely because pnpm resolves it. Review advisories and upstream
release notes before selecting each exact candidate, particularly prereleases; the existing wide RC
range is not a security or compatibility certification. Production eligibility of an upstream
prerelease requires an explicit release decision and full evidence, never automatic promotion.

## HTTP routing boundary assumptions

The `apiBoundary` option of `@strata-sc/analog` depends on four behaviours of the pinned H3 v1 router
that Nitro 2.13.4 mounts (h3 1.15.11, radix3 1.1.2): a handler registered without a method serves every method; a request that finds a
route without a handler for its method falls through to the next less specific route that has one;
`/<prefix>/**` does not match `<prefix>` itself; and the router does not backtrack out of a static
branch. The first two are required; the last two are tolerated either way, so a router upgrade must be
re-qualified rather than assumed. Strata declares no H3 or Nitro type and adds no dependency for this.
The H3 v2 transition is not qualified for the boundary. See the [qualification report](archive/research/analog-http-routing-v06.md).

## Request observation assumptions

`onRequestSettled` needs no Nitro or H3 type and adds no dependency. It relies on `globalThis.performance.now()`
(Node and workerd) and on the existing `streamResponse()` ownership: a stream is reported only when its body
completes, fails or is cancelled, and the pinned Nitro 2.13.4 / h3 1.15.11 adapters do not deliver client
disconnect to the body. Cloudflare Workers advance the clock only across I/O. Qualified on the tuple of the
[report](archive/research/analog-request-observability-v08.md) (Nitro Node, Vite dev, local workerd; not a deployed Pages
project).

## Request correlation assumptions

`requestCorrelation` uses `globalThis.crypto.randomUUID()`, present on the pinned Node and workerd runtimes, and
adds no dependency or Nitro/H3 type. It is request-local (no `AsyncLocalStorage`). Qualified on the tuple of the
[report](archive/research/analog-request-correlation-v012.md) (Nitro Node, Vite dev, local workerd, packed consumer with
TypeScript 6.0.3 and 5.9.2); not a deployed Pages project. `serverFn` on workerd stays NO-GO (Angular JIT).

`validateHeaders` (0.9 candidate) reads the same normalized `Headers` on Nitro Node, Vite dev and local workerd: lowercase
names, duplicates combined with `", "`. Qualified locally on that tuple, not on a deployed Pages project
([report](archive/research/analog-header-validation-v09.md)).

## Installed-package server-only contract (Server Components, next minor)

What a browser graph refuses, by how the module is classified
([report](archive/research/installed-package-graph-hardening.md)):

| Case                                                                       | Contract                                                                                                                            |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Explicitly marked module (plain side-effect import of the assertion)       | Refused in every browser graph: import, `import()`, `@defer`, query, worker, `new URL()`                                            |
| Package entry re-exporting one (`export *`, named, namespace, chained)     | Refused at the entry, whichever export is selected, through Vite's client resolution; across packages and `#imports` too            |
| Unrelated safe subpath, or the `browser` condition of a conditional export | Allowed: an entry is judged, never a package                                                                                        |
| Type-only re-export, `export { type T } from`                              | Allowed: it loads nothing                                                                                                           |
| Unmarked package code                                                      | **Not classified.** Reachable and shippable, including under `?raw`; the firewall reads assertions, not source semantics            |
| Marker written as `require()` or `import {} from`                          | Refused when loaded as a module; **not recognized under a query**                                                                   |
| Package export the consumer never imports                                  | Not exercised and not analyzed: the walk starts only from what a browser graph reaches                                              |
| Editing `node_modules` in place                                            | Unsupported. The directly imported entry is re-read; a module behind an ordinary import stays stale until `--force` or a cold cache |

Behavior change: a build that shipped a marked module through a query, `new URL()` or a worker now
fails. There is no new option or export. `createIdResolver` (public in Vite) and `worker.plugins` are
the seams used; the peer range stays `vite >=8.3.0 <9`.

## Deployment skew (Server Components 0.8)

The build identity depends only on Vite `define` reaching every environment of one `vite build` and on the
runtime being bundled into the SSR graph (`ssr.noExternal`, already required). Qualified on the packed
consumer tuple Angular 22.2.3, Analog 2.7.2, Nitro 2.13.4, Vite 8.3.0, TypeScript 6.0.3, Wrangler 4.135.0
(Nitro Node and local workerd). Split builds must pass the same value to every part. A deployed Cloudflare
Pages run and CDN cache semantics are not qualified. See the
[report](archive/research/server-component-deployment-skew-v08.md).

## Published-registry tuple (2026-11-02)

Qualified from npm at exact versions on the synthetic full-stack fixture: `@strata-sc/core` 0.2.2,
`@strata-sc/analog` 0.12.0, `@strata-sc/server-components` 0.13.0 with Angular 22.2.3, Analog platform 2.7.2,
Nitro plugin 2.9.5 (nitropack 2.13.4), Vite 8.3.0, TypeScript 6.0.3 and 5.9.2 (declarations), Wrangler 4.135.0,
Node 22: Nitro Node, local workerd and one isolated Cloudflare Pages deployment. This is an
exact tuple, not a range or support matrix. Other versions are qualified by setting
`STRATA_REGISTRY_*_VERSION`; an unpublished version is reported NOT AVAILABLE. See the
[report](archive/research/full-stack-registry-qualification.md).

Version transition (2026-11-02): moving between the published `@strata-sc/server-components` 0.12.0 and 0.13.0
(with `core` 0.2.2 and `analog` 0.12.0, same Angular/Analog/Nitro/Vite/TypeScript/Wrangler tuple) and back is
qualified locally on Node and workerd, including documents and scripts of different releases meeting in the
browser. It is one pair that differs by three files, not a compatibility range, and no real deployment was
exercised ([report](archive/research/full-stack-registry-upgrade-rollback.md)).

## Deployment scope

Required qualification targets are a supported Node server and Cloudflare Workers execution through
the selected Analog/Nitro deployment path. The experiment must distinguish standalone module Worker
from Pages Functions/advanced Worker output; a Pages deployment does not also certify a standalone
Worker preset. Record the chosen shape prominently and validate a standalone Worker path if it is
claimed. At least one actual Cloudflare deployment of the complete SSR/component path is mandatory.

Netlify/Vercel serverless and static prerender output are relevant Analog deployment shapes but not
additional initial support promises. Static output alone cannot demonstrate request-scoped server
services. Node-only libraries in application services must be identified and excluded from edge
examples; dependencies cannot use `nodejs_compat` as an untested portability claim.

## Release and maintenance rules

Before 1.0, experimental breaking changes need a Changeset when package behavior changes, an
explicit migration note and updated fixtures. Mark experimental APIs in documentation. A passing
spike does not freeze a public contract.

**Stable 1.0 is derived from the last published RC, never from the workspace**
([SPEC-006](archive/specs/006-stable-artifact-equivalence.md)). Before a stable version is published, Release compares
its build inputs with the commit of the candidate npm's `next` tag names, and its tarballs with the ones npm serves.
Only versions, `@strata-sc/*` pins, `devDependencies` and changelogs may differ. Anything else needs a new candidate.

For 1.0, publish tested peer/engine ranges, one minimal qualified tuple per runtime and any tested
range endpoints. A version outside them is unqualified, not implicitly supported. Run the matrix
on relevant PRs and dependency updates, and retain frozen-lockfile candidate checks. Add further
majors only with demonstrated demand and CI capacity.

After 1.0, use SemVer: removal or incompatible behavior/support changes require a major release;
deprecations include migration guidance. Security fixes may narrow unsafe dependency versions,
with a documented impact and replacement tuple. Maintainers own support-window announcements and
must revalidate when frameworks retire a supported line. Do not promise a support duration without
the ability to maintain it.

The production compilation contract (0.7 candidate) adds no peer range and uses only public Vite/Rollup
hooks (`buildStart`, `buildEnd`, `closeBundle`, and an `order: "post"` `transform`) and the `typescript` peer
for a structural check; it does not touch Angular or Analog private APIs. The barrier mitigates how Analog 2.7.2
shares one Angular plugin between concurrently built environments; another Analog version must be re-qualified
(the packed consumer's adversarial schedule is the control). Node and local workerd are held to the same
contract; JIT-mode production builds are outside it. See
[the report](archive/research/server-component-ssr-integrity-v07.md).

# Analog 0.11.0 route registration candidate

The candidate rejects Strata-owned routes whose normalized final paths share a supported static/named-parameter
shape but differ in template, regardless of method. Nitro 2.13.4 / H3 1.15.11 reuses parameter-name metadata
across methods, so `GET /x/:id` and `POST /x/:slug` are ambiguous too. Identical templates across methods,
static routes beside parameter routes, and unsupported Nitro patterns outside `apiBoundary` remain allowed.
Native Nitro routes are not discoverable by Strata and remain outside this guarantee; consumers can declare
native route metadata to `apiBoundary` where its contract applies. See the
[registration integrity evidence](archive/research/analog-registration-integrity-v011.md).
