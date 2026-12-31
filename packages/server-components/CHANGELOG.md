# @strata-sc/server-components

## 1.0.0-rc.6

### Patch Changes

- 055bd48: The dev server says at startup when `tsconfig.json` lacks `"experimentalDecorators": true`, as in an app made with `create-analog` 3: which line to add and in which file. Until now every page with a Server Component answered 500 with a bare `SyntaxError`.

## 1.0.0-rc.5

### Minor Changes

- 96a884e: The SSR failure contract answers 404 instead of 500 when no route matches the URL and nothing else failed. It uses a
  static document (`STRATA_SSR_NOT_FOUND_DOCUMENT`, or your `notFoundDocument`) and reports the new phase `not-found`,
  which the default report does not log. A not-found page of your own still answers first.
  An exhaustive `switch` or `Record` over `StrataSsrFailurePhase` must handle the new phase.

### Patch Changes

- 2c384a9: The README links to the dated reports point to their new place, `docs/archive`.
- aacfc5c: The build error for a generated browser surrogate that Angular did not compile names the exact entry to
  add to `include` in `tsconfig.app.json`. The READMEs state the framework versions tested today.
- e105f04: The README explains why an unknown URL answers 500 when the SSR failure contract is installed, and
  the not-found page that makes it answer 404.
- 2849700: Production builds work with Analog 3. The AOT integrity check read each module before Analog 3's
  Angular linker had run, so every build failed with "still contains … Angular partial declaration(s)".
  The check now reads a module once every transform has finished, whichever plugin runs last. It still
  fails a build with an unlinked package or a component Angular did not compile, on Analog 2 and 3.

  The README describes what an Analog 3 application needs: the `angular()` and `nitro()` plugins, and
  `"experimentalDecorators": true`, which its template no longer sets. Its examples now type route metadata
  with `RouteMeta`, because `defineRouteMeta` no longer exists in `@analogjs/router` 3.

## 1.0.0-rc.4

### Patch Changes

- 16f8088: The server-only source scan no longer skips a module whose assertion or re-export has a `//` comment
  ended by a carriage return, U+2028 or U+2029 between its tokens (for example
  `import // note⏎"@strata-sc/server-components/server-only"` with a CR-only line end), or whose
  `import`/`export` keyword is written with a Unicode escape. The fast path introduced by the previous
  candidate treated only LF as the end of a line comment, so such a module was not parsed; a module that
  was actually loaded was still refused when it resolved the assertion, but a `?raw` or `?url` import of
  it, which relies on the scan alone, was not refused. Ordinary modules are still read without parsing,
  and the set of server-only modules is otherwise unchanged.

## 1.0.0-rc.3

### Patch Changes

- 4cf9b7e: A browser build that reaches a server-only module or a Server Component now prints the whole import
  chain as numbered steps: from an entry of the browser build, through each module, to the refused module
  and on through each re-export to the module that declares server-only. Each step says how it was
  reached (`import`, `dynamic import`, `re-export`) when the bundler reports it; the refused step carries
  the specifier exactly as written and says when it went through a Vite alias or tsconfig `paths`. A
  `Boundary to correct:` line names the import to change. The heading says whether the chain starts at
  a build entry, at the outermost importer the bundler reported, or at the search limit, so a partial
  chain is never presented as complete. The chain is the shortest one the bundler reported, with ties
  broken by module id, so the same failing build prints the same diagnostic.

  Nothing is refused that was not refused before, and the first four lines of the diagnostic are
  unchanged. Tooling that matched the former one-line `Import chain (the bundler's first importer at each
step): …` must match the new lines.

  The source scan behind the server-only check now parses only modules that contain a side-effect import
  or an export list, which every assertion and every runtime re-export needs. The set of server-only
  modules it finds is unchanged; on large applications each scan, and each development refresh, does
  roughly half the work.

