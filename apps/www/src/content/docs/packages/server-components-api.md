---
title: "Server Components API"
description: "Entry points, client props, server-only modules and what the build guarantees."
group: "Server Components"
order: 11
---

<!-- Generated from packages/server-components/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

## Entries

| Import                                     | Contents                                                                                                        | Graph                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `@strata-sc/server-components`             | `ServerComponent`, `StrataClientBoundary`, `ClientBoundaryProps`, `StrataIslandHost`, `provideClientReferences` | server + browser            |
| `@strata-sc/server-components/vite`        | `strataServerComponents(options)`                                                                               | build (Node) only           |
| `@strata-sc/server-components/navigation`  | `StrataDocumentLink`, `StrataDocumentNavigator`, `strataDocumentNavigationGuard`                                | Angular Router + browser    |
| `@strata-sc/server-components/ssr`         | `provideStrataSsrFailureHandler`, `withStrataSsrFailureContract`, `STRATA_SSR_FAILURE_DOCUMENT`                 | server only, opt-in         |
| `@strata-sc/server-components/server-only` | nothing: an empty module whose side-effect import is a build-time assertion                                     | server only (never browser) |

The runtime entry imports only `@angular/core`. It is Angular partial-compiled by `ngc` into
`dist/fesm2022/`; Analog's build optimizer runs the Angular linker only on paths matching
`/fesm20/`. The `/vite` entry imports `typescript`, `@angular/compiler` (template parsing), `vite`
types and Node built-ins; nothing in the runtime entry imports it.

### Document navigation

A route whose rendered subtree contains Server Components is reached by a **real document
navigation**: the browser requests a new HTML document, Angular bootstraps and hydrates it. Angular
Router transitions into such a route are unsupported (they render the empty generated surrogate,
silently). The optional `/navigation` entry makes the supported path the easy one. It adds
`@angular/common` and `@angular/router` as peer dependencies and nothing else; it does not replace,
patch or wrap the Angular Router, and it does not discover routes.

| API                             | Use                                                                         |
| ------------------------------- | --------------------------------------------------------------------------- |
| `StrataDocumentLink`            | `<a [strataDocumentLink]="…">`: a native anchor with a computed `href`      |
| `StrataDocumentNavigator`       | `navigate()` / `resolve()`: programmatic document navigation                |
| `strataDocumentNavigationGuard` | Route guard: cancels a later Router activation and retries it as a document |

**Link.** The directive only sets `href`; it never intercepts a click, so history, Cmd/Ctrl-click,
middle-click, `target`, keyboard activation and fragments are the browser's own.

```ts
import { StrataDocumentLink } from "@strata-sc/server-components/navigation";

@Component({
  imports: [StrataDocumentLink],
  template: `<a
    [strataDocumentLink]="['/products', product.id]"
    [queryParams]="{ tab: 'variants' }"
    fragment="details"
    >View product</a
  >`,
})
export class ProductsPage {}
```

The destination is route commands, a `UrlTree` or a root-relative string (`'/products/42?tab=v#d'`).
`null`/`undefined` renders no `href`. Commands resolve with Angular's `Router.createUrlTree`
(relative to the injected `ActivatedRoute` unless `[relativeTo]` is set), are serialized with the
application's `UrlSerializer`, and are prefixed with the base href through `Location`; segments are
percent-encoded by Angular. The `href` is rendered during SSR. Anything that is not a same-origin
path (`https:`, `//host`, `javascript:`, `data:`, a relative string, control characters, a base href
on another origin) throws `StrataDocumentNavigationError` with an actionable message that never
echoes query parameters. Use a plain `<a href>` for external URLs. Combining `strataDocumentLink`
with `routerLink` on one anchor throws.

**Programmatic navigation.**

```ts
const navigator = inject(StrataDocumentNavigator);

navigator.navigate(["/products", id], { queryParams: { tab: "variants" }, fragment: "details" });
```

`navigate()` resolves the destination exactly like the link, checks the origin against the current
document, and calls `Location.assign` (or `replace` with `{ replace: true }`). It returns `true` when
a navigation was started, and `false` when nothing was: during SSR (it never throws there), when the
destination is the current URL, or when the same navigation is already in flight. It never calls
`Router.navigate()`. `resolve()` returns the document URL in any platform. State lives in the
injector, not in a global.

