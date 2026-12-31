---
title: "Compatibility"
description: "What Strata supports today, and the versioning rules before 1.0."
group: "Start here"
order: 3
---

<!-- Generated from docs/COMPATIBILITY.md by apps/www/scripts/public-docs.ts. Do not edit. -->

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

The public packages are released together ([ADR-005](https://github.com/Andersseen/Strata/blob/main/docs/adr/005-npm-dist-tag-channels.md)):

| Channel      | Versions                                                  | Use it for                           |
| ------------ | --------------------------------------------------------- | ------------------------------------ |
| `latest`     | core `0.2.2`, analog `0.13.0`, server-components `0.17.0` | existing 0.x applications            |
| `next`, `rc` | all three at `1.0.0-rc.5`                                 | evaluating the 1.0 release candidate |

Install exact versions (`pnpm add -E`) and commit the lockfile. The contract covers all three packages at the same
`1.0.0-rc.N`; `@next` moves with every candidate, so a later install would mix or replace versions. A mix with any
other version, including a `0.x` line, is outside the contract.

### Framework versions

Exact versions, not a range. Two combinations that differ only in Analog: every test runs on 2.9.8, and the recipe of
[Getting started](/docs/getting-started) installs 3.2.1.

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
proxy remain outside the evidence (accepted RC risks, [SPEC-004](https://github.com/Andersseen/Strata/blob/main/docs/archive/specs/004-first-release-candidate.md)).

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

**Dependencies the contract carries.** The build plugin reads `@angular/compiler` template-AST exports ([R21](https://github.com/Andersseen/Strata/blob/main/docs/RISKS.md))
and islands hydrate from the `ngh` annotation Angular writes. Both are why this is one exact tuple: another Angular
version is outside the contract until it is qualified.

**Request URL (S-1).** What `request.url` may be trusted for
([details](/docs/packages/analog#request-url-what-requesturl-may-be-trusted-for)):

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
([evidence](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/rc0-production-requalification.md#s-1-and-s-2-from-installed-packages)). **Not tested:** a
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
  ([deployment compatibility](/docs/packages/server-components#deployment-compatibility)).
- **Roll back:** redeploy the retained previous build and keep every retained release's hashed assets
  available ([Deploying on Node](/docs/deployment-node)). Never unpublish a version from npm.

### Troubleshooting

| Symptom                                                                                                  | Cause and fix                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It installs, but behaves differently from these docs                                                     | **Unsupported Angular.** npm accepts any `@angular/*` inside `^22.1.7`; only 22.3.2 is qualified. Pin every `@angular/*` to 22.3.2 (`@angular/build` to 22.3.0).                                                                                                                                                                                                                                     |
| `npm ls @strata-sc/core` shows two versions, or a `0.x` beside an RC                                     | **Wrong package tuple.** Install all three at the same exact version with `-E`. A mix of RC and `0.x` is outside the contract.                                                                                                                                                                                                                                                                       |
| Every SSR page answers 500 (phase `integration`) after adding a library                                  | **Duplicate installation.** `/ssr` refuses a `@strata-sc/server-components` copy ≤ 0.16 next to a newer one, and a library that loads its own second `@angular/core` (add it to `ssr.noExternal`). Deduplicate so `npm ls` shows one copy of each (`NO-DUPLICATES`).                                                                                                                                 |
| Every SSR request answers HTTP 500, or the server bootstrap is rejected                                  | **Missing SSR integration half.** A wrapper without `provideStrataSsrFailureHandler` fails every request; a provider without a compatible wrapper rejects the bootstrap. Register both ([guide, step 6](/docs/getting-started#6-answer-errors-with-the-right-status)).                                                                                                                                  |
| A failed render answers HTTP 200 with an empty component                                                 | **Neither SSR half is registered.** That is Angular and Analog's buffered behaviour; add both halves ([guide, step 6](/docs/getting-started#6-answer-errors-with-the-right-status)).                                                                                                                                                                                                                    |
| `vite build` fails naming a server-only module and the island that reaches it                            | **Server-only import violation.** An island's graph reaches a module marked `server-only` (directly, through an alias, a barrel or a package). Share only DTO types with islands; move the import to the Server Component.                                                                                                                                                                           |
| An island renders but never becomes interactive; `ErrorHandler` reports `StrataBoundaryError`            | **Hydration refusal.** Preflight refused that host (invalid or over-budget props, an unknown client reference). The whole host stays inert and its SSR DOM is kept; the error's `category` names the reason. Observe it with `provideStrataHydrationObserver`.                                                                                                                                       |
| `StrataBuildMismatchError` (`build-mismatch`), and the page reloads once                                 | **Build identity mismatch.** The document and the browser script come from different deployments. Expected during a rollout with `provideSkewRecovery({ reload: true })`; persistent mismatches mean old documents are cached or assets are not retained.                                                                                                                                            |
| A same-origin or CSRF check rejects real users, or accepts a spoofed host                                | **Incorrect `publicOrigin`.** Without it, `request.url.origin` describes the connection (behind a proxy, its plain `http://` hop). Set `publicOrigin` to the public origin and compare only with it ([guide, step 7](/docs/getting-started#7-optional-add-an-http-controller)).                                                                                                                         |
| `TypeError: Cannot read properties of undefined (reading 'metadata')` when a controller class is defined | **Legacy decorators.** The controller was compiled with `experimentalDecorators: true`, so `@Controller` received no decorator context. Compile server code with standard decorators ([controller contracts](/docs/controller-contracts#standard-decorators-and-type-checking)).                                                                                                                        |
| `@Get() can only decorate methods with a string name.` on an ordinary public method                      | **Legacy decorators**, as above: the method decorator received a property key instead of a context. The message is misleading in `1.0.0-rc.0`; the fix is the same.                                                                                                                                                                                                                                  |
| A controller using Angular DI or `serverFn` fails on Cloudflare Pages                                    | **Unsupported workerd JIT integration** (`NO-JIT-WORKERD`). It fails safely; use a plain TypeScript `controllerFactory` on workerd.                                                                                                                                                                                                                                                                  |
| A controller registered under `/api` answers 404, and the server log shows the path without `/api`       | **Analog's API middleware.** Without a `src/server/routes/api` directory, Analog strips the `/api` prefix and forwards the request, so `/api/users` is looked up as `/users` and the controller is never reached. Add a native route in that directory (the `health.get.ts` of [guide, step 7](/docs/getting-started#7-optional-add-an-http-controller) is enough) so Nitro's own router serves `/api`. |
| `vite build` warns that no module imports `@strata-sc/server-components/ssr`                             | **The SSR failure contract is not imported.** The build read the imports of the SSR graph, nothing more. Register both halves ([guide, step 6](/docs/getting-started#6-answer-errors-with-the-right-status)), or pass `ssrFailureContract: "ignore"` to the plugin to keep Angular and Analog's behaviour on purpose.                                                                                   |

## Versioning, deprecation and migration policy (pre-1.0)

Written 2026-11-05 for 1.0 criterion #26 ([hardening report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/pre1-runtime-hardening.md)). It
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
  is never left behind `latest` ([ADR-005](https://github.com/Andersseen/Strata/blob/main/docs/adr/005-npm-dist-tag-channels.md)). Publishing happens only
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
([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/ssr-failure-contract.md)). Strata does not install it implicitly. Published tuples
that predate the entry (server-components ≤ 0.14.x, including the frozen candidate below) are
qualified with the equivalent consumer-owned recipe
(`tests/full-stack-package-consumer/recipes/ssr-failure-contract.ts`). Streaming SSR and
already-committed responses are not covered.