- 16cd71e: The SSR failure contract now refuses a server application config in which another `ErrorHandler`
  replaced `provideStrataSsrFailureHandler()`. Before, an application handler registered after the
  provider won, the contract never saw a failed render, and the page answered HTTP 200 with an
  incomplete document. Now the request answers a generic HTTP 500 (`no-store`) and is reported as a
  `StrataSsrIntegrationError` that names the cause. Keep application error handling in the browser
  config, and receive server failures through `withStrataSsrFailureContract(render, { report })`.

  The build now also warns when an SSR build imports only one half of the contract (the wrapper
  without the provider, or the reverse), which is refused on every request at runtime. The check
  reads named imports and re-exports of `@strata-sc/server-components/ssr`; a namespace or dynamic
  import is not claimed either way.

  Both SSR contract warnings are now written through Vite's logger. Analog 2.9.8 installs a
  `build.rollupOptions.onwarn` that drops every plugin warning, so under Analog the existing
  "no module imports the entry" warning never reached the terminal before.

## 1.0.0-rc.2

### Patch Changes

- 4fc54c1: Two more compositions that used to build and then misbehave in the browser are refused at build
  time.

  - **A server-owned wrapper that forwards its content into a client boundary.** When a server-owned
    component renders `<x-island [strataClient]><ng-content /></x-island>` and its parent hands it
    another client boundary, that boundary ends up nested inside `<x-island>` and is never hydrated.
    The build now follows the forwarding, through any number of server-owned wrappers, and names the
    wrapper and the boundary. Static server content through such a wrapper is still allowed.
  - **Content projected into a registered package island.** The package's template is now read from
    the Angular partial declaration it publishes, and the build fails when that template declares
    `<ng-content>` inside a control-flow block or an `<ng-template>`, as it already did for local
    components. When the template cannot be read (the package is not partially compiled, or the
    export cannot be found), projection into that island is refused instead of assumed safe.

  If a build now fails: render the boundary beside the wrapper, pass data as `strataClient` props, or
  render the content from the island's own template. A package island that receives no content is
  not inspected and is unaffected.

- 961083a: A production build now warns when its SSR graph contains Server Components and no module in it
  imports `@strata-sc/server-components/ssr`.

  That entry is the opt-in SSR failure contract. Without it an unexpected render error is answered
  by the host framework alone: under Analog, HTTP 200 with an incomplete page. Nothing about the
  contract or the default behavior changes, and the warning never fails a build.

  The warning reports what a build can see, which is imports. It does not know whether the
  application handles render failures another way, and an import does not prove the two halves are
  wired: an incomplete wiring is still refused at runtime, on the request.

  **What to do.** Either opt in, as the package README shows (`withStrataSsrFailureContract()` around
  the server render, `provideStrataSsrFailureHandler()` in the server application config), or keep
  the host behavior on purpose and say so:

  ```ts
  strataServerComponents({
    root: import.meta.dirname,
    sourceDir: "src/app",
    generatedDir: "src/generated/server-components",
    ssrFailureContract: "ignore",
  });
  ```

  `ssrFailureContract` is a new optional plugin option, `"warn"` (the default) or `"ignore"`. Any
  other value is refused when the plugin is created.

## 1.0.0-rc.1

### Patch Changes

- 91b4ea7: Smaller browser runtime. Boundary payloads that come out of `JSON.parse` are now checked by a
  smaller validator with the same limits, messages and prototype safety, and the deployment-skew
  recovery code is only bundled when the application calls `provideSkewRecovery`. No behavior, wire
  format or public API change.
- 21819b9: An island whose first change detection throws (`ngOnInit`, a template binding) now fails its host's hydration transaction: every island of that host is destroyed and its server-rendered DOM stays, and the observer reports `commit-failed`. Previously the host was marked hydrated and the half-initialized island stayed interactive.

  Each island's first change detection now runs synchronously during commit.

