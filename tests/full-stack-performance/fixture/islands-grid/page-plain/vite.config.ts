import analog from "@analogjs/platform";
import { defineConfig } from "vite";

// Identical to the Server Component arms' config except for the Strata plugin. The installed
// partial-compiled library is inlined into the SSR bundle so the Angular linker processes it (left
// external, Node loads its partial declarations and SSR fails for lack of the JIT compiler).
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
  plugins: [analog()],
}));
