import { join } from "node:path";

import analog from "@analogjs/platform";
import { doqPrerenderRoutes } from "@doqs/analog";
import { indexDoqSearch } from "@doqs/analog/search-index";
import { doqDeterministicMarkdown } from "@doqs/analog/vite";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import tailwindcss from "@tailwindcss/vite";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import type { Plugin } from "vite";
import { defineConfig } from "vite";

import { pageCost } from "./scripts/page-cost";
import { sitemap } from "./scripts/sitemap";
import { doqPaths } from "./src/doq.paths";

// Pages deploys one directory. Analog normally keeps the server and public
// output separate, so Cloudflare builds intentionally emit both into its
// upload directory: the generated `_worker.js` can serve the static assets.
const cloudflareOutput =
  process.env["BUILD_PRESET"] === "cloudflare-pages"
    ? { output: { dir: "dist/analog/public", publicDir: "dist/analog/public" } }
    : {};

// The landing dogfoods the private, experimental @strata-sc/server-components
// package the same way apps/analog-fixture qualifies it: the plugin runs
// before Analog and swaps each `@ServerComponent()` module for a generated
// surrogate (gitignored, under src/generated/) in the browser graph only.
//
// `ssr.noExternal: ["tslib"]`: the `@ServerComponent()` decorator makes
// TypeScript emit tslib's `__decorate` (`importHelpers`). Nitro's trace of an
// external `tslib` ships only `tslib.es6.mjs` while Node resolves
// `modules/index.js`, so SSR fails at runtime unless tslib is bundled.
// See docs/archive/research/server-component-graph-poc.md.
//
// The plugin is off (its plain-SSR control mode) under Vitest, where jsdom unit
// tests render the real Server Component in JIT, and for
// `STRATA_SERVER_COMPONENTS=off`, the control build that proves
// `pnpm test:www:server-components` can see a leak. That gate qualifies the
// browser/server graph split on production builds.
// Controllers use standard decorators, while the Angular program of this app compiles with
// `experimentalDecorators`. Their modules are therefore transpiled on their own, as in apps/relay.
function strataControllerDecorators(): Plugin {
  return {
    name: "www:strata-standard-decorators",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("/src/server/strata/") || !id.endsWith(".controller.ts")) return null;

      const result = transpileModule(code, {
        fileName: id,
        compilerOptions: {
          target: ScriptTarget.ES2022,
          module: ModuleKind.ESNext,
          verbatimModuleSyntax: true,
          sourceMap: true,
        },
      });

      return { code: result.outputText, map: result.sourceMapText ?? null };
    },
  };
}

/** Written by the build, from the same lists as the pages, so it cannot miss one. */
function sitemapFile(): Plugin {
  return {
    name: "www:sitemap",
    applyToEnvironment: (environment) => environment.name === "client",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap() });
    },
  };
}

async function indexSearch(): Promise<void> {
  await indexDoqSearch({ siteDir: join(import.meta.dirname, "dist/analog/public") });
}

export default defineConfig(() => ({
  build: {
    target: ["es2022"],
  },
  resolve: {
    mainFields: ["module"],
  },
  ssr: {
    noExternal: ["tslib"],
  },
  plugins: [
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components",
      enabled:
        process.env["VITEST"] === undefined && process.env["STRATA_SERVER_COMPONENTS"] !== "off",
    }),
    strataControllerDecorators(),
    tailwindcss(),
    analog({
      ssr: true,
      content: { highlighter: "prism" },
      prerender: { routes: async () => ["/", ...doqPrerenderRoutes(doqPaths)] },
      nitro: {
        ...cloudflareOutput,
        hooks: {
          // The index is made from the prerendered pages, and before the server is built: Nitro only
          // serves the files that are already in the public directory by then.
          "prerender:done": () => indexSearch(),
        },
        routeRules: {
          // Vite names these files after their content, so a new version is a new address.
          "/assets/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
          "/demos/performance": { redirect: { to: "/demos/markdown", statusCode: 301 } },
        },
      },
    }),
    doqDeterministicMarkdown(),
    sitemapFile(),
    pageCost(),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    include: ["src/**/*.spec.ts"],
  },
}));