**Guard.** Unchanged for consumers; keep it on every route that renders a Server Component:

```ts
import type { RouteMeta } from "@analogjs/router";
import { strataDocumentNavigationGuard } from "@strata-sc/server-components/navigation";

export const routeMeta: RouteMeta = {
  canActivate: [strataDocumentNavigationGuard],
};
```

SSR and the browser's initial navigation render and hydrate normally. Any later Router activation is
cancelled in `canActivate`, before the route component (and its empty surrogate) is created, and
retried as a document navigation to the same path, query and fragment, under the base href. A
navigation to the URL already shown is cancelled without a request, so the guard cannot loop. A
target that cannot be resolved to a same-origin path is cancelled and not retried. Limits: the guard
protects only routes that opt in; a Router transition into an unguarded Server Component route still
renders the empty surrogate (a negative control in the test suite pins this); a popstate to a guarded
entry is retried as a document navigation, which is not seamless.

**Migrating.** A plain `<a href="/products/42">` stays valid and is still the right choice for
external or non-root-relative URLs. Replace `routerLink` on links into Server Component routes with
`strataDocumentLink` (same commands, `queryParams` and `fragment`); replace `router.navigate(...)`
with `StrataDocumentNavigator.navigate(...)`. Keep the guard as the safety net for any remaining
`routerLink`. This is not SPA navigation: every hop is a full document request.

## Use

### Request context (experimental)

Angular's public `REQUEST_CONTEXT` token is available inside a Server Component,
its nested server-owned components and server-only services during buffered SSR.
The application provides the immutable value per render through Analog's public
`render(..., platformProviders)` argument:

```ts
import { REQUEST_CONTEXT, inject } from "@angular/core";

const context = inject(REQUEST_CONTEXT, { optional: true });
```

The optional result is `null` outside SSR or when the host did not provide a
context. The value is server-owned: do not pass confidential fields through
`[strataClient]` or render them into HTML. This is an experimental request
context mechanism, not authentication, authorization, sessions or tenant
isolation. It is qualified only for buffered document SSR; Angular Router
navigation and streaming remain unsupported.

```ts
// vite.config.ts
strataServerComponents({
  root: import.meta.dirname,
  sourceDir: "src/app",
  generatedDir: "src/generated/server-components", // in the Angular program, gitignored
  enabled: true, // optional (default true): shown for the plain-SSR control only, set false there
});
```

```ts
@ServerComponent()
@Component({
  selector: "order-summary",
  imports: [QuantityPicker, StrataClientBoundary],
  template: `<quantity-picker [strataClient]="{ max: 3 }" />`,
})
export class OrderSummary {}
```

