// vite.config.ts (Controllers only)
import analog from "@analogjs/platform";
import angular from "@analogjs/vite-plugin-angular";
import nitro from "@analogjs/vite-plugin-nitro";
import { defineConfig } from "vite";

// No Strata plugin: controllers are registered at runtime by the Nitro plugin in
// src/server/plugins/strata.ts and need no build step.
export default defineConfig(() => ({
  build: { target: ["es2020"] },
  resolve: { mainFields: ["module"] },
  plugins: [analog(), angular(), nitro()],
}));
