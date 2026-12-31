---
title: "Server Components"
description: "Angular components that render on the server, with explicit client islands."
group: "Server Components"
order: 10
---

<!-- Generated from packages/server-components/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

Server Components for Angular and Analog. A `@ServerComponent()` is rendered on the server and its
implementation never enters the browser graph; interactivity comes from explicit `[strataClient]`
islands that Angular hydrates over the server-rendered DOM.

> **Pre-1.0.** The 1.0 line is available only as release candidates, for evaluation. A release
> candidate is not a stable release, and APIs may still change before 1.0.

Start with the [quick start](#quick-start). Look things up in the [API](/docs/packages/server-components-api#entries), the
[limits](/docs/packages/server-components-limits#limitations-read-these-first) and [troubleshooting](/docs/packages/server-components-troubleshooting#troubleshooting).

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
`/navigation`. A declared range is not a qualification: see [Compatibility](/docs/packages/server-components-limits#compatibility).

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

Every supported and experimental row is tested in a browser against a production build, on Nitro
`node-server` and local workerd. Every build error names the position in the template.

**Projected content.** The island does not know about server-rendered nodes in its slot: it keeps
them in place and never updates them. Treat them as static markup. The build checks the slots of
your own components, and of a package island by reading the compiled template the package ships.
When that template cannot be read, or a slot in it is conditional, projecting into the package
island is a build error instead of a guess.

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
Props are plain data only (see [Client boundary protocol](/docs/packages/server-components-api#client-boundary-protocol)).

The `server-only` import marks a module that must never enter the browser graph: importing it from
a client module or a worker, directly or dynamically, through a `?raw`/`?url` query or by
`new URL()`, fails the production build with a `[strata]` diagnostic. A barrel that re-exports a
marked module becomes server-only itself, in an installed package too. See
[Server-only modules](/docs/packages/server-components-api#server-only-modules).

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
the [server-only contract](/docs/packages/server-components-api#module-resolution-and-packages): a registered package module that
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
shape listed under [Compatibility](/docs/packages/server-components-limits#compatibility). It does not promise support for arbitrary Angular
libraries or export-condition layouts.

## Consumer setup

The complete configuration, as it is tested in an application outside this repository.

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
  `>=8.3.0 <9` (see [Compatibility](/docs/packages/server-components-limits#compatibility)). The optional `/navigation` entry additionally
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

**Live firewall.** The server-only rules of [Server-only modules](/docs/packages/server-components-api#server-only-modules) hold in dev:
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
run in the gate covers client-island HMR coexistence. The graph refresh is a full scan and costs
a few milliseconds (2 to 7 ms in the applications of this repository).
