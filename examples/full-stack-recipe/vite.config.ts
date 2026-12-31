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