- `ServerComponent()` is a marker. It does nothing at runtime.
- In Vite's `client` environment only, the plugin replaces the module with a surrogate generated
  into the app's `generatedDir`: same selector, empty template, `StrataIslandHost`, and the
  client references imported from the app's own modules. Every other environment (SSR, Nitro,
  Worker) keeps the real module. If the real module reaches the `client` environment by another
  path (a query import such as `?raw`, a glob import), the build fails (see
  [Server-only modules](#server-only-modules)).
- `StrataClientBoundary` props are plain data only, validated at runtime: see
  [Client boundary protocol](#client-boundary-protocol).
- `StrataIslandHost` hydrates each boundary as its own root from its `ngh` annotation and destroys
  those `ComponentRef`s when the host is destroyed.

## Client boundary protocol

Preview protocols, versions 1 and 2. **Not stable.** The authoring API is unchanged:
`[strataClient]="{ someInput: value }"`. Flat primitive props keep protocol v1; any nested object
or array selects protocol v2.

**Props are public browser data.** Everything placed in `[strataClient]` is written into the HTML
and readable by anyone who loads the page. Serialization is not a security boundary, and Strata
cannot tell whether a string is a secret: `[strataClient]="{ token: internalSecret }"` leaks it, by
the developer's explicit choice. There is no name-based heuristic.

The useful pattern is an explicit public view model, reduced from server data:

```ts
interface ProductVariant {
  readonly id: string;
  readonly label: string;
  readonly stock: number;
}
interface ProductView {
  readonly id: string;
  readonly name: string;
  readonly variants: readonly ProductVariant[];
}

// On the server, omit repository fields such as credentials and provenance.
protected readonly publicProduct: ProductView = {
  id: product.id,
  name: product.name,
  variants: product.variants.map(({ id, label, stock }) => ({ id, label, stock })),
};
```

```html
<product-picker [product]="publicProduct" [strataClient]="{ product: publicProduct }" />
```

The island can receive the same typed readonly model through its public Angular input:

```ts
readonly product = input.required<ProductView>();
```

What Strata does guarantee is that nothing crosses _implicitly_. The server validates and snapshots
the props at runtime, so a cast (`as unknown as ClientBoundaryProps`) or dynamic value cannot carry a
service, repository, class instance, function, closure or signal across. Reduce server values to an
explicit readonly public view model first.

### Server: validate, then serialize

| Rule        | Contract                                                                                                                                                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shape       | Root and nested objects must have `Object.prototype` or `null`, with own enumerable string-keyed data properties. Getters never run; accessors, symbols and non-enumerable properties fail.                                 |
| Values      | Strings, booleans, null and finite numbers; dense arrays and plain objects recursively combine those values. `NaN` and infinities fail.                                                                                     |
| Rejected    | `undefined`, `BigInt`, functions/closures/signals, symbols, class instances, services, `Date`, `Map`, `Set`, `RegExp`, `Promise`, custom prototypes, cycles, sparse arrays, custom array properties and custom serializers. |
| Keys        | `__proto__`, `prototype` and `constructor` fail at every depth.                                                                                                                                                             |
| Limits      | 64 root props; depth 8; 512 values; arrays of at most 128 items; objects of at most 64 keys; 64 KiB (65 536) UTF-8 bytes of serialized JSON.                                                                                |
| Determinism | JSON of a validated independent snapshot in own-property order. Keys are not sorted.                                                                                                                                        |
| Fidelity    | Values round-trip exactly, except `-0`, which JSON writes as `0`.                                                                                                                                                           |

A violation throws a sanitized `StrataBoundaryError`; reflective proxy failures are also rejected
with a generic message. Nothing is dropped, coerced or copied from caller objects. Rejected values
and custom conversion methods are never printed or invoked.

```
[strata] Cannot serialize client boundary <relay-widget>: prop "product.variants[2].stock": undefined is not supported.
Allowed values: string | finite number | boolean | null | dense arrays | plain objects; maximum depth 8, …
```

Angular reports an error thrown by a template binding to its `ErrorHandler` and still completes the
render. So the SSR log carries the Strata error and the invalid value never reaches the HTML (the
host gets no `data-strata-props`), but the HTTP status stays whatever Angular/Analog return (200 in
the fixture). The browser then refuses that host (missing props). No public Angular seam lets a
directive fail the response; an application that wants a 5xx must make its own `ErrorHandler`
rethrow.

The props become host attribute bindings, so Angular's DOM serializer owns the escaping. There is no
`innerHTML`, `<script>` JSON blob or manual string concatenation into HTML. The fixture proves that
`" ' < > &`, `</script><script>globalThis.__STRATA_XSS__=1</script>`, U+2028, U+2029, emoji and
non-Latin text stay inside the attribute and reach the island exactly.

### SSR host markup

```html
<quantity-picker
  data-strata-client="quantity-picker"
  data-strata-protocol="1"
  data-strata-props='{"max":3}'
  data-strata-build="rel-2026.10.2"
  ngh="0"
></quantity-picker>
```

Each attribute has one job: `data-strata-client` holds the host's own selector,
`data-strata-protocol` the protocol version, and `data-strata-props` the props (always written, `{}`
included). Version 1 is used for flat primitive data; version 2 is used when any nested object or
array is present. The version is not wrapped in an envelope inside the props. `data-strata-build`
exists only when the app sets the [`buildId`](/docs/packages/server-components-troubleshooting#deployment-compatibility) option; an old runtime ignores
it, and the protocol number does not change.

**Identity is the host element.** A boundary is the concrete SSR host element that carries those
three attributes and Angular's `ngh` annotation together. Its props belong to that host. There is no
global payload (`window.__STRATA_DATA__`, `script[type=application/json]`, a central map), no
boundary id, and no server counter, which concurrent requests, separate SSR/Nitro graphs and
workerd isolates would make unsound. Islands are never matched by selector or payload equality: two
boundaries with the same selector and identical props are two hosts, two `ComponentRef`s, with
independent state.

### Browser: preflight all, then commit

Per Server Component host, `StrataIslandHost` hydrates all boundaries or none:

1. **Discover** every element under the host that has any of the three attributes (minus those
   nested in another boundary), so a partial boundary is still checked.
2. **Check host budgets**, then validate all of them before creating anything. One host may own at
   most 128 client boundaries and at most 1 MiB (1,048,576) combined UTF-8 bytes in their
   `data-strata-props` attributes. Payloads are counted as serialized JSON attribute text; a missing
   attribute contributes zero bytes and is then refused by ordinary protocol validation. Nested
   boundaries inside an owned boundary are excluded, and each sibling Server Component host has an
   independent budget. The byte check counts UTF-8 (including multibyte Unicode), not JavaScript
   string length. These are browser preflight limits; they do not cap SSR work or promise a server
   response-size limit.
3. **Validate all** of them before creating anything. Each must have `data-strata-protocol` equal to
   `"1"` or `"2"`. A missing protocol is incompatible (it is not read as version 1), and an unknown
   protocol is refused without parsing its props. V1 accepts flat primitives only; v2 requires a
   nested object/array shape. `data-strata-props` must be present, within the size limit, valid JSON,
   and pass the same recursive value contract as on the server. `data-strata-client` must equal
   the host's `localName` and the client reference's selector. Every prop must be a public input
   name of that component, read from `reflectComponentType(type).inputs` (`templateName`, so input
   aliases are honoured; the property name of an aliased input is refused with a hint).
4. **Commit**: `createComponent` on each host, `setInput` per validated entry (the parsed object is
   never merged into anything), `attachView`. Then each host gets `data-strata-hydrated`.

A boundary validation failure throws one `StrataBoundaryError` naming the boundary, its position and
the reason, before any `ComponentRef` exists. That covers version skew, invalid JSON, a missing
protocol or props attribute, a reserved key, an unsupported value, an unknown input and a selector
mismatch. A host budget refusal uses category `resource-limit` and reports the applicable safe limit;
it does not include props or trigger build-skew recovery. A reference failure (category `reference`) also covers a client reference that is not an Angular component, one whose actual selector differs from the selector the build authorized, and two distinct components claiming one selector; generated surrogates supply `{ type, expectedSelector }` to `provideClientReferences`, and plain arrays of component types remain valid. In every case, the server-rendered DOM
stays in place, inert. There is no client-side re-render, CSR fallback or reload. A reload strategy
is not defined yet. The original error reaches the application's `ErrorHandler` once; see
[Failure and recovery](/docs/packages/server-components-troubleshooting#failure-and-recovery).

| Server markup                | Browser runtime   | Result                                                                       |
| ---------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| Old v1 server                | New v1/v2 browser | V1 payload is accepted.                                                      |
| New server, flat props       | Old v1 browser    | V1 payload remains compatible.                                               |
| New server, structured props | New v1/v2 browser | V2 is recursively validated and hydrated.                                    |
| New server, structured props | Old v1 browser    | V2 is an unknown version; old runtime fails closed and leaves SSR DOM inert. |
| Missing or unknown version   | Any runtime       | No fallback; hydration is refused.                                           |

Mixed v1 and v2 boundaries are validated on their own SSR hosts. A malformed boundary still fails
the existing all-or-nothing preflight for its owning Server Component host. This does not provide
seamless rolling deployment when older browser assets are paired with v2 server markup.

If `createComponent` or `setInput` fails during commit, the islands this commit already created are
destroyed (which also detaches their views from the `ApplicationRef`), their SSR host elements,
which Angular detaches on destroy, are put back in place, and the error propagates. Host destroy
destroys every island it created.

Required inputs: `reflectComponentType` exposes no `required` flag, and Strata uses no `ɵ` API. So
required-input completeness stays Angular-owned when the component is created: a required signal
input that was never set throws Angular's NG0950 when it is read.

## Server-only modules

```ts
// src/app/catalog/product.repository.ts
import "@strata-sc/server-components/server-only";

export class ProductRepository {
  // database access, credentials, SDK clients …
}
```

- **An explicit build-time assertion.** The side-effect import declares: _this module must never
  enter a browser graph_. It is not a decorator, a function call or a runtime registry. The entry
  is empty (no imports, no code), so it is safe in Node SSR and workerd and costs nothing at run
  time; the plugin enforces it during the build.
- **A marked module cannot enter the `client` environment.** Resolving it there fails the build
  before any browser output is written, whatever the import shape: a direct import, a dynamic
  `import()` (including inside a client component's own `@defer` lazy code), or a query import
  (`?raw`, `?url`, …: the query is stripped and the underlying module is checked, because a source
  string is a disclosure too). A `load` backstop rejects one reached without resolution (e.g. a glob
  import). Server environments (SSR, Nitro, Worker) are never restricted: a Server Component and the
  server-owned code it renders may import marked modules freely.
- **`@ServerComponent()` modules are already protected automatically.** They do not need the
  assertion; in the browser they are only ever replaced by their surrogate, and a query import or an
  unresolved path to one fails the build with the same diagnostic shape.
- **Re-export barrels inherit the restriction.** A module that re-exports a marked module
  (`export * from`, `export { X } from`, `export * as X from`), directly or through a chain of
  barrels, is server-only for the browser too, even when the browser only wanted another of its
  exports. The re-export is followed through relative paths, `index` files, `.js` → `.ts`
  specifiers, Vite `resolve.alias` and the app's tsconfig `paths` / `baseUrl`. Re-export cycles are
  handled. `export type { … } from` loads nothing and does not propagate.
- **Ordinary imports do not propagate.** A marked repository importing `./shared-format` does not
  make `shared-format` server-only, so shared modules remain possible: a client island may import
  the same `shared-format`. A dependency that is itself sensitive (a secret loader, a database
  client) must carry the assertion itself. There is no directory, file-name or secret-name
  heuristic.

The pre-scan runs when the plugin is configured: it reads every TypeScript module under `sourceDir`
and parses, with the TypeScript AST, each one that contains a side-effect import or an export list
(comments and strings that merely contain the specifier do not count). It records the assertions and
the re-export edges it can resolve to a scanned module, and propagates the restriction upward through
re-exports to a fixpoint. The set is rebuilt for every build and, in dev, for every source edit that
can change it.

```
[strata] Server-only module entered the browser graph: src/app/server-component/product-repository.ts
Imported from: src/app/catalog/product-widget.component.ts
Reason: the module declares `import "@strata-sc/server-components/server-only";`.
Move the dependency behind the Server Component boundary (use it only from a @ServerComponent() or
the server-owned components it renders, and pass plain data to the island through [strataClient]),
or remove the browser import.
Import chain, from an entry of the browser build (the shortest the bundler reported; ties broken by module id):
  1. src/main.ts
  2. src/app/app.routes.ts (import)
  3. src/app/pages/catalog.page.ts (dynamic import)
  4. src/app/catalog/product-widget.component.ts (import)
  5. src/app/server-component/product-repository.ts (import "@app/server-component/product-repository", through a Vite alias or tsconfig paths)  <- refused here, declares server-only
Boundary to correct: the import of src/app/server-component/product-repository.ts in src/app/catalog/product-widget.component.ts (step 4 to 5).
```

The chain continues below the refused module when it is a barrel: each `re-export` step down to the
module that declares server-only. Paths are app-relative; a dependency prints from its last
`node_modules/` segment; a file outside the app prints only its name. Every step is an edge the
bundler reported, labelled `import`, `dynamic import` or `re-export` when the bundler said which, and
the boundary step carries the specifier exactly as the importer wrote it. The heading says where the
chain starts: at an entry of the browser build, at the outermost importer the bundler reported (the
dev server, or an importer it never named), or at the search limit. Nothing is filled in beyond that,
and when no importer is known the diagnostic says `unavailable` instead of naming one. Under the dev
server's dependency pre-bundling a package's internal imports are collapsed, so the chain shows only
what the optimizer reports.

### Module resolution and packages

| Import written in an app module                                     |                  Followed when scanning re-exports                   |             Refused in the browser graph              |
| ------------------------------------------------------------------- | :------------------------------------------------------------------: | :---------------------------------------------------: |
| `./x`, `../x`, `./dir` (index), `./x.js` → `./x.ts`, `?raw`, `?url` |                                 yes                                  |                          yes                          |
| Vite `resolve.alias` (`~app/x`, `@/x`)                              |                                 yes                                  |                          yes                          |
| tsconfig `paths` / `baseUrl` (`@app/x`)                             |                                 yes                                  |                          yes                          |
| `import()`, `@defer` lazy chunks                                    |                                 n/a                                  |                          yes                          |
| Package root or exported subpath                                    | from the entry the browser reaches, through Vite's client resolution | yes, when it asserts or re-exports a module that does |
| `import.meta.glob`, import-then-`export { X }`                      |                                  no                                  |                    yes (load time)                    |
| Worker graph (`?worker`, `new Worker(new URL(…))`)                  |                    as above, with the same checks                    |                          yes                          |
| `new URL(…, import.meta.url)`, CSS `url()` of an asserting file     |                                  no                                  |             yes (the emitted output file)             |

Aliases are read from Vite's resolved config; the tsconfig is `tsconfig.app.json`, else
`tsconfig.json`, in the app root (or the optional `tsconfig` plugin option, app-relative). **A module
the pre-scan cannot see is not exempt:** the client environment checks the resolved identity of every
module it resolves or loads, so an unmodelled resolution form is still refused at build or load time;
only its diagnostic is less specific.

A package is never trusted by name, and it is judged per entry, not as a whole. When browser code
reaches a package module, the plugin resolves it with Vite's own client resolution (package `exports`,
the `browser` and `import` conditions, `imports` such as `#internal`, aliases) and follows that entry's
`export … from` statements (`export *`, `export { X }`, `export * as X`, through barrels, across
packages, with cycles handled). If the entry asserts `@strata-sc/server-components/server-only` or
re-exports a module that does, the build fails there, whichever export the importer selected and
whether or not the package appears in `clientComponents`: the registry authorizes an Angular component
reference, not a server-only dependency. The diagnostic names the importer, the package entry, the
chain with package-relative paths, the assertion and the fix:

```text
[strata] Server-only module entered the browser graph: node_modules/acme/chain.js
Package entry: acme/chain
Imported from: src/app/cart.component.ts
Reason: it re-exports a server-only module: node_modules/acme/chain.js → node_modules/acme/barrel.js → node_modules/acme/secret.js, which declares `import "@strata-sc/server-components/server-only";`. …
```

An unrelated safe subpath of the same package keeps working, and so does a Server Component that
imports the server-only subpath: the walk runs only for what the browser graph reaches, after the
compiler has dropped type-only imports. It follows re-exports of the reached entry only, never the
rest of `node_modules`, and stops at 4,096 modules with a warning; ordinary imports are then met by
the bundler itself. An asserting module is also refused under any query (`?raw`, `?url`, `?inline`),
in a worker bundle, and as an emitted file when `new URL()` or CSS `url()` copies or inlines it.

**Only the assertion classifies a module.** The firewall cannot tell that unmarked code is confidential:
`?raw` of an unmarked private helper builds, even if a marked module imports it. Mark every module that
must stay on the server. The recognized form is the plain side-effect import; a package that uses
`require()` or `import {} from` is refused when it is loaded as a module, but not under a query.

The `vite` dev server pre-bundles dependencies with Rolldown
before the module graph sees them; the plugin therefore also registers a plugin in
`optimizeDeps.rolldownOptions.plugins` that fails the optimizer run when a pre-bundled package module
asserts server-only, directly, through a package barrel or through a dynamic import. No chunk is
produced and the diagnostic names the module and the importers the optimizer reports; the app import
that started the chain is not recoverable under optimization and the message says so. A dependency
scanned or `include`d at startup that reaches the assertion ends the `vite` dev process with that
diagnostic (Vite 8.3.0 does not catch the failed first optimizer run); one found later answers 504.
One refused entry fails its whole optimizer batch. A direct import of an entry is usually refused
before that, at the import, with the full diagnostic above. A `[strata]` dev error reaches the browser
as its message only: no code frame, source or stack. The optimizer cache is keyed by the lockfile, not
by package contents. Editing `node_modules` in place is not a supported workflow: an entry the app
imports directly is re-read and refused, but a module behind an ordinary import stays in the stale
chunk until `vite --force` or a cold cache. Packages that leak without asserting remain undetected
([optimizer report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-optimized-dependency-firewall-v09.md),
[package graph report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/installed-package-graph-hardening.md)).

Recipe (server-only repository → Server Component → public DTO → island): see
[Server-only recipe](#server-only-recipe).

### Server-only recipe

```ts
// src/app/catalog/product.dto.ts (shared and browser-safe: types and plain values only)
export interface ProductView {
  readonly id: string;
  readonly name: string;
  readonly stock: number;
}
```

```ts
// src/app/catalog/product.repository.ts (explicitly server-only)
import "@strata-sc/server-components/server-only";
import type { ProductView } from "~app/catalog/product.dto";

export class ProductRepository {
  findPublic(id: string): ProductView {
    // database access, credentials, SDK clients … stay here
    return { id, name: "Product", stock: 3 };
  }
}
```

```ts
// src/app/catalog/product.server-component.ts: the repository is legal on the server side
@ServerComponent()
@Component({
  selector: "product-card",
  imports: [AddToCartComponent, StrataClientBoundary],
  template: `<add-to-cart [strataClient]="{ product: product }" />`,
})
export class ProductCardServerComponent {
  protected readonly product = inject(ProductRepository).findPublic("42");
}
```

The island (`AddToCartComponent`) may import `ProductView` through any alias; it must not import the
repository, directly or through a barrel, and the build rejects it if it does:

```ts
import { ProductRepository } from "@app/catalog"; // fails the client build, naming src/app/catalog/index.ts
```

Limits: only the root tsconfig file is watched in dev (a change in an extended file
needs a server restart); a Vite alias change is a `vite.config.ts` change and restarts Vite; the
Server Component analyzer still resolves component imports relatively only; a package that exposes
data without asserting server-only is not detected (packages are not crawled); and
`@analogjs/vite-plugin-angular` can keep a stale compile of a module that left its TypeScript
program. Under `vite` the scan runs again after every source edit (see [Dev server](/docs/packages/server-components#dev-server-vite)).

## Production compilation contract

A production build must leave every Angular class AOT-compiled. A class that reaches the server with its
decorator still applied is compiled by Angular's JIT compiler on first use, which a production server does not
carry (`JIT compiler unavailable`, logged while the response is still HTTP 200 with the component missing) and
which Workers refuse outright. Angular and Analog swallow such a render error, and Strata has no supported way to
turn it into an error response, so the failure is stopped at build time instead:

- In a `vite build`, after every other transform, the plugin fails the build when a **source-owned** module still
  applies `@Component`, `@Directive`, `@Pipe`, `@Injectable` or `@NgModule` (it names the module, the
  environment and the class), or when a **bundled package** still calls an Angular partial declaration
  (`ɵɵngDeclare*`) the Angular linker should have replaced. The diagnostic carries app-relative paths and no source
  text. It does not run under `vite` (dev).
- Analog builds the `client` and `ssr` environments concurrently with one shared Angular plugin that releases its
  compilation output when the first environment finishes. This plugin holds each environment at `buildEnd` until
  every environment of the build has finished transforming, so that release cannot starve a slower environment.
  This is a mitigation of observed upstream behaviour built on public Rollup hooks, not a claim about Analog.

The gate covers modules that pass through Vite. Third-party Angular packages that Nitro traces into its server
output without Vite bundling them are not checked (they are not evaluated unless imported), and a production build
with Analog's `jit: true` option is outside this contract. See
[the evidence](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-ssr-integrity-v07.md).
