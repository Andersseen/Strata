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