- 2f4c307: The build now refuses two compositions that previously compiled and failed silently in the browser:

  - a `[strataClient]` boundary inside the content of another `[strataClient]` boundary (it was never hydrated);
  - server content projected into a client component whose `<ng-content>` is inside a control-flow block or `<ng-template>` (removed content never came back).

  Static content projected into an unconditional `<ng-content>` builds as before. The conditional-slot check covers app components; a registered package component's template is not inspected.

## 1.0.0-rc.0

### Major Changes

- a6ffa8e: First Strata 1.0 release candidate.
  See docs/COMPATIBILITY.md for the supported combinations and
  evaluation limitations.

## 0.17.0

### Minor Changes

- 6754220: The opt-in `/ssr` failure contract no longer fails open when its two halves do not meet. Failure state moved from a module-level `WeakMap` to a non-enumerable, per-request slot on the response object, so two installed copies of the package now share one request's contract and a failed render answers HTTP 500 instead of a silent HTTP 200. Both halves also prove they took part in every render: a wrapper without a connected `provideStrataSsrFailureHandler()` (provider missing, wrong response token, a copy older than this protocol) answers HTTP 500 with the new failure phase `"integration"`, even for a healthy-looking document, and a provider without a compatible wrapper rejects the bootstrap. `provideStrataSsrFailureHandler` now returns `EnvironmentProviders`, so it cannot be registered on a component. Migration: an application that registered only one of the two halves must add the other; `withStrataSsrFailureContract` must wrap a real Angular render, not a cache of finished documents.

## 0.16.0

### Minor Changes

- e6c47ab: Close the installed-package and worker gaps of the server-only contract. A browser import of a package entry that asserts server-only, or re-exports a module that does, is now refused when it is resolved, through Vite's own client resolution and package `exports`, with a diagnostic naming the importer, the package entry, the re-export chain and the fix. Safe subpaths of the same package stay usable. Access that never parses a module is now refused too: `?raw`, `?url` and `?inline` of an asserting package module (including a direct dev server request), `new URL(…, import.meta.url)` of an asserting package or app module, and every worker graph (`?worker`, `new Worker(new URL(…))`), which Vite bundles without the application's plugins. A build that shipped such a module through one of these paths now fails: move the reference behind the Server Component boundary or import a subpath that does not reach it. `export { type T } from` is no longer treated as a runtime re-export. No new public API. Unmarked package code is still not detected.

## 0.15.0

### Minor Changes

- ca0a3af: Add the opt-in `@strata-sc/server-components/ssr` entry: a buffered SSR failure contract. `provideStrataSsrFailureHandler(RESPONSE)` (server application config) and `withStrataSsrFailureContract(render)` (`main.server.ts`) turn an unexpected render failure, or a rejected render, into HTTP 500 with `cache-control: no-store` and a static, hydration-free document before the response is written; headers the failed render set are dropped and one redacted line (class names only) is logged per failed request. Healthy renders, application-set statuses (a 404 page) and errors the application handles itself are unchanged. The entry imports only `@angular/core`, adds no peer dependency and is never in the browser graph; an application that does not import it renders exactly as before. Streaming SSR and already-committed responses are not covered. Experimental; additive, no migration needed.

## 0.14.0

### Minor Changes

- 44434b7: Browser client-reference descriptors with any property other than `type` and `expectedSelector` are now refused as a `reference` failure before any boundary of the host is created, instead of being accepted silently. Generated surrogates are unaffected.

## 0.13.0

### Minor Changes

- 4f7fff8: Make client reference validation fail closed. `buildClientReferenceRegistry` now reads descriptors as own data properties without invoking consumer getters, `toString` or `valueOf`, requires `expectedSelector` to be a custom-element name, and turns throwing accessors, hostile proxies, corrupt Angular component metadata and non-array registries into a classified `reference` refusal that never echoes consumer values. Plain component-type arrays and generated descriptors are unchanged.

## 0.12.0

### Minor Changes

