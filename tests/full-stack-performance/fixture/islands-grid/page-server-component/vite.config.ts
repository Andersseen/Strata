import analog from "@analogjs/platform";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { defineConfig } from "vite";

// The documented consumer setup plus the one installed-library island, declared explicitly
// (README "External Angular package islands"). Otherwise identical to the variant config.
export default defineConfig(() => ({
  build: {
    target: ["es2020"],
    sourcemap: "hidden" as const,
  },
  resolve: {
    mainFields: ["module"],
  },
  ssr: {
    noExternal: ["tslib", "@strata-perf/widgets"],
  },
  plugins: [
    strataServerComponents({
      root: import.meta.dirname,
      sourceDir: "src/app",
      generatedDir: "src/generated/server-components",
      clientComponents: [
        {
          selector: "perf-counter",
          module: "@strata-perf/widgets",
          exportName: "PerfCounterComponent",
        },
      ],
    }),
    analog(),
  ],
}));
