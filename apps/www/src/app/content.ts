import { dependencies as recipeDependencies } from "../../../../examples/full-stack-recipe/package.json";

export const SERVER_COMPONENT_EXAMPLE = `import { Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { AddToCartComponent } from "./add-to-cart.component";
// product.repository.ts starts with:
//   import "@strata-sc/server-components/server-only";
import { ProductRepository } from "./product.repository";

@ServerComponent()
@Component({
  selector: "product-summary",
  imports: [AddToCartComponent, StrataClientBoundary],
  template: \`
    <h1>{{ product.name }}</h1>
    <p>{{ product.description }}</p>

    <add-to-cart
      [productId]="product.id"
      [strataClient]="{ productId: product.id }"
    />
  \`,
})
export class ProductSummary {
  // This class is left out of the browser bundle. The marked repository is also
  // refused if any browser code reaches it.
  private readonly products = inject(ProductRepository);

  protected readonly product = this.products.findById("42");
}`;

export const CLIENT_BOUNDARY_EXAMPLE = `import { Component, input, signal } from "@angular/core";

// An ordinary Angular component. Marked with [strataClient]
// by its server parent, it is the only part that hydrates.
@Component({
  selector: "add-to-cart",
  template: \`
    <button type="button" (click)="add()">Add to cart</button>
    <output>{{ count() }}</output>
  \`,
})
export class AddToCartComponent {
  readonly productId = input.required<string>();
  readonly count = signal(0);

  add() {
    this.count.update((count) => count + 1);
  }
}`;

export const CONTROLLER_EXAMPLE = `import { StrataAnalogHttpError, jsonResponse } from "@strata-sc/analog";
import type { StrataAnalogRequest } from "@strata-sc/analog";
import { Controller, Get, Post } from "@strata-sc/core";
import { z } from "zod";

const newUser = z.object({ name: z.string().min(1).max(80) });

@Controller("/api/users")
export class UsersController {
  @Get()
  list() {
    return [{ id: "1", name: "Ada" }];
  }

  @Get("/:id")
  findOne(request: StrataAnalogRequest) {
    if (request.params["id"] !== "1") throw new StrataAnalogHttpError(404, "not_found");
    return { id: "1", name: "Ada" };
  }

  @Post()
  async create(request: StrataAnalogRequest) {
    // Content type, size and shape are checked: 415, 413 or 400 otherwise.
    const input = await request.readValidatedJson(newUser);
    return jsonResponse({ id: "2", name: input.name }, { status: 201 });
  }
}`;

export const ANALOG_EXAMPLE = `import { registerControllers } from "@strata-sc/analog";
import { defineNitroPlugin } from "nitropack/runtime";
import { UsersController } from "../strata/users.controller";

export default defineNitroPlugin((nitroApp) => {
  registerControllers(nitroApp.router, [UsersController]);
});`;

export const METADATA_EXAMPLE = `import { getControllerDefinition } from "@strata-sc/core";
import { UsersController } from "./users.controller";

getControllerDefinition(UsersController);
// {
//   path: "/api/users",
//   routes: [
//     { method: "GET", path: "/", handler: "list" },
//     { method: "GET", path: "/:id", handler: "findOne" },
//     { method: "POST", path: "/", handler: "create" },
//   ],
// }`;

/**
 * The release candidate to evaluate: the version the documented recipe installs and is tested with.
 * `pnpm test:published-rc` compares it with npm's `rc` tag.
 */
export const RC_VERSION = recipeDependencies["@strata-sc/server-components"];

export const SERVER_COMPONENTS_INSTALL = `pnpm add -E @strata-sc/server-components@${RC_VERSION}`;

export const INSTALL_EXAMPLE = `# ${RC_VERSION} is a release candidate, not a stable release.
# Server Components
${SERVER_COMPONENTS_INSTALL}

# Controllers for Analog / Nitro
pnpm add -E @strata-sc/core@${RC_VERSION} @strata-sc/analog@${RC_VERSION}`;

export const VITE_CONFIG_EXAMPLE = `import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: ["tslib"] },
  plugins: [
    // Before analog(): surrogates must exist when Analog reads its tsconfig.
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components", // gitignored
    }),
    analog(),
  ],
});`;

export const TSCONFIG_EXAMPLE = `{
  "extends": "./tsconfig.json",
  "files": ["src/main.ts", "src/main.server.ts"],
  "include": [
    "src/**/*.d.ts",
    "src/app/pages/**/*.page.ts",
    // Without this line the build fails: the generated surrogates are not compiled.
    "src/generated/server-components/**/*.ts"
  ]
}`;
