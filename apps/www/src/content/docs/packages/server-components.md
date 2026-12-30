---
title: "Server Components"
description: "Angular components that render on the server, with explicit client islands."
group: "Packages"
order: 10
---

<!-- Generated from packages/server-components/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

Server Components for Angular and Analog. A `@ServerComponent()` is rendered on the server and its
implementation never enters the browser graph; interactivity comes from explicit `[strataClient]`
islands that Angular hydrates over the server-rendered DOM.

> **Pre-1.0.** The 1.0 line is available only as release candidates, for evaluation. A release
> candidate is not a stable release, and APIs may still change before 1.0.

## When to use it, and when not

Use it when a page is mostly server-rendered content with a few interactive parts, you want data
access code and its dependencies out of the browser bundle, and users reach the page by document
navigation.

Do not use it for pages that need Angular Router (SPA) transitions into server-rendered subtrees,
streaming SSR, or interactivity spread through the whole tree. Plain Angular SSR with incremental
hydration serves those better. The package is independent of `@strata-sc/core` and
`@strata-sc/analog`: you can use either side alone.

## Install

Pin an exact version. `@next` is a moving pointer to the newest release candidate:

```bash
pnpm view @strata-sc/server-components dist-tags
pnpm add -E @strata-sc/server-components@<version>
```

The `latest` dist-tag still points to the older 0.x line, so a bare `pnpm add` does not install a
1.0 release candidate. This README describes the version it is shipped in.