- 750bad0: Validate client reference identity at runtime. Generated surrogates now carry the build-authorized selector of each client component, and `provideClientReferences` accepts `{ type, expectedSelector }` descriptors beside plain component types (existing arrays stay valid). A host whose references are not Angular components, whose actual selector differs from the authorized one, or where two distinct components claim one selector, refuses all its boundaries as a `reference` failure before any island is created, instead of silently keeping the last component for a selector.

## 0.11.0

### Minor Changes

- 4094f6d: Bound browser hydration preflight work per Server Component host to 128 owned client boundaries and 1 MiB of aggregate serialized payload bytes.

## 0.10.0

### Minor Changes

- 9544e7a: Add an opt-in, privacy-safe observer for per-host client island commit outcomes.

## 0.9.0

### Minor Changes

- 20f8464: Enforce the server-only assertion inside Vite's dependency optimizer. A package module that imports `@strata-sc/server-components/server-only`, directly, through a package re-export or through a dynamic import, is now refused when the dev server pre-bundles it for the browser (Vite 8 pre-bundles with Rolldown, which resolved the assertion without the plugin ever seeing it, so the forbidden implementation was served). The refusal produces no chunk and names the module and the importers the optimizer reports. A `[strata]` dev error no longer carries the failing module's code frame or source in its HTTP and overlay payload. The plugin adds a public `optimizeDeps.rolldownOptions.plugins` entry only; there is no new option.

## 0.8.0

### Minor Changes

- f11c43e: Add an opt-in application build identity so a browser can tell that the Server Component document it received and the script it runs come from different deployments, and an opt-in, bounded recovery for that one case. The boundary protocol numbers (`1`/`2`) are unchanged and cannot say whether the application contract is: a client component's inputs or implementation can change while the protocol stays the same.

  `strataServerComponents({ buildId })` takes a consumer-chosen label (1–64 characters of `A-Za-z0-9._:+-`, public, never a secret) and compiles it into every environment of that build as one constant. Each server-rendered client boundary then carries `data-strata-build`, and before any `ComponentRef` is created the browser compares it with its own. Without the option nothing is stamped or enforced and existing v1/v2 applications behave exactly as before; an older browser script ignores the attribute (it cannot detect a mismatch it predates).

  `StrataBoundaryError` now has a stable `category` (`serialization`, `metadata`, `protocol`, `props`, `reference`, `inputs`, `build-identity`, `build-mismatch`), and `StrataBoundaryError` and the new `StrataBuildMismatchError` (with `browserBuildId`, `serverBuildId` and `recovery`) are exported. Only two well-formed, different identities are a `build-mismatch`; a missing or malformed identity is `build-identity` and is never treated as a deployment. Per-host all-or-nothing preflight, sibling isolation, rollback and the untouched server-rendered DOM are unchanged, and the error still reaches the application's `ErrorHandler`.

  `provideSkewRecovery({ reload, maxReloads, windowSeconds, onMismatch })` adds the opt-in policy: `onMismatch` receives the two public build ids, and `reload: true` reloads the current document at most once per tab and five-minute window by default (1–3 / 30–3600 s), counted in `sessionStorage` before the reload and read back. Blocked or forgetful storage, or an implausible record, means no reload. No other failure (protocol, props, selector, input, constructor, missing or malformed identity) ever reloads.

  Qualified with `pnpm test:server-component-deployment-skew`: independently built releases of an external consumer installed from the packed tarball, a document of one served with the script of another, on Nitro Node and local workerd (not a deployed Pages project). The first deployment of this feature cannot repair clients that already run an older script.

## 0.7.0

### Minor Changes

- 6094c6a: Make the production compilation contract a build-time guarantee. Analog builds the `client` and `ssr` environments concurrently with one shared Angular plugin, which discards its compilation output when the first environment ends; an environment still transforming then received no compiled output for its files, and Analog skipped them without failing, so a page or component reached the production server as an uncompiled `@Component` and Angular fell back to the JIT compiler on the first request (`JIT compiler unavailable`, HTTP 200, empty or partial document). The Vite plugin now holds each environment at `buildEnd` until every environment of the build has finished transforming, using only public Rollup hooks, and a post-transform gate fails a production build, naming the module, environment and class, when a source-owned Angular class still applies its decorator or a bundled package still contains unlinked partial declarations (`ɵɵngDeclare*`). Valid builds are unchanged; a build that used to succeed and ship a server that could not render a component now fails with an actionable error. No option or API was added.

