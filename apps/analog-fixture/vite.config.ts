import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { join } from "node:path";

import { defineConfig } from "vite";

// The stock configuration from the official `create-analog` template (2.7.2):
// no Strata plugin, no decorator transform. One addition, for the SPEC-003
// Angular DI experiment: `@angular/compiler` is a side-effect import in a Nitro
// plugin, and Nitro tree-shakes bare imports unless they are declared here.
// Analog adds the same entry itself, but only when an app has server functions.
//
// The server-component graph PoC adds one plugin from the private, experimental
// @strata-sc/server-components package (not published, not public API);
// `STRATA_SERVER_COMPONENTS=off` builds the plain-SSR control.
// Its `@ServerComponent()` decorator makes TypeScript emit
// `tslib`'s `__decorate` (`importHelpers`), and Nitro's trace of `tslib` ships
// only `tslib.es6.mjs` while Node resolves `modules/index.js`, so SSR of that
// page fails at runtime unless `tslib` is bundled into the SSR output.
// See docs/archive/research/server-component-graph-poc.md.
export default defineConfig(() => ({
  build: {
    target: ["es2020"],
  },
  resolve: {
    mainFields: ["module"],
    // A Vite alias (mirrored by the `~app/*` tsconfig path, which Angular's
    // compiler needs) next to the `@app/*` tsconfig path: the server-only graph
    // checks (`pnpm test:server-component-server-only`) reach the same modules
    // through both resolution forms.
    alias: { "~app": join(import.meta.dirname, "src", "app") },
  },
  ssr: {
    noExternal: ["tslib"],
  },
  // Angular's server mode in the SSR graph. @analogjs/vite-plugin-angular 2.7.2
  // defines `ngServerMode` from `build.ssr`, which is false for the single
  // multi-environment build, and its SSR rewrite only patches files named
  // `core.mjs`; Angular 22 keeps the defer runtime in `_debug_node-chunk.mjs`.
  // Without this, SSR treats hydrate triggers as browser triggers: it renders
  // every `@defer (hydrate …)` placeholder and runs `on viewport` on the
  // server. See docs/archive/research/server-component-defer-poc.md.
  environments: { ssr: { define: { ngServerMode: "true" } } },
  plugins: [
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components",
      enabled: process.env["STRATA_SERVER_COMPONENTS"] !== "off",
      // Deliberate: this fixture pins what Angular and Analog answer for a failed render on their
      // own (`pnpm test:server-component-failures`). The contract is exercised by the full-stack
      // consumer fixture.
      ssrFailureContract: "ignore",
    }),
    analog({
      nitro: {
        moduleSideEffects: ["@angular/compiler"],
        timing: false,
        // A zoneless app has no `zone.js`, but the generated server-function module imports
        // `zone.js/node`; Node leaves it external and tree-shakes it, the Cloudflare preset
        // cannot. See docs/archive/research/analog-stream-lifecycle-v07.md.
        ...(process.env["BUILD_PRESET"] === "cloudflare-pages"
          ? {
              alias: {
                "zone.js/node": join(import.meta.dirname, "src", "server", "empty-zone.ts"),
              },
            }
          : {}),
      },
      // Off by default, as in the stock template (every Angular TypeScript
      // edit then reloads the page). `pnpm test:server-component-dev` also runs
      // `vite` with this on, to prove Strata leaves Angular's component HMR
      // alone for edits that do not touch the Server Component graph.
      liveReload: process.env["STRATA_DEV_LIVE_RELOAD"] === "on",
    }),
  ],
}));
