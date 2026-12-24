---
title: "Getting started"
description: "What Strata publishes, what it needs, and where to begin."
group: "Start here"
order: 1
---

<!-- Generated from docs/GETTING-STARTED.md by apps/www/scripts/public-docs.ts. Do not edit. -->

Strata is **experimental**. `1.0.0-rc.0` is a release candidate for evaluation, not a stable release. Read
[Compatibility](/docs/compatibility) for exactly what is supported before depending on it. This page orients you
and never overrides that contract.

## What is published

| Package                                                                   | Role                                                                   |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [`@strata-sc/core`](/docs/packages/core)                           | `@Controller` and HTTP method decorators (standard decorators)         |
| [`@strata-sc/analog`](/docs/packages/analog)                       | Registers controllers on the Nitro router that Analog runs on          |
| [`@strata-sc/server-components`](/docs/packages/server-components) | Server Components with explicit `[strataClient]` islands, document SSR |
| [`@strata-sc/h3`](https://github.com/Andersseen/Strata/blob/main/packages/h3/package.json)                            | **Private, not published.** H3 v2 adapter, blocked upstream (SPEC-002) |

The three public packages are released together as one tuple, on two npm channels
([ADR-005](https://github.com/Andersseen/Strata/blob/main/docs/adr/005-npm-dist-tag-channels.md)):

| Channel      | Tuple                                                     | Use it for                           |
| ------------ | --------------------------------------------------------- | ------------------------------------ |
| `latest`     | core `0.2.2`, analog `0.13.0`, server-components `0.17.0` | existing 0.x applications            |
| `next`, `rc` | all three at `1.0.0-rc.0`                                 | evaluating the 1.0 release candidate |

`latest` stays on the 0.x line until a stable 1.0 is authorized; nothing moves it to a release candidate. `0.x`
releases may break in any minor.

## Install

Evaluate the release candidate with exact versions:

```bash
pnpm add -E @strata-sc/core@1.0.0-rc.0 \
  @strata-sc/analog@1.0.0-rc.0 \
  @strata-sc/server-components@1.0.0-rc.0
```

Keep the existing 0.x tuple with exact versions as well:

```bash
pnpm add -E @strata-sc/core@0.2.2 @strata-sc/analog@0.13.0 @strata-sc/server-components@0.17.0
```

**Why exact versions.** The contract covers one tuple, all three packages at the same `1.0.0-rc.N`. `@next`
is a moving pointer: a later `rc.N+1` moves it, and a later install would then mix or replace tuples behind
your back. `-E` writes the exact version into `package.json`, so a reinstall, a teammate and CI resolve the
tuple you evaluated. `@strata-sc/analog@1.0.0-rc.0` itself pins `@strata-sc/core@1.0.0-rc.0` exactly, so no
0.x copy can join the tuple. Commit the lockfile.

Install from the registry, never from a link to a checkout of this repository.

## Supported tuple, declared ranges and what is not supported

These are four different things. Only the first is a promise.

| What                     | Where it is defined                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Supported tuple**      | One exact framework tuple, below. Anything else is unqualified (`NO-OTHER`).                                                                                                                |
| **Declared peer ranges** | `@angular/*` `^22.1.7`, TypeScript `^5.9.0 \|\| ^6.0.0`, Vite `>=8.3.0 <9`: what npm accepts, not a support claim                                                                           |
| **Experimental**         | `EX-*` in [Compatibility](/docs/compatibility#experimental): `@defer`, `serverFn`, `streamResponse()`, observation hooks, Angular DI in controllers                                            |
| **Unsupported**          | `NO-*` in [Compatibility](/docs/compatibility#unsupported): streaming SSR, SPA subtree navigation, JIT integrations on workerd, the H3 v2 adapter, a TLS-terminating proxy in front of Node, … |

The next candidate is being prepared on a [newer tuple](/docs/compatibility#proposed-rc1-framework-tuple). It is
not supported until an RC is published on it.

**The supported tuple** ([RC0 support contract](/docs/compatibility#rc0-support-contract)):

| Component  | Version                                                                   |
| ---------- | ------------------------------------------------------------------------- |
| Node.js    | 22                                                                        |
| Angular    | 22.2.7 (every `@angular/*` package, `@angular/build` too)                 |
| Analog     | 2.9.7 (platform, Angular and Nitro Vite plugins); router 2.8.1            |
| Nitro, H3  | nitropack 2.13.6, h3 1.15.11                                              |
| Vite       | 8.3.8                                                                     |
| TypeScript | 6.0.3 or 5.9.2                                                            |
| Cloudflare | Wrangler 4.161.0, compatibility date `2026-09-21`, no compatibility flags |

Another Angular, even one npm accepts inside `^22.1.7`, is outside the contract until it is qualified.
Developing this repository itself needs Node.js `>=22.22.3` and pnpm `10.30.1`.

## Which part do you need?

| You have                                                                | Use                                                         |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| HTTP endpoints you want as decorated classes with guards and validation | **Controllers** (`core` + `analog`)                         |
| Pages whose data access and rendering code must not be sent to browsers | **Server Components**                                       |
| Both                                                                    | the application below                                       |
| A few endpoints, or plain server-rendered Angular pages                 | native Nitro routes and Angular SSR: you do not need Strata |

Strata does not replace Angular, Analog, Nitro or NestJS. Routing, authentication, authorization, validation
schemas and operations remain yours.

## A minimal application

[`examples/full-stack-recipe`](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/package.json) is the complete application: a
validated controller beside a native Nitro route, a Server Component reading a server-only repository, one
interactive island, document navigation and both halves of the SSR failure contract. `pnpm test:adoption-recipe`
copies it out of this repository, installs it from npm and verifies it on Node, local workerd and a real
browser. The code below is copied from it, and a test keeps the two identical.

Copy the directory, then:

```bash
npm install
npm run typecheck
npm run build
npm start
```

### 1. Versions and decorators

[`package.json`](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/package.json) pins the supported tuple exactly. Controllers use
**standard** decorators while Angular keeps `experimentalDecorators`, so server code is type-checked with its
own [tsconfig files](/docs/controller-contracts#standard-decorators-and-type-checking). A tool that compiles a
controller with legacy decorators breaks it at class definition; see Troubleshooting.

### 2. Build configuration

```ts
// vite.config.ts
import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { defineConfig } from "vite";

export default defineConfig(() => ({
  build: { target: ["es2020"] },
  resolve: { mainFields: ["module"] },
  // `@ServerComponent()` makes TypeScript emit tslib helpers; bundle them into the server.
  ssr: { noExternal: ["tslib"] },
  plugins: [
    // Must come before `analog()`.
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components",
      // One distinct label per deployment, never the package version.
      buildId: process.env["RELEASE_ID"],
    }),
    analog(),
  ],
}));
```

### 3. A validated controller

```ts
// src/server/products/products.controller.ts
import { StrataAnalogHttpError, jsonResponse } from "@strata-sc/analog";
import type { StrataAnalogRequest } from "@strata-sc/analog";
import { Controller, Get, Post } from "@strata-sc/core";
import { z } from "zod";

const reservation = z.object({ quantity: z.number().int().min(1).max(10) });

const PRODUCTS: Readonly<Record<string, { id: string; available: boolean }>> = {
  "42": { id: "42", available: true },
};

@Controller("/api/products")
export class ProductsController {
  @Get("/:id")
  findOne(request: StrataAnalogRequest) {
    return this.require(request);
  }

  @Post("/:id/reservations")
  async reserve(request: StrataAnalogRequest) {
    const product = this.require(request);
    // Validates content type, size and shape. `readJson<T>()` would only assert a type.
    const input = await request.readValidatedJson(reservation);

    return jsonResponse({ productId: product.id, quantity: input.quantity }, { status: 201 });
  }

  private require(request: StrataAnalogRequest) {
    const id = request.params["id"] ?? "";
    const product = Object.hasOwn(PRODUCTS, id) ? PRODUCTS[id] : undefined;

    if (!product) throw new StrataAnalogHttpError(404, "product_not_found");

    return product;
  }
}
```

`readValidatedJson()` accepts [Standard Schema](https://standardschema.dev). `{"quantity":2}` answers `201`;
`{"quantity":0}` or malformed JSON answers `400`, another content type `415`. See
[Controller contracts](/docs/controller-contracts) for ordering, lifetimes, cancellation and timeouts, and own
authorization in a guard before any repository read.

### 4. Registration beside native Nitro routes

```ts
// src/server/plugins/strata.ts
import { registerControllers } from "@strata-sc/analog";
import { defineNitroPlugin } from "nitropack/runtime";

import { ProductsController } from "../products/products.controller";

export default defineNitroPlugin((nitroApp) => {
  const publicOrigin = process.env["PUBLIC_ORIGIN"];

  registerControllers(nitroApp.router, [ProductsController], {
    // The only origin a same-origin or CSRF check may trust.
    ...(publicOrigin ? { publicOrigin } : {}),
    apiBoundary: {
      prefixes: ["/api"],
      // Declared so a wrong method on the native route answers an accurate 405.
      nativeRoutes: [{ path: "/api/health", methods: ["GET"] }],
    },
  });
});
```

```ts
// src/server/routes/api/health.get.ts
import { defineEventHandler } from "h3";

// A native Nitro route beside Strata controllers. Nitro serves it; Strata does not.
export default defineEventHandler(() => ({ status: "ok" }));
```

Set `PUBLIC_ORIGIN` to your deployment's origin. It is the only origin a same-origin or CSRF check may trust;
`X-Forwarded-*` and `Forwarded` are never trusted.

### 5. A server-only dependency

```ts
// src/app/products/product.repository.ts
import "@strata-sc/server-components/server-only";

import { Injectable } from "@angular/core";

// A synthetic stand-in for server-owned data. It is used to compute a public value and is
// never returned. Real secrets belong in your platform's secret store, not in source.
const SUPPLIER_CONTRACTS: Readonly<Record<string, string>> = {
  "42": "STRATA_RECIPE_SECRET_CANARY_7D1A9C44E2B0",
};

export interface PublicProductView {
  readonly id: string;
  readonly name: string;
  readonly tier: "premium" | "standard";
}

@Injectable({ providedIn: "root" })
export class ProductRepository {
  findById(id: string): PublicProductView | undefined {
    const contract = Object.hasOwn(SUPPLIER_CONTRACTS, id) ? SUPPLIER_CONTRACTS[id] : undefined;

    if (!contract) return undefined;

    return { id, name: "Product 42", tier: contract.length > 20 ? "premium" : "standard" };
  }
}
```

### 6. A Server Component

```ts
// src/app/products/product-details.server-component.ts
import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ProductAvailabilityComponent } from "./product-availability.component";
import { ProductRepository } from "./product.repository";

@ServerComponent()
@Component({
  selector: "product-details",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductAvailabilityComponent, StrataClientBoundary],
  template: `@if (product(); as product) {
      <article>
        <h1>{{ product.name }}</h1>
        <p id="tier">Tier: {{ product.tier }}</p>
        <!-- Everything inside [strataClient] is public browser data. -->
        <product-availability [productId]="product.id" [strataClient]="{ productId: product.id }" />
      </article>
    } @else {
      <p id="not-found">Product not found</p>
    }`,
})
export class ProductDetailsServerComponent {
  private readonly products = inject(ProductRepository);

  readonly productId = input.required<string>();

  protected readonly product = computed(() => this.products.findById(this.productId()));
}
```

### 7. An interactive island

```ts
// src/app/products/product-availability.component.ts
import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";

// The interactive island: an ordinary component. It reaches the server only over public HTTP.
@Component({
  selector: "product-availability",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" [disabled]="loading()" (click)="refresh()">
      Check availability
    </button>
    <output aria-live="polite">{{ status() }}</output>`,
})
export class ProductAvailabilityComponent {
  readonly productId = input.required<string>();

  protected readonly status = signal("Not checked");
  protected readonly loading = signal(false);

  protected async refresh(): Promise<void> {
    this.loading.set(true);

    try {
      const response = await fetch(`/api/products/${encodeURIComponent(this.productId())}`);

      if (!response.ok) {
        this.status.set(`Error ${response.status}`);
        return;
      }

      const product = (await response.json()) as { readonly available: boolean };
      this.status.set(product.available ? "Available" : "Unavailable");
    } catch {
      this.status.set("Network error");
    } finally {
      this.loading.set(false);
    }
  }
}
```

### 8. The SSR failure contract: both halves

Without it, a render that fails can still answer HTTP `200`.

```ts
// src/app/app.config.server.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { mergeApplicationConfig } from "@angular/core";
import type { ApplicationConfig } from "@angular/core";
import { provideServerRendering } from "@angular/platform-server";
import { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";

import { appConfig } from "./app.config";

const serverConfig: ApplicationConfig = {
  // Half 1 of the SSR failure contract. Half 2 is the wrapper in main.server.ts.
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

// Half 2 of the SSR failure contract. Half 1 is the provider in app.config.server.ts.
export default withStrataSsrFailureContract(render(App, config), {
  // `errorNames` is safe to log. `errors` is private and is deliberately not read here.
  report: ({ phase, errorNames }) => {
    console.error(`[ssr] render failed (${phase}): ${errorNames.join(", ")}`);
  },
});
```

An unexpected render failure now answers a generic `500` with `Cache-Control: no-store`, without the partial
document or the headers the failed render wrote. It is opt-in and covers buffered SSR only. Errors your own
code handles are untouched. Do not add a second application `ErrorHandler`.

**Add a not-found page with it.** Angular's router reports an unknown URL as an error, so without a page that
claims it the contract answers `500`, for `/favicon.ico` too. This page answers `404`:

```ts
// src/app/pages/[...not-found].page.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

// Every URL no other page claims, `/favicon.ico` included. Without this page the router throws
// for them, and the SSR failure contract answers 500 as for any other failed render.
@Component({
  selector: "app-not-found-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main>
    <h1>Page not found</h1>
    <a href="/">Home</a>
  </main>`,
})
export default class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE, { optional: true });

    if (response) response.statusCode = 404;
  }
}
```

### 9. Document navigation

Server-owned routes are reached with a real document request: a plain `href`, and for Angular Router links the
guard on the route.

```ts
// src/app/pages/products.[id].page.ts
import type { RouteMeta } from "@analogjs/router";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { strataDocumentNavigationGuard } from "@strata-sc/server-components/navigation";

import { ProductDetailsServerComponent } from "../products/product-details.server-component";

// A later Angular Router activation of this route becomes a real document request.
export const routeMeta: RouteMeta = {
  canActivate: [strataDocumentNavigationGuard],
};

@Component({
  selector: "app-product-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductDetailsServerComponent],
  template: `<main>
    <product-details [productId]="id" />
    <a href="/">Home</a>
  </main>`,
})
export default class ProductPage {
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id") ?? "";
}
```

## What stays confidential

- Mark every module that holds server data or secrets (repositories, secret loaders, database and API
  clients) with `import "@strata-sc/server-components/server-only"`. A browser build that reaches a marked
  module, directly, transitively, dynamically, through a barrel or a package, **fails**.
- **Unmarked modules are not protected** (`NO-UNMARKED`). A Server Component's own implementation is not sent
  to the browser, but an unmarked helper that an island also imports will be.
- Everything passed through `[strataClient]`, returned by an endpoint or written into the template is public.
- Files in `public/` and other statically copied assets are published as they are; the import check never sees
  them.
- Your platform's secret store, logs and response headers are outside Strata.

Verify your own build as the recipe's test does: put a synthetic canary in the server-owned data, search the
browser output (including source maps and copied files), the HTML and API responses, then leak it on purpose
and confirm your search finds it.

## Build, verify and upgrade

- **Node:** `vite build`, then `node dist/analog/server/index.mjs`.
- **Cloudflare Pages:** `BUILD_PRESET=cloudflare-pages vite build`, compatibility date `2026-09-21`, no flags.
  Angular DI in controllers and `serverFn` need JIT, which workerd does not run (`NO-JIT-WORKERD`).
- **Upgrade:** change all three versions at once and deploy with a new `RELEASE_ID`; opt into
  `provideSkewRecovery({ reload: true })` for tabs on the previous build
  ([deployment compatibility](/docs/packages/server-components#deployment-compatibility)).
- **Roll back:** redeploy the retained previous build and keep every retained release's hashed assets
  available ([Deploying on Node](/docs/deployment-node)). Never unpublish a version from npm.

## Troubleshooting

| Symptom                                                                                                  | Cause and fix                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It installs, but behaves differently from these docs                                                     | **Unsupported Angular.** npm accepts any `@angular/*` inside `^22.1.7`; only 22.2.7 is qualified. Pin every `@angular/*` to 22.2.7.                                                                                                                                                                                                                                                 |
| `npm ls @strata-sc/core` shows two versions, or a `0.x` beside an RC                                     | **Wrong package tuple.** Install all three at the same exact version with `-E`. A mix of RC and `0.x` is outside the contract.                                                                                                                                                                                                                                                      |
| Every SSR page answers 500 (phase `integration`) after adding a library                                  | **Duplicate installation.** `/ssr` refuses a `@strata-sc/server-components` copy ≤ 0.16 next to a newer one, and a library that loads its own second `@angular/core` (add it to `ssr.noExternal`). Deduplicate so `npm ls` shows one copy of each (`NO-DUPLICATES`).                                                                                                                |
| Every SSR request answers HTTP 500, or the server bootstrap is rejected                                  | **Missing SSR integration half.** A wrapper without `provideStrataSsrFailureHandler` fails every request; a provider without a compatible wrapper rejects the bootstrap. Register both ([step 8](#8-the-ssr-failure-contract-both-halves)).                                                                                                                                         |
| A failed render answers HTTP 200 with an empty component                                                 | **Neither SSR half is registered.** That is Angular and Analog's buffered behaviour; add both halves ([step 8](#8-the-ssr-failure-contract-both-halves)).                                                                                                                                                                                                                           |
| `vite build` fails naming a server-only module and the island that reaches it                            | **Server-only import violation.** An island's graph reaches a module marked `server-only` (directly, through an alias, a barrel or a package). Share only DTO types with islands; move the import to the Server Component.                                                                                                                                                          |
| An island renders but never becomes interactive; `ErrorHandler` reports `StrataBoundaryError`            | **Hydration refusal.** Preflight refused that host (invalid or over-budget props, an unknown client reference). The whole host stays inert and its SSR DOM is kept; the error's `category` names the reason. Observe it with `provideStrataHydrationObserver`.                                                                                                                      |
| `StrataBuildMismatchError` (`build-mismatch`), and the page reloads once                                 | **Build identity mismatch.** The document and the browser script come from different deployments. Expected during a rollout with `provideSkewRecovery({ reload: true })`; persistent mismatches mean old documents are cached or assets are not retained.                                                                                                                           |
| A same-origin or CSRF check rejects real users, or accepts a spoofed host                                | **Incorrect `publicOrigin`.** Without it, `request.url.origin` describes the connection (behind a proxy, its plain `http://` hop). Set `publicOrigin` to the public origin and compare only with it ([step 4](#4-registration-beside-native-nitro-routes)).                                                                                                                         |
| `TypeError: Cannot read properties of undefined (reading 'metadata')` when a controller class is defined | **Legacy decorators.** The controller was compiled with `experimentalDecorators: true`, so `@Controller` received no decorator context. Compile server code with standard decorators ([step 1](#1-versions-and-decorators)).                                                                                                                                                        |
| `@Get() can only decorate methods with a string name.` on an ordinary public method                      | **Legacy decorators**, as above: the method decorator received a property key instead of a context. The message is misleading in `1.0.0-rc.0`; the fix is the same.                                                                                                                                                                                                                 |
| A controller using Angular DI or `serverFn` fails on Cloudflare Pages                                    | **Unsupported workerd JIT integration** (`NO-JIT-WORKERD`). It fails safely; use a plain TypeScript `controllerFactory` on workerd.                                                                                                                                                                                                                                                 |
| A controller registered under `/api` answers 404, and the server log shows the path without `/api`       | **Analog's API middleware.** Without a `src/server/routes/api` directory, Analog strips the `/api` prefix and forwards the request, so `/api/users` is looked up as `/users` and the controller is never reached. Add a native route in that directory (the `health.get.ts` of [step 4](#4-registration-beside-native-nitro-routes) is enough) so Nitro's own router serves `/api`. |
| `vite build` warns that no module imports `@strata-sc/server-components/ssr`                             | **The SSR failure contract is not imported.** The build read the imports of the SSR graph, nothing more. Register both halves ([step 8](#8-the-ssr-failure-contract-both-halves)), or pass `ssrFailureContract: "ignore"` to the plugin to keep Angular and Analog's behaviour on purpose.                                                                                          |

## Pick a path

1. **HTTP controllers in an Analog app**: [Controllers and server integrations](/docs/integrations), then the
   [Analog adapter reference](/docs/packages/analog).
2. **Server Components**: [Server Components](/docs/integrations#server-components), then the
   [package reference](/docs/packages/server-components), including the
   [server-only recipe](/docs/packages/server-components#server-only-recipe) and
   [external Angular package islands](/docs/packages/server-components#external-angular-package-islands).
3. **The design**: [Architecture](https://github.com/Andersseen/Strata/blob/main/docs/ARCHITECTURE.md), [Vision](https://github.com/Andersseen/Strata/blob/main/docs/VISION.md) and the accepted
   [ADRs](https://github.com/Andersseen/Strata/blob/main/docs/README.md#accepted-decisions).

The package READMEs on npm are the copies inside the published tarballs. Where they and this page differ on
versions, this page and [Compatibility](/docs/compatibility) are current.

## Run the repository locally

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

Examples that exercise the packages in a real Analog application:

| Application                                                  | Purpose                                                                                              | Run                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------ |
| [`apps/www`](https://github.com/Andersseen/Strata/blob/main/apps/www/package.json)                       | Official website; its homepage dogfoods one Server Component. Deployed to Cloudflare Pages.          | `pnpm www:dev`     |
| [`apps/relay`](https://github.com/Andersseen/Strata/blob/main/apps/relay/package.json)                   | Private, local-only operations console using controllers and Server Components. Not deployed.        | `pnpm relay:dev`   |
| [`apps/analog-fixture`](https://github.com/Andersseen/Strata/blob/main/apps/analog-fixture/package.json) | Test fixture behind `pnpm test:analog`, `pnpm test:server-components` and the navigation experiments | `pnpm test:analog` |

Qualification commands are described in [Testing strategy](https://github.com/Andersseen/Strata/blob/main/docs/TESTING.md).