## 0.6.0

### Minor Changes

- 2c1d73c: Harden the server-only build graph. The pre-scan now follows re-exports through Vite `resolve.alias`, tsconfig `paths` / `baseUrl`, `index` files and `.js` → `.ts` specifiers (new optional `tsconfig` plugin option), using a per-generation resolver that can only answer with a scanned module and never crawls `node_modules`. The client environment checks the resolved identity of aliased specifiers before Vite loads them, and still refuses any forbidden module at `load`, so an unmodelled resolution form cannot become a bypass. A package module that asserts `@strata-sc/server-components/server-only` fails the client build whether or not the package is registered in `clientComponents`. Diagnostics now include the import chain the bundler reports, print app-relative paths (a dependency from its last `node_modules/` segment, never an arbitrary absolute path), and say `unavailable` instead of guessing an importer. Dev regeneration follows aliased ownership changes and re-reads the governing tsconfig. Existing islands, package islands and protocol v1/v2 are unchanged.

## 0.5.0

### Minor Changes

- ff91362: Add first-class document navigation for Server Component routes to the optional `/navigation` entry: `StrataDocumentLink` (a native anchor whose `href` is resolved from Angular route commands, a `UrlTree` or a root-relative string, with query parameters, fragment and base href), `StrataDocumentNavigator` (explicit programmatic document navigation that never calls `Router.navigate()`), and a hardened `strataDocumentNavigationGuard` that respects the base href and cannot reload-loop. All three share one same-origin URL resolver built on Angular's public `Router`, `UrlSerializer` and `Location`. The Vite plugin now also pre-bundles the `/navigation` entry for the dev server when the app has `@angular/router`. Angular Router navigation into an unprotected Server Component route is still unsupported.

## 0.4.0

### Minor Changes

- 7183d0b: Allow explicitly registered Angular components from installed packages to be used as `[strataClient]` islands, with package imports in AOT-compiled surrogates and the existing safe v1/v2 hydration protocol.

## 0.3.0

### Minor Changes

- fe41a5f: Add bounded readonly structured props for `[strataClient]` with browser hydration through boundary
  protocol v2, while preserving protocol v1 for flat primitive payloads. Server serialization and
  browser preflight share strict recursive validation and independent snapshots, with explicit depth,
  node, key, array and UTF-8 byte limits to reject unsafe values at both sides of the boundary.

## 0.2.1

### Patch Changes

- 4e8ce9c: Docs: install from npm without a dist-tag. Stable releases are now published on `latest`; release candidates go to `next`.

## 0.2.0

### Minor Changes

- ddf052e: Add the experimental `@strata-sc/server-components/navigation` entry with an opt-in
  `strataDocumentNavigationGuard` for same-origin document navigation into designated Server Component routes.

## 0.1.0

### Minor Changes

- 92f4dfa: First experimental release of `@strata-sc/server-components` (`next` channel, API may change before 1.0).

  Server Components for Angular and Analog with explicit client boundaries:

  - `@ServerComponent()` with a build-time server-only graph separation: the server implementation never enters the browser graph.
  - Recursive server composition and `[strataClient]` client islands over boundary protocol v1, with Angular hydration reusing the SSR DOM.
  - Angular-owned `@defer` support.
  - `import "@strata-sc/server-components/server-only"` module assertion, enforced as a build error if the module reaches the browser graph.
  - Vite plugin (`@strata-sc/server-components/vite`) with dev-server graph regeneration.
  - Qualified on Node/Nitro and Cloudflare/workerd (local) with buffered SSR and document navigation. Router navigation into a new Server Component subtree and streaming SSR are not supported.