Peer dependencies: `@angular/core` and `@angular/compiler` `^22.1.7`, `typescript`
`^5.9.0 || ^6.0.0`, `vite` `>=8.3.0 <9`; `@angular/common` and `@angular/router` only for
`/navigation`. A declared range is not a qualification: see [Compatibility](#compatibility).

## Composition support at a glance

| Composition                                                                    | Status                          |
| ------------------------------------------------------------------------------ | ------------------------------- |
| Local standalone component as a `[strataClient]` island, with signal inputs    | supported                       |
| Signal outputs handled inside an island, by the island's own template          | supported                       |
| Unmarked local children, nested Server Components, `@if` `@for` `@switch`      | supported, server-owned         |
| A boundary inside `@if`, `@for` or `@switch` of a server-owned template        | supported                       |
| Several islands, sibling or repeated                                           | supported                       |
| Static content projected into a server-owned component                         | supported, server-owned         |
| `@defer` inside an island's own template                                       | supported, scheduled by Angular |
| Registered installed Angular package component as an island                    | experimental                    |
| Static server content into an island's unconditional `<ng-content>`            | experimental (see below)        |
| `@defer` hydrate triggers around an island (incremental hydration)             | experimental, listed shapes     |
| Server content into an `<ng-content>` inside `@if`, `@for`, `<ng-template>`…   | build error                     |
| Server content into a package island whose template cannot be verified         | build error                     |
| An island inside the content of another island, directly or forwarded          | build error                     |
| An island's output bound in a server-owned template                            | build error                     |
| `@defer`, event or two-way bindings, host listeners in a server-owned template | build error                     |
| Angular Router navigation into a Server Component subtree                      | unsupported (use `/navigation`) |
| Streaming SSR                                                                  | unsupported                     |

Every supported and experimental row is exercised in a browser against a production build, on
Nitro `node-server` and local workerd: the composition page of the official website
(`apps/www/e2e/demos.spec.ts`), `pnpm test:server-components`, `pnpm test:server-component-defer`
and `pnpm test:server-component-installed-island`. Every build-error row has a unit test of the
analyzer and names the template position.

**Projected content.** The island does not know about server-rendered nodes in its slot: it keeps
them in place and never updates them. Treat them as static markup. The build checks the slots of
your own components, and of a package island by reading the compiled template the package ships.
When that template cannot be read, or a slot in it is conditional, projecting into the package
island is a build error instead of a guess.

## Troubleshooting

| Symptom                                                   | Cause and fix                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Server Component page is empty after clicking a link      | Router navigation. Use a plain `<a href>` or `/navigation`, and keep the guard on the route.                           |
| Island renders but does not react                         | Hydration refused the host. Read the `StrataBoundaryError` in the browser console; it names the boundary.              |
| SSR fails with a JIT compiler error                       | Add `ssr: { noExternal: ["tslib"] }`, and put `strataServerComponents()` before `analog()`.                            |
| Build error `[strata] … server-only`                      | Browser code imports a marked module. Follow the import chain in the message.                                          |
| Every request answers 500 `StrataSsrIntegrationError`     | One half of the [`/ssr` contract](#opt-in-ssr-failure-contract-ssr) is missing, or two package copies exist.           |
| Failed render answers HTTP 200                            | Neither half of the `/ssr` contract is installed. That is Angular's native behaviour.                                  |
| An unknown URL answers a bare "This page does not exist." | Add a `[...not-found].page.ts` that sets status 404. Without one, the SSR failure contract answers its own static 404. |
| Build warns that nothing imports `/ssr`                   | Opt in to the [`/ssr` contract](#opt-in-ssr-failure-contract-ssr), or set `ssrFailureContract: "ignore"`.              |
| `build-mismatch` in the console after a deployment        | The document and scripts come from different releases. See [Deployment compatibility](#deployment-compatibility).      |

## Quick start

Add the plugin to the Vite config of an Analog app, **before** `analog()`:

```ts
// vite.config.ts
import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: ["tslib"] }, // required, see "Consumer setup"
  plugins: [
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components",
    }),
    analog(),
  ],
});
```

Add `src/generated/server-components/**/*.ts` to the `include` of the app's Angular tsconfig
(`tsconfig.app.json`) and gitignore the folder: the plugin generates the browser surrogates there, and
the build fails if Angular does not compile them. The plugin
is on by default; you do not need `enabled: true`.

A Server Component that uses a server-only repository and renders a client island:

```ts
// src/app/product/product.repository.ts
import "@strata-sc/server-components/server-only";

export class ProductRepository {
  find(id: string) {
    return { id, name: `Product ${id}` }; // database access, secrets: never in the browser
  }
}
```

```ts
// src/app/product/product-details.server-component.ts
import { Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { AddToCart } from "./add-to-cart.component";
import { ProductRepository } from "./product.repository";

@ServerComponent()
@Component({
  selector: "product-details",
  imports: [AddToCart, StrataClientBoundary],
  template: `
    <h1>{{ product.name }}</h1>
    <add-to-cart [strataClient]="{ productId: product.id }" />
  `,
})
export class ProductDetails {
  protected readonly product = new ProductRepository().find("42");
}
```

`add-to-cart` is an ordinary Angular component. Because it sits on a `[strataClient]` element it is
the only part sent to the browser; `ProductDetails` and `ProductRepository` stay on the server.
Props are plain data only (see [Client boundary protocol](#client-boundary-protocol)).

The `server-only` import marks a module that must never enter the browser graph: importing it from
a client module or a worker, directly or dynamically, through a `?raw`/`?url` query or by
`new URL()`, fails the production build with a `[strata]` diagnostic. A barrel that re-exports a
marked module becomes server-only itself, in an installed package too. See
[Server-only modules](#server-only-modules).

## External Angular package islands

The `@acme/angular-widgets` names below are placeholders; replace them with your installed library's
real public package specifier, component export and input types. A repository-owned test fixture is
not a published consumer dependency.

An installed Angular library component can be used as a client island without copying its source into
the application. Register each selector, package entry point and named export in the Vite plugin:

```ts
strataServerComponents({
  root: import.meta.dirname,
  sourceDir: "src/app",
  generatedDir: "src/generated/server-components",
  clientComponents: [
    {
      selector: "acme-product-picker",
      module: "@acme/angular-widgets",
      exportName: "ProductPickerComponent",
    },
  ],
});
```

Registering a package authorizes that component reference only. It does not exempt the package from
the [server-only contract](#module-resolution-and-packages): a registered package module that
asserts server-only still fails the client build. The plugin also accepts an optional `tsconfig`
(app-relative path of the tsconfig whose `paths` / `baseUrl` it follows when it resolves re-exports;
default `tsconfig.app.json`, then `tsconfig.json`).

The package must expose that named standalone Angular component through its public package exports.
Import the same export into the Server Component's `imports` array and mark the element explicitly:

```ts
import { Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";
import { ProductPickerComponent } from "@acme/angular-widgets";
import type { ProductView } from "@acme/angular-widgets";
import { ProductRepository } from "./product.repository";

@ServerComponent()
@Component({
  selector: "product-details",
  imports: [ProductPickerComponent, StrataClientBoundary],
  template: `<acme-product-picker
    [productView]="product"
    [strataClient]="{ productView: product }"
  />`,
})
export class ProductDetails {
  private readonly repository = inject(ProductRepository);
  protected readonly product: ProductView = this.repository.publicView("42");
}
```

The registration and named import must match exactly. Import aliases are supported. Unknown,
conflicting, malformed or unregistered references fail before the generated graph is committed. The
surrogate imports only the registered named export from the bare package specifier; Angular's normal
AOT linker processes the package. At runtime Strata reflects the component's public input names and
validates them before assigning props.

Package islands use the existing boundary protocol: flat primitive props remain v1 and structured
plain data uses v2. The example sends only a public `ProductView`; repositories, private fields and the
Server Component implementation stay in the server graph. Never put secrets in boundary props.
Packages are not crawled, and an unmarked package component remains outside the supported composition
contract. The package must be safe for both server rendering and the browser. In dev, edits to an
installed package require restarting Vite; package source files are not watched.

A hand-written `provideClientReferences` descriptor must own exactly `type` and `expectedSelector`; any other
own key (data property, accessor, symbol or non-enumerable) refuses the host as a `reference` failure, without
reading it. Registering a directive or a non-component fails the build where Angular can see it (a mismatched
selector, a plain class, two components on one selector); a registered directive builds and is refused when the
browser reflects it. After upgrading an installed package, rebuild; in dev, restart Vite (clean the cache or run
`vite --force` if you edited an installed file in place). See the
[installed-island qualification](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-installed-island-qualification.md).

This package-reference path is experimental and qualified only for the dependency tuple and package
shape listed under [Compatibility](#compatibility). It does not promise support for arbitrary Angular
libraries or export-condition layouts.

## Limitations (read these first)

| Area                                                                            | Status                                                                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Document navigation into a Server Component page                                | supported                                                                                                    |
| Buffered SSR (Nitro `node-server`, Cloudflare Pages/workerd)                    | supported                                                                                                    |
| Angular Router navigation into a new Server Component subtree                   | **unsupported** (SPA hydration renders the empty surrogate; use the `/navigation` link, navigator and guard) |
| Streaming SSR                                                                   | **unsupported**                                                                                              |
| Explicitly registered standalone package components as `[strataClient]` islands | **experimental; bounded to the qualified package shape**                                                     |
| `NgComponentOutlet` / dynamic `createComponent` in analysis                     | **unsupported** (invisible to the plugin)                                                                    |
| Content projection into islands                                                 | static content only; see [Composition support](#composition-support-at-a-glance)                             |
| Request-scoped Server Component context                                         | experimental: Angular `REQUEST_CONTEXT`                                                                      |
| Module-level state shared between the SSR bundle and Nitro code                 | **separate bundles**: each evaluates its own copy                                                            |
| Unexpected Angular render error during SSR                                      | HTTP 200 natively; **opt-in** generic HTTP 500 with the `/ssr` entry (buffered SSR only)                     |

The full list is under [Experimental restrictions](#experimental-restrictions).

## Compatibility

Qualified (what the repository's gates and the external packed-package consumer actually run):

- Angular **22.3.2**, Analog **2.9.8**, Nitro **2.14.0**, Vite **8.4.1** (since 2026-12-08)
- TypeScript **5.9.2** and **6.0.3** (declaration consumers)
- Node **22**, Nitro `node-server`, and Cloudflare/workerd (local, via wrangler 4.171.0)

Peer ranges are deliberately tied to evidence rather than to what might work:
`@angular/core` and `@angular/compiler` `^22.1.7`, `vite` `>=8.3.0 <9`, `typescript`
`^5.9.0 || ^6.0.0`. The lower bounds were qualified earlier (Angular 22.1.7, Analog 2.7.2, Vite 8.3.0)
and are no longer exercised: only the versions above are run today. Older Angular 22.0.x and Vite
8.0–8.2 were never qualified: the hydration path and the Vite environment-aware `hotUpdate` dev
integration have only been tested on the versions named here.

## Qualification

The repository's gates run production builds on Nitro `node-server` and local workerd (wrangler),
in Chromium, covering the graph split, hydration, navigation, failure and rollback, deployment
skew, `@defer` in islands, the server-only firewall, data confidentiality with positive controls,
the dev server, and a packed tarball installed outside the workspace. Reports are in the
repository under `docs/archive/research/`. Nothing here claims Safari, assistive technology or a particular
hosted deployment.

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

## Consumer setup

The configuration the packed-tarball gate
(`pnpm test:server-component-package-consumer`, `tests/server-component-package-consumer/fixture`)
installs and builds outside the workspace.

```ts
// vite.config.ts — a stock create-analog app plus the Strata plugin
import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: ["tslib"] }, // required: see below
  plugins: [
    // Before analog(): the surrogates must be in the Angular program when Analog reads its tsconfig.
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components", // in tsconfig.app.json `include`, gitignored
    }),
    analog(),
  ],
});
```

- **Analog 3** needs two more plugins than Analog 2: `plugins: [strataServerComponents({ … }), analog(), angular(), nitro()]`,
  with `angular` from `@analogjs/vite-plugin-angular` and `nitro` from `@analogjs/vite-plugin-nitro`, as
  `create-analog` writes them. Its `tsconfig.json` template no longer sets `"experimentalDecorators": true`: add it,
  or `vite` dev answers 500 with a `SyntaxError` for every page that renders a `@ServerComponent()`.
  The plugin says so when the dev server starts.
  `pnpm test:analog-latest` builds and runs the application `create-analog@latest` generates.
- Peers: `@angular/core` and `@angular/compiler` `^22.1.7`, `typescript` `^5.9.0 || ^6.0.0`, `vite`
  `>=8.3.0 <9` (see [Compatibility](#compatibility)). The optional `/navigation` entry additionally
  uses `@angular/common` and `@angular/router` `^22.1.7`. The package has no dependencies of its own
  and the emitted code imports no `tslib`.
- `ssr.noExternal: ["tslib"]` is an Analog/Nitro requirement, not the package's: `@ServerComponent()`
  makes TypeScript emit `__decorate` through `importHelpers`, and Nitro would otherwise trace
  `tslib.es6.mjs` while Node resolves `modules/index.js`.
- Using Angular `@defer`? Also define `ngServerMode: "true"` in `environments.ssr.define` (see
  [Angular `@defer`](#angular-defer-and-incremental-hydration)). Only for apps on the qualified
  `@defer` path; not needed otherwise.
- The plugin itself adds `optimizeDeps.include` (dev) and `ssr.noExternal` for the runtime package:
  installed from `node_modules` (not linked), Vite would externalize the partial-compiled runtime for
  Node SSR and Angular would fall back to the JIT compiler, which is not loaded.
- `src/generated/server-components` must be in the Angular tsconfig `include` and gitignored.
- Cloudflare Pages: `BUILD_PRESET=cloudflare-pages vite build`, as for the in-repo gates.
- `enabled` is optional and defaults to `true`, so a config that forgets it cannot silently ship Server
  Component implementations to the browser. Only `enabled: false` is the plain-SSR control build.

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
exists only when the app sets the [`buildId`](#deployment-compatibility) option; an old runtime ignores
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
[Failure and recovery](#failure-and-recovery).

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

Evidence: unit tests in `src/runtime/boundary-protocol.test.ts` and `src/runtime/hydration-plan.test.ts`.
The Analog fixture route `/server-component-boundaries` runs the positive path on Node and workerd,
and on Node the tampered-markup, rollback and invalid-SSR paths too (`pnpm test:server-components`,
`pnpm test:server-components:cloudflare`).

## Composition

Within a Server Component subtree:

- **Unmarked local Angular components remain server-owned.** An ordinary child, grandchild (any
  depth) or nested `@ServerComponent()` renders on the server only; neither it nor anything it
  imports or injects reaches the browser through the Server Component.
- **`[strataClient]` is the only browser boundary.** Its component, and only its component's own
  graph, enters the browser.

```ts
@ServerComponent()
@Component({ selector: "order-page", imports: [OrderDetails], template: `<order-details />` })
export class OrderPage {}

@Component({
  selector: "order-details", // ordinary: no decorator, server-owned through composition
  imports: [QuantityPicker, StrataClientBoundary],
  template: `<h2>{{ order.name }}</h2>
    <quantity-picker [strataClient]="{ quantity: order.quantity }" />`,
})
export class OrderDetails {}
```

Browser graph: `QuantityPicker` only. The plugin walks the Server Component's template; at each
element it resolves a local component through the _owning_ component's own `imports` (no global
registry). An element marked `[strataClient]` becomes a client reference and the walk stops
there: the client component's template is never inspected. An unmarked local component is walked
recursively, inside `@if`, `@for`, `@switch`, `@empty` and `@let` alike, from an inline `template`
or a relative `templateUrl`. The outer Server Component's surrogate owns every client reference
found below it, once each, in first-encounter order; `StrataIslandHost` already hydrates every
descendant boundary. A nested Server Component keeps its own surrogate, so importing it directly
from an ordinary page still works.

**Interactive bindings in server-owned templates fail the build**, because that code never runs in
the browser: `(click)`, `(submit)`, `(keydown.enter)`, `(window:resize)`, a custom output such as
`(quantityChanged)`, an output of a `[strataClient]` element handled by its server-owned parent,
two-way `[(ngModel)]`, and `host: { "(…)": … }` or `@HostListener` on a server-owned component or
a local directive it imports. The message names the file, line and column, the component and the
composition path, and points to `[strataClient]`. Rendering-only features stay valid: pipes,
interpolation, property/attribute/class/style bindings (`[value]` is not `(valueChange)`), and
control flow. Event handlers inside a `[strataClient]` component are its own and are never
inspected.

The build also fails on a composition cycle (the message lists the component path), on two local
imports declaring the same element selector, on two different client components hydrating as the
same element under one Server Component, on a `[strataClient]` element that resolves to no local
component, and on a `@ServerComponent()` marked `[strataClient]`.

Recursive analysis qualifies **local application components only**: declared in an app module
imported by a relative specifier. Package components (`@voltui/components`, …) are opaque: never
crawled, never client references; an event binding on their element in a server-owned template
still fails. Not supported, and failing the build: re-exports and barrels, local `NgModule`s,
composed components without a single custom element selector, and computed templates.

## Angular `@defer` and incremental hydration

Strata Server Components coexist with Angular incremental hydration inside explicit client
boundaries. Strata implements no defer scheduler, trigger or event replay. Two layers:

1. **Strata** hydrates each `[strataClient]` root when its Server Component host renders, after
   the protocol v1/v2 preflight. That is unchanged: the root is not hydrated lazily.
2. **Angular** owns every `@defer` block in that client component's own template: SSR main
   content, dehydrated until its hydrate trigger, its dependencies in a lazy chunk, event replay.

| Shape                                                                | Status      | Owner   | Evidence                                                                                                  |
| -------------------------------------------------------------------- | ----------- | ------- | --------------------------------------------------------------------------------------------------------- |
| `@defer` in a `[strataClient]` component's own template              | supported   | Angular | never inspected by the analyzer                                                                           |
| `hydrate on interaction` in a client island                          | supported   | Angular | lazy chunk only on the click; one click, one effect (replay); SSR DOM reused. Node, workerd, Relay        |
| `hydrate on viewport` in a client island                             | supported   | Angular | lazy chunk only when scrolled into view; SSR DOM reused. Node, workerd                                    |
| island with `@defer` under a server-owned child (nested composition) | supported   | Angular | parent and child absent from the browser; island eager; widget lazy                                       |
| `@defer` in a server-owned template (any trigger)                    | build error | —       | placeholder rendered and never replaceable, or hydrate triggers that can never complete                   |
| `[strataClient]` inside a server-owned `@defer`                      | build error | —       | measured: Strata hydrated the island on load, violating `hydrate on interaction`                          |
| `hydrate never` in a server-owned template, server-only content      | build error | —       | static only if SSR honours `hydrate never`; under Analog 2.7.2's default build it renders the placeholder |
| `hydrate never` around a `[strataClient]`                            | build error | —       | measured: no `ngh` written, Strata hydrated it anyway, rendered twice                                     |

Server-owned means the Server Component's template, and the template of every unmarked local
component it renders (any depth, nested Server Components included). The owner is absent from the
browser graph, so no browser code could run the block. The diagnostic names the file, line, column
and component path, gives the shape's reason, and points to `[strataClient]`:

```
src/app/orders/order-page.ts:12:5: @defer block in server-only component OrderDetails (rendered by
OrderPage → OrderDetails). The owning component is absent from the browser graph, so Angular cannot
run this defer block client-side. It contains the client boundary <quantity-picker>. Strata hydrates
every client boundary under a Server Component when the page loads, so this block's triggers
(hydrate on interaction) would not be honoured. Move the deferred behaviour inside a component
marked [strataClient] (its own template may use @defer and hydrate triggers, which Angular owns),
or render the server content directly.
```

Use `provideClientHydration()` alone: Angular 22 enables incremental hydration and event replay by
default. **Analog 2.7.2 needs one Vite setting** for any `@defer (hydrate …)` to render its main
content in SSR, because its production build defines `ngServerMode` as `false` for the SSR graph
too. The qualified applications keep it on Analog 2.9.7; whether 2.9.7 still needs it was not
re-measured:

```ts
// vite.config.ts
environments: { ssr: { define: { ngServerMode: "true" } } },
```

Without it, SSR renders the placeholder and runs `on viewport` on the server. Details, the measured
unsupported shapes and limitations: `docs/archive/research/server-component-defer-poc.md`.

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

Rejected shapes and their diagnostics are exercised against real production builds by
`pnpm test:server-component-server-only` (Analog fixture) and
`pnpm test:server-component-package-consumer` (packed tarball in an npm project).

Limits of this preview: only the root tsconfig file is watched in dev (a change in an extended file
needs a server restart); a Vite alias change is a `vite.config.ts` change and restarts Vite; the
Server Component analyzer still resolves component imports relatively only; a package that exposes
data without asserting server-only is not detected (packages are not crawled); and
`@analogjs/vite-plugin-angular` can keep a stale compile of a module that left its TypeScript
program. Under `vite` the scan runs again after every source edit (see [Dev server](#dev-server-vite)).
Checked by `pnpm test:server-component-server-only` (real production builds),
`pnpm test:server-component-dev` (live edits) and unit tests.

## Dev server (`vite`)

The graph is derived at `config()`, before Analog reads its tsconfig, exactly as in a build. Under
`vite` it is derived **again** after every source edit that can change it, so the generated
surrogates, the server-only set and the set of server-owned files never go stale. There is no
option for this: it is on whenever the plugin is `enabled`.

```
SERVER-OWNED CHANGE   →  regenerate the graph  →  ONE document reload  →  fresh SSR  →  islands hydrate
CLIENT-OWNED CHANGE   →  graph unchanged       →  the framework's own update path (Vite / Angular)
INVALID GRAPH EDIT    →  Strata diagnostic     →  the client graph fails closed
FIX                   →  graph regenerates     →  reload, no restart of Vite
```

**Why a Server Component edit reloads the document.** A Server Component's implementation is
deliberately absent from the browser graph: the browser only has its generated surrogate, an empty
component. There is nothing in the browser to hot-patch, so the only way to show the new
implementation is to render it again on the server, which is a new document. That is the dev
contract, not a fallback. Strata does not ship a Server Component HMR protocol, an HTML fragment
patcher or a client HMR runtime; the reload goes through Vite's own `full-reload` message.

What counts as server-owned (an edit reloads, even when no surrogate changes):

- the `@ServerComponent()` module, and every local component, directive and pipe it renders
  without `[strataClient]`, at any depth (nested Server Components included);
- their `templateUrl` files;
- a module that asserts `import "@strata-sc/server-components/server-only"` (or re-exports one).

A client island edit (its template, logic, styles) that leaves every surrogate and the server-only
set identical is **not** reloaded by Strata. What the framework does with it is the framework's:
under Analog's default (`liveReload: false`) Vite reloads the page for any Angular TypeScript edit;
with `liveReload: true` Angular's component HMR updates the island in place (same realm, state
kept). An edit that changes the graph (a boundary added, removed or swapped; a module becoming
server-only) is graph-changing wherever it was made, and reloads.

How it works, all through Vite 8's public API:

- **`hotUpdate`** (environment-aware; it also sees file creation and deletion, which
  `handleHotUpdate` does not). One watcher event is shared by every environment it visits: the
  graph is refreshed once, in the `client` environment's call, and the reload is sent once, from
  the last environment's call.
- **Transactional refresh.** Every source is read once, the whole next graph is analyzed in memory,
  and only if that succeeds are the generated files synchronized and the graph swapped in. An
  analysis error leaves the committed graph and the generated files exactly as they were.
- **Generated files** are synchronized, not recreated: an identical surrogate is not rewritten (no
  watcher event, no HMR churn), a changed one is, a surrogate whose Server Component is gone is
  deleted. The plugin ignores events from `generatedDir`, so its own writes never loop.
- **Order.** Regenerate, commit, invalidate the `client` environment's cached modules for the
  changed surrogates and for every module whose forbidden status flipped, and only then reload; when
  a surrogate was written, the reload waits for the watcher to report it (so Angular has compiled
  it), with a two-second fallback.
- **Fail closed.** While the sources cannot be analyzed into a graph, the committed server-only
  set is not trusted: the `client` environment refuses every module of the app (`sourceDir` and
  `generatedDir`) with the analyzer's own diagnostic, Vite's cached transforms are dropped so the
  refusal cannot be bypassed, and the diagnostic is logged and sent to Vite's error overlay. The
  next successful refresh reopens the graph and reloads the document.

```
[strata] The Server Component graph could not be refreshed, so the browser graph is closed until it can: …/dev-child.component.ts:12:5: @defer block in server-only component DevChildComponent (…)
```

**Live firewall.** The server-only rules of [Server-only modules](#server-only-modules) hold in dev:
a module that starts asserting server-only (or a barrel that starts re-exporting one) is refused to
the browser on the next request, by import, dynamic `import()`, `?raw` and `?url`, without
restarting Vite. The diagnostic names modules and the reason, never their contents.

**Temporal limit.** Marking a module server-only prevents _future_ browser loads; it cannot revoke
bytes the current page already received and executed. Strata ends that realm with the document
reload; it does not claim retrospective secrecy.

Limits: Strata reads `sourceDir`'s TypeScript and the `templateUrl` files the analysis reaches; a
module that a Server Component imports for its logic but that is neither a component, directive,
pipe nor server-only (a plain helper shared with client code) is not tracked, so editing it follows
the client path while the next server render picks it up. A graph that is invalid when `vite`
starts fails the start, as before. Analog's `liveReload: true` (off by default) keeps its edited
component modules from being re-evaluated in the SSR module runner for any component, with or
without Strata: Server Component dev is qualified with the default only; the `liveReload: true`
run in the gate covers client-island HMR coexistence. The graph refresh costs a few milliseconds
(median 7 ms on the Analog fixture, 4 ms on Relay, 2 ms on the website), a full scan with no
incremental state. Report: `docs/archive/research/server-component-dev-hmr.md`.

## Failure and recovery

Qualified for **buffered SSR + document navigation + `[strataClient]` hydration**, on Nitro `node-server`
and local workerd (`pnpm test:server-component-failures`,
[report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-failure-recovery.md)). The separate
`pnpm test:server-component-ssr-response` gate qualifies one consumer-owned expected-service
recovery pattern on the same runtimes ([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-ssr-response.md)).
The cases below describe the package contract and its failure boundaries:

| Case                          | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Server render error**       | Without the opt-in [`/ssr` contract](#opt-in-ssr-failure-contract-ssr): Angular and Analog's behaviour, not Strata's. A Server Component that throws while Angular renders it (constructor, injected provider, template) is reported to the server's `ErrorHandler` once. The response is **HTTP 200**: an empty router outlet when construction fails, a half-rendered component (no `data-strata-*` attribute on its boundary host) when a template binding fails. **HTTP 200 plus an empty shell is the current Angular/Analog buffered failure behaviour, not a Strata success response.** The browser then shows the page around an empty component, or the inert half-rendered DOM. Opting into the `/ssr` entry turns it into a generic HTTP 500 before the response is written (below); Strata never installs that implicitly. |
| **Expected service recovery** | Application-owned code may catch a typed, expected repository/domain failure before it reaches Angular, use Analog's public `RESPONSE` token to set an honest status, and render generic fallback HTML. The fixture proves 503 plus `cache-control: no-store` on Node and local workerd. This is not a package API and does not change the unexpected render-error contract.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Serialization error**       | `[strataClient]` rejects a class instance, nested object, `NaN`, … at SSR: one `StrataBoundaryError` to the server `ErrorHandler`, the value is never written, HTTP 200 with the rest of the component. The boundary host keeps `data-strata-client` and `data-strata-protocol` and has **no** `data-strata-props`; the browser refuses it at preflight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Boundary preflight**        | Per host, before anything exists: all boundaries valid or none. A validation failure reports the boundary position and reason; a host budget refusal reports the safe applicable limit with category `resource-limit`. In either case the failing host is inert (including its otherwise valid boundaries), its SSR DOM stays (same nodes), and one `StrataBoundaryError` goes to `ErrorHandler`. No props, DOM or payload are included.                                                                                                                                                                                                                                                                                                                                                                                               |
| **Hydration commit rollback** | `createComponent`, `setInput` or the first change detection (`ngOnInit`, template) throws: every island that host's commit created is destroyed (views detached), the SSR host elements are put back (same objects, same position), no `data-strata-hydrated`, and the component's own error goes to `ErrorHandler` once, unchanged (not relabelled).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Sibling-host isolation**    | One Server Component host is one hydration transaction. All-or-nothing is **per host**, not per page: host B failing leaves A and C hydrated and interactive.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Errors after hydration**    | After `data-strata-hydrated` an island is an ordinary Angular component. A throwing handler is Angular's and the application's; Strata does not roll back, destroy the host, retry or wrap it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Where errors are reported.** Strata registers no `ErrorHandler` and never replaces yours, unless the
server config opts into `provideStrataSsrFailureHandler` (below). A Strata-owned
hydration failure is thrown from the host's `afterNextRender` callback; Angular catches it per callback,
hands it to the application's `ErrorHandler` exactly once and does not rethrow (so Angular's default
handler logs it; it is neither silent nor an unhandled rejection or `window` error). An `ErrorHandler`
that itself throws is your decision.

The 0.13.0 browser qualification adds a real unknown-reference refusal through the existing preflight
on Chromium with Nitro Node and local workerd. It confirms one `reference` error and observer event,
no island creation, preserved SSR nodes and interactive sibling hosts. This is fixture evidence for
that negative case, not a browser compatibility guarantee or a completed M4 qualification; details
and remaining gaps are in the [browser integrity report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-browser-integrity-v014.md).

**Optional host observations.** An application can observe the terminal result of each host transaction
without replacing `ErrorHandler`:

```ts
import { provideStrataHydrationObserver } from "@strata-sc/server-components";

providers: [
  provideStrataHydrationObserver((event) => {
    if (event.outcome === "committed") console.info("Server Component committed", event);
    else console.warn("Server Component hydration refused", event);
  }),
];
```

The frozen event contains the public host selector, `committed` / `preflight-refused` /
`commit-failed`, discovered and committed boundary counts, an optional existing boundary category,
confirmed build-mismatch and recovery facts, and `elapsedMs`. Time covers Strata's boundary scan,
preflight and component commit (including rollback on failure); it is not network latency or a claim
that later change detection or Angular `@defer` has completed. Empty hosts report `committed` with
zero counts. A destroyed host whose scheduled attempt has not started reports nothing. Callback throws,
rejected promises and rejected thenables are consumed; notifications are synchronous and never awaited.
The event contains no props, URL, request data, DOM reference or exception. A reload begun by
`provideSkewRecovery({ reload: true })` can navigate before an observer's side effects complete, so
external delivery is not guaranteed. This observes only Strata's host commit transaction.

**Retry.** None. Hydration is attempted once per host lifecycle: no timer or retry. The optional
observation callback does not reschedule hydration. Destroying the host after a failure is safe and
reports nothing more. A new document is a new lifecycle with one fresh attempt.
Destroying the host after a failure is safe and reports nothing more. A new document is a new lifecycle
with one fresh attempt.

**Document navigation.** A plain-anchor navigation into a failing route is a new request and a new
realm with the same server contract; the old page's islands and DOM are gone. Back and re-entry are fresh
lifecycles (observed in Chromium as a new document, `back_forward`; no stale failed-host state, one report
per lifecycle). Angular Router navigation into a Server Component subtree remains unsupported.

**Version skew.** `data-strata-protocol` different from the browser runtime's: that host is inert with
its SSR DOM, one `StrataBoundaryError` (category `protocol`), sibling hosts hydrate. A protocol number
says nothing about the _application_: for a document and a script from different deployments, opt in to
the [build identity](#deployment-compatibility) below. Without it nothing recovers automatically.

**Streaming.** Unsupported and not qualified. Strata Server Components are qualified with buffered SSR
only; Analog's experimental streaming (`experimental.streaming`, `renderStream`) is not, and Strata does
not detect it. No failure-after-headers behaviour is defined.

There is no general `ErrorBoundary`, fallback template, `retry()` or other package recovery API yet.
Expected service recovery is application-owned and must catch only explicitly expected failures;
without the opt-in contract below, unexpected Angular render errors remain the HTTP 200 behavior above.

### Opt-in SSR failure contract (`/ssr`)

Experimental, **opt-in**, buffered SSR only ([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/ssr-failure-contract.md)).
Angular buffers a server render: the whole document exists before Analog writes a byte. The `/ssr`
entry uses that window. Two public seams, both required:

1. an application-level Angular `ErrorHandler` that records an error on **its own request's** response
   object, read through the host's public `RESPONSE` token, which you pass in;
2. a wrapper around the `render()` function your `main.server.ts` already exports. After the render
   settles, and before anything is committed, a recorded error or a rejected render replaces the
   document with a static HTTP 500 page.

The entry imports only `@angular/core`; it has no Analog, Nitro or H3 dependency and is never in the
browser graph. An application that does not import it renders exactly as before.

A production build prints one warning when its SSR graph contains Server Components and no module
in it imports this entry. The warning describes imports, which is all a build can see: it does not
know whether you handle render failures another way, and an import does not prove both halves are
wired (the runtime check below does that, per request). It never fails a build. If you keep the
host's behaviour on purpose, pass `ssrFailureContract: "ignore"` to `strataServerComponents()`.

```ts
// src/app/app.config.server.ts
import { mergeApplicationConfig } from "@angular/core";
import type { ApplicationConfig } from "@angular/core";
import { provideServerRendering } from "@angular/platform-server";
import { RESPONSE } from "@analogjs/router/tokens";
import { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";

import { appConfig } from "./app.config";

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(), provideStrataSsrFailureHandler(RESPONSE)],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

```ts
// src/main.server.ts
import "@angular/platform-server/init";
import { render } from "@analogjs/router/server";
import { withStrataSsrFailureContract } from "@strata-sc/server-components/ssr";

import { App } from "./app/app";
import { config } from "./app/app.config.server";

export default withStrataSsrFailureContract(render(App, config), {
  // Optional. The default writes one line per failed request with class names only:
  // [strata:ssr] unexpected render failure (TypeError; render); answered HTTP 500
  report: ({ phase, errorNames }) => logger.error({ phase, errorNames }, "ssr render failed"),
});
```

| Request                                                               | Response                                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Healthy render                                                        | unchanged: your status (200, or a 404 your not-found page sets), headers and complete HTML              |
| Error handled by your own code (`try`/`catch`, fallback markup)       | unchanged: it never reaches `ErrorHandler`                                                              |
| Unexpected error reaching `ErrorHandler` during the render            | **500**, `cache-control: no-store`, `STRATA_SSR_FAILURE_DOCUMENT` (or your static `failureDocument`)    |
| No route matches the URL, and nothing else failed                     | **404**, `cache-control: no-store`, `STRATA_SSR_NOT_FOUND_DOCUMENT` (or your static `notFoundDocument`) |
| Render rejection (bootstrap, `provideAppInitializer`, `render` threw) | the same 500                                                                                            |
| Broken integration (see below), healthy-looking or not                | the same 500, on **every** request, with a `[strata:ssr]` log line naming the fix                       |

On a failure the partial document, its hydration state (`ng-state`, `ngh`) and every Strata boundary
are discarded. Headers the failed render **added** are removed and headers it **changed** are restored,
so nothing it wrote (a tenant header, a cookie, a cacheable `cache-control`) is sent. The report
callback runs once per failed request; `errorNames` is safe to log, `errors` holds the original values
and is private (it may carry request or tenant data). A throwing reporter is ignored. A 404 is reported with
phase `not-found`; the default report does not log it.

Failure state is a non-enumerable slot on the response object, created when the wrapper starts and
removed before it returns: concurrent requests cannot see or clear each other's failure, and a failed
request does not affect the next one. Outside a wrapped render (in the browser, or an error after the
response was chosen) the handler keeps Angular's native behaviour.

The two halves prove they met on every render, so a broken integration fails loudly on the first
request instead of answering HTTP 200 for a failed page in production:

| Composition                                                                                 | Result                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Two copies of the package, this protocol (a shared library, a peer variant)                 | works: both halves use the request's own slot              |
| Wrapper without the provider, or the provider given the wrong token                         | refused: HTTP 500, phase `integration`                     |
| Provider without the wrapper                                                                | refused: the bootstrap rejects, the host answers its error |
| An application `ErrorHandler` registered after the provider in the server config            | refused: HTTP 500, phase `integration`                     |
| A copy older than this protocol (`@strata-sc/server-components` ≤ 0.16) next to a newer one | refused: HTTP 500                                          |

A copy that loads its own second `@angular/core` (a library left external to the SSR bundle) cannot reach
your application's `ErrorHandler`, so it also counts as a missing provider and is refused. Put such a
library in `ssr.noExternal`.

Two copies that are **both** ≤ 0.16 cannot be detected and answer HTTP 200 for a failed render: upgrade.
The inner function of `withStrataSsrFailureContract` must be a real Angular render; wrapping a cache of
finished documents counts as a render no handler took part in.

Not covered: streaming SSR (`renderStream`) and anything after the response is committed; errors after
hydration in the browser (they are Angular's and yours, as above); build-time server-only violations
(the build fails, nothing is served); an expected HTTP error, which stays your status.

An application `ErrorHandler` given **before** the provider is replaced by it; given **after**, it would
replace the provider, so every render is refused instead (`1.0.0-rc.0` and 0.15.x answered HTTP 200 for a
failed render there). Keep your `ErrorHandler` in the browser config and receive server failures through
`withStrataSsrFailureContract(render, { report })`. The production build also warns when the SSR build
imports only one of the two halves; it reads named imports of the entry, so a namespace import is not
seen.

## Deployment compatibility

Server Components are safe across a deployment only when the document and the browser script come from
the same application build. The boundary protocol (`1`/`2`) cannot tell: two different builds can speak
the same protocol while a client component's inputs, implementation or registry have changed. The
opt-in **build identity** closes that gap and nothing more. It is a deployment label chosen by you, not
a package version, not a content fingerprint and not a security boundary; it is public (it is written
into the document) and proves nothing about who produced the markup.

```ts
// vite.config.ts — one value per release, the same for the whole build
strataServerComponents({
  root: import.meta.dirname,
  sourceDir: "src/app",
  generatedDir: "src/generated/server-components",
  buildId: process.env["RELEASE_ID"], // e.g. "rel-2026.10.2": 1–64 chars of A–Z a–z 0–9 . _ : + -
});
```

```ts
// app.config.ts — optional; without it a mismatch is only reported
import { provideSkewRecovery } from "@strata-sc/server-components";

provideSkewRecovery({
  reload: true, // opt in to ONE bounded document reload per tab and window
  onMismatch: ({ browserBuildId, serverBuildId }) => report(browserBuildId, serverBuildId),
});
```

**How both artifacts get the same identity.** `buildId` becomes the compile-time constant
`__STRATA_BUILD_ID__` through Vite `define`, for every environment of that one build (client, `ssr`,
Nitro). There is no runtime lookup, no request state, no global and no generated server module. The
server writes it as `data-strata-build` on each client boundary host; the browser compares it
with its own before creating any `ComponentRef`. Your CI/CD must give **each distinct build its own
value** and must build the client and server artifacts of a release in one `vite build` (or pass the
same value to every part of a split build). Reusing a value for different code defeats the check: a
Git SHA alone is not enough if the same commit is built with different configuration, so combine it
with whatever else varies (`${GIT_SHA}-${CONFIG_HASH}`). It must never be a secret, a credential, a
request or user id.

**What the browser decides, per Server Component host (before anything is created):**

| Situation                                                   | Error (`category`)                                              | Hydrates    | Reload (if opted in) |
| ----------------------------------------------------------- | --------------------------------------------------------------- | ----------- | -------------------- |
| Same identity                                               | none                                                            | yes         | no                   |
| Browser has no identity (option off)                        | none: the attribute is ignored                                  | as before   | no                   |
| Both well-formed, **different**                             | `StrataBuildMismatchError` (`build-mismatch`)                   | no          | **yes, bounded**     |
| Browser has an identity, the host has none                  | `StrataBoundaryError` (`build-identity`)                        | no          | no                   |
| Host attribute empty, too long or not an identifier         | `StrataBoundaryError` (`build-identity`)                        | no          | no                   |
| Identity fine, protocol unsupported                         | `StrataBoundaryError` (`protocol`)                              | no          | no                   |
| Identity fine, bad props / unknown selector / unknown input | `StrataBoundaryError` (`props`/`reference`/`inputs`/`metadata`) | no          | no                   |
| A component constructor or `setInput` throws                | that error, unchanged                                           | rolled back | no                   |

Only a mismatch between two **well-formed** identities is treated as a deployment, and it is checked
first because in a mixed deployment the registry, the inputs and the protocol are exactly what cannot be
trusted to agree. A missing or malformed identity is reported, never acted on. Per-host all-or-nothing,
sibling isolation, rollback and the SSR DOM staying in place are unchanged; the error goes to your
`ErrorHandler` whether or not recovery ran (`error.recovery` says what happened: `disabled`,
`reloading`, `exhausted` or `storage-unavailable`). A diagnostic names the category and the two public
build ids, and never props, markup, paths or secrets.

**Recovery is off unless you ask.** With `provideSkewRecovery({ reload: true })` a confirmed mismatch
calls `location.reload()` of the current document, nothing else: the same URL, never a computed
redirect, no fetch, no patching. Because that replaces the whole document, every healthy island and any
unsaved state in it is lost, which is why it is opt-in. It is bounded by a counter in the tab's
`sessionStorage` (`strata:skew-recovery`: `{count, since}` only; no URL, no build id): by default one
reload per tab per five minutes (`maxReloads` 1–3, `windowSeconds` 30–3600), recorded before the reload
is requested and read back. Several refused hosts schedule one reload. If storage is blocked, does not
persist a write, or holds an implausible value, there is **no** reload (`storage-unavailable` /
`exhausted`) and the page stays in its inert server-rendered state. A reload that lands on the same
mismatch stops: the second document reports `exhausted`. An unrelated user reload inside the window
does not earn another automatic one.

**Deploying without breaking open documents.**

1. Give the release a new `buildId` and publish its hashed assets **before** its documents; keep the
   previous release's assets until old documents have aged out. Hashed asset names (the default) make a
   mixed pair unlikely; a stable entry URL, a cache that holds an old document, or a rolling deployment
   with a shared asset path make it real.
2. A document and its script from different builds: an open tab keeps its old script, and its next
   _document_ navigation is a new document with its own scripts. The check matters when those two
   disagree: it turns "a half-working page" into "an inert, correct server-rendered page, one
   error, and optionally one reload".
3. Rollback is a release like any other: roll back to a build **that was deployed with an identity**
   and keep that release's assets published. A rollback to a pre-identity build leaves open tabs with
   no way to tell (see below).
4. Watch `onMismatch`/the `ErrorHandler` rate during a rollout; a persistent rate means the CDN is not
   converging.

**What it cannot do.** A browser script built **before** `buildId` existed (including every script
already open when you first deploy this feature) does not read the attribute and behaves exactly as it
did: the first deployment cannot repair old clients. A newer document with an old script is not detected
by that old script, and an older document (no stamp) with a new script is refused as `build-identity`.
Reload is a full navigation: there is no partial patch, no service worker, no cross-tab coordination.
The attribute is editable client-side; the worst a tampered value achieves is one bounded reload of the
user's own document per window, no different from the user pressing reload.

Qualification: `pnpm test:server-component-deployment-skew` builds releases A and B (and a no-identity
release) of an external consumer from the packed tarball, serves a document of one with the script of
another, and runs the matrix on Nitro Node and local workerd (not a deployed Pages project). Report:
[docs/archive/research/server-component-deployment-skew-v08.md](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-deployment-skew-v08.md).

## Security

```text
SERVER-OWNED DATA                          [strataClient] DATA
does not cross implicitly.                 is explicitly browser-public.
```

A value a Server Component reads or uses (a repository, a credential, a connection string) does not
reach any public browser surface merely because the Server Component used it. Everything the
developer passes on purpose through `[strataClient]` is public browser data: Strata protects
implicit crossings and cannot know that a primitive string you pass is a business secret.

Three separate mechanisms, each with its own evidence:

- **Server-only import assertion** (module confidentiality). `import
"@strata-sc/server-components/server-only"` makes the build reject any browser import of the
  module ([Server-only modules](#server-only-modules)). This keeps the _module_ out of the browser
  graph; it says nothing about what a server-side module returns.
- **Protocol runtime validation** (boundary confidentiality). `[strataClient]` keeps flat primitive
  props on v1 and uses v2 for bounded nested JSON data. A repository, service, class instance,
  function, signal or other unsupported value that a cast smuggles in is rejected with a
  `StrataBoundaryError` before anything is serialized. Diagnostics can identify a structural path
  and category, but never print the rejected value.
- **Synthetic leak qualification.** `pnpm test:server-component-security` renders a Server
  Component that reads a server-only repository using a synthetic DATA canary and passes a PUBLIC
  control canary through `[strataClient]`. The DATA canary must be absent, in any of its encodings,
  from the raw SSR HTML (comments, inline scripts, `ng-state`, `ngh`, `data-strata-*`), response
  headers, the parsed boundary payload, the hydrated DOM before and after an interaction, every
  public network response, `dist/client` and `dist/analog/public` (including source maps), the
  browser's error surface and the output of a failed illegal-import build. The PUBLIC control must
  be present everywhere it deliberately crosses, and the DATA canary must be present in the server
  graph, so a clean scan cannot be a blind one. The same surfaces run on Nitro `node-server` and on
  local workerd.

Errors. Strata adds no exception filter. In the measured production builds (Node and workerd) a
Server Component that throws a secret-bearing error (plain, `Error.cause`, `AggregateError`) leaves
the public response carrying neither the message nor a stack nor a path: Angular answers HTTP 200
with an empty outlet (or, for a template error, a half-rendered component), exactly pinned in
[Failure and recovery](#failure-and-recovery); the status and log content are Angular's and Analog's. The server's own log does contain the
original error, because that is the operator's surface; redact it in your logging pipeline.

Not covered, and not claimed: production authentication, sessions, authorization APIs, tenant or
cache isolation, origin/CSRF rules, or a general request-scoped data API. A fixture-only synthetic
authorization qualification now exists at
`docs/archive/research/server-component-authorization-isolation.md` and is exercised by
`pnpm test:server-component-authorization`; it does not add a package API or change these limits.
The synthetic `REQUEST_CONTEXT` and service-isolation evidence is recorded in
`docs/archive/research/server-component-request-isolation.md`. The dev server's confidentiality beyond the
live firewall (see [Dev server](#dev-server-vite)), a real deployment, and secrets in logs or
third-party error reporters remain open. This is not a claim of complete application security.
Module-level state shared between Angular SSR and Nitro (`processSingleton` in Relay) is a
domain-state workaround, not request isolation, tenant isolation or a security boundary.

## Experimental restrictions

- One named `@ServerComponent()` class per module, stacked on `@Component({...})`.
- `selector` must be a string literal; `imports` entries must be plain identifiers bound by named
  imports.
- **Client references are explicit.** The plugin parses templates with `@angular/compiler`'s
  `parseTemplate`. Only a component on an element marked `[strataClient]` becomes a client
  reference (see Composition). Every other import (a server-only child component, a pipe, a
  directive, anything from a package) stays in the server graph.
- `template` must be a string literal, or `templateUrl` a relative path. A client component, or a
  local component composed under a Server Component, must have a single custom element selector
  and be declared in an app module imported by a relative specifier (`./x` → `./x.ts`).
  A package component is a client boundary only when registered in `clientComponents`.
- **Buffered SSR only.** Analog's experimental streaming is unsupported and not qualified (see
  [Failure and recovery](#failure-and-recovery)).
- Recursive composition is not supported: a cycle fails the build.
- `@defer` in a server-owned template fails the build (see
  [Angular `@defer`](#angular-defer-and-incremental-hydration)); a client component's own
  `@defer` is Angular's.
- Dynamic rendering (`NgComponentOutlet`, `ViewContainerRef.createComponent`) is invisible to the
  analysis; such a component is server-owned and any boundary it renders has no client reference.
- An ordinary component is server-owned only where a Server Component renders it. Imported
  directly by a client page, it is an ordinary browser component, with everything it imports.
- **Module-level server state is not shared with Nitro code.** Analog builds the Angular SSR
  bundle separately from Nitro's server bundle, so a module imported by both a Server Component
  and a controller (or any Nitro plugin/route) is evaluated twice, each copy with its own state.
  Keep such state in one process-wide instance (`globalThis` keyed by `Symbol.for(...)`, as
  Relay's `processSingleton` does) or in external storage.
- Relies on undocumented Angular hydration behaviour (hydrating a root onto an `ngh`-annotated
  host) and on Analog's Vite environment names (`client`).
- Dev server (`vite`): see [Dev server](#dev-server-vite) for the measured contract. The plugin
  adds the runtime package to `optimizeDeps.include`, because Analog links partial-compiled
  Angular libraries in dev only while pre-bundling them, and to `ssr.noExternal`, so an installed
  (not linked) copy is linked by Analog for Node SSR instead of falling back to the JIT compiler.
