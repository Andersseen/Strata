---
title: "Getting started"
description: "Run a complete Strata application in ten minutes, then add its parts to your Analog app."
group: "Start here"
order: 1
---

<!-- Generated from docs/GETTING-STARTED.md by apps/www/scripts/public-docs.ts. Do not edit. -->

In about ten minutes: run a complete Strata application, see what each part does, and add the same parts to your
own Analog app. You need Node.js 22.

Strata is **experimental**. This guide installs `1.0.0-rc.5`, a release candidate for evaluation, not a stable
release. [Compatibility](/docs/compatibility) has the exact supported versions, the npm channels, the limits and the
full troubleshooting list.

## 1. Run it

[`examples/full-stack-recipe`](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/package.json) is the application this guide explains.
Copy it out of the repository and start it:

```bash
npx giget@latest gh:Andersseen/Strata/examples/full-stack-recipe strata-app
cd strata-app
npm install
npm run build
npm start
```

Open <http://localhost:3000>, follow the link to the product and press **Check availability**. The product was
rendered on the server and its code is not in the browser; only the button is interactive.

The code below is that application's, file by file. A test keeps the two identical.

## 2. Add Server Components to your app

Start from an [Analog](https://analogjs.org) 3 app: your own, or a new one from `npm create analog@latest`. An
[Analog 2](#analog-2) app needs less. Install the package with an exact version:

```bash
pnpm add -E @strata-sc/server-components@1.0.0-rc.5
```

**Put the plugin before `analog()`**, and keep `angular()` and `nitro()` after it:

```ts
// vite.config.ts
import analog from "@analogjs/platform";
import angular from "@analogjs/vite-plugin-angular";
import nitro from "@analogjs/vite-plugin-nitro";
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
    angular(),
    nitro(),
  ],
}));
```

**Let TypeScript compile the decorator.** Add `experimentalDecorators` to `compilerOptions` in `tsconfig.json`.
`create-analog` does not write it, and without it `vite` answers 500 in development, with a bare `SyntaxError`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true
  }
}
```

**Compile the generated files.** The plugin writes one browser surrogate per Server Component. Add them to
`include` in `tsconfig.app.json`, and `src/generated` to `.gitignore`:

```json
{
  "include": [
    "src/**/*.d.ts",
    "src/app/pages/**/*.page.ts",
    "src/generated/server-components/**/*.ts"
  ]
}
```

Without that line `vite build` fails with `[strata] AOT integrity`, naming the generated file.

### Analog 2

The same steps, with two differences: leave `angular()` and `nitro()` out of `vite.config.ts`, because `analog()`
includes them, and expect `experimentalDecorators` to be there already. The application of step 1 is an Analog 2 app.

## 3. Keep data on the server

Mark every module that holds server data or secrets with the `server-only` import. If browser code reaches it, the
build **fails**. A module you do not mark is not protected.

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

## 4. Render a Server Component with one island

`@ServerComponent()` keeps the class out of the browser. `[strataClient]` names what hydrates and the data it
receives. That data is public, like everything in the template. The class only runs on the server, so it can also
set the response status.

```ts
// src/app/products/product-details.server-component.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import type { OnInit } from "@angular/core";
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
export class ProductDetailsServerComponent implements OnInit {
  private readonly products = inject(ProductRepository);
  private readonly response = inject(RESPONSE, { optional: true });

  readonly productId = input.required<string>();

  protected readonly product = computed(() => this.products.findById(this.productId()));

  // This class only runs on the server, before the response is sent, so it can choose the status.
  ngOnInit(): void {
    if (!this.product() && this.response) this.response.statusCode = 404;
  }
}
```

The island is an ordinary Angular component:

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

## 5. Put it on a page

Server Components are reached with a real document request, not with Router navigation. Use a plain `href`; the
guard turns a Router link into a document request too.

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

## 6. Answer errors with the right status

By default Angular and Analog can answer HTTP `200` when a render fails. Two halves fix that; install both, and do
not add another `ErrorHandler` to the server config.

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

A failed render now answers a generic `500` that is never cached.

An unknown URL answers `404` with a plain "This page does not exist.". Add a page of your own to give it your
design; it also covers `/favicon.ico`:

```ts
// src/app/pages/[...not-found].page.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

// Every URL no other page claims, `/favicon.ico` included. Without this page the SSR failure
// contract still answers 404, with a document that only says the page does not exist.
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

## 7. Optional: add an HTTP controller

Controllers are separate packages. Skip them if native Nitro routes are enough for you.

```bash
pnpm add -E @strata-sc/core@1.0.0-rc.5 @strata-sc/analog@1.0.0-rc.5
pnpm add zod # or another Standard Schema library, for the validation below
```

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

`readValidatedJson()` takes any [Standard Schema](https://standardschema.dev): `{"quantity":2}` answers `201`,
`{"quantity":0}` answers `400`, and another content type `415`.

Register it on Nitro's router, beside your native routes:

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

Set `PUBLIC_ORIGIN` to your deployment's origin. Two things to know:

- Keep at least one native route in `src/server/routes/api`. Without that directory Analog removes the `/api`
  prefix and the controller answers `404`.
- Controllers use **standard** decorators, while Angular code uses `experimentalDecorators`. The recipe checks
  server code with its own [tsconfig files](/docs/controller-contracts#standard-decorators-and-type-checking).

## If something fails

| Symptom                                                                       | Cause and fix                                                                                                  |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `[strata] AOT integrity` names a file in `src/generated`                      | Add the generated folder to `include` in `tsconfig.app.json` ([step 2](#2-add-server-components-to-your-app)). |
| The build names a `server-only` module and the island that reaches it         | An island imports server code. Share only types with it.                                                       |
| Every page answers 500                                                        | One half of [step 6](#6-answer-errors-with-the-right-status) is missing.                                       |
| A page with a Server Component answers 500 in development, with `SyntaxError` | `experimentalDecorators` is missing in `tsconfig.json` ([step 2](#2-add-server-components-to-your-app)).       |
| The island renders but does not react                                         | Read the `StrataBoundaryError` in the browser console; it names the reason.                                    |

More cases are in [Compatibility](/docs/compatibility#troubleshooting).

## Next

- [Server Components](/docs/packages/server-components): props, installed package islands, development server.
- [Controller contracts](/docs/controller-contracts): validation, guards, lifetimes and cancellation.
- [Deploying on Node](/docs/deployment-node), or Cloudflare Pages with `BUILD_PRESET=cloudflare-pages vite build`.
