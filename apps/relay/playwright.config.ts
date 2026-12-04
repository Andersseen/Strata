import { defineConfig, devices } from "@playwright/test";

// `pnpm test:relay:server-components` runs this suite against a server it
// already built and started by setting STRATA_RELAY_BASE_URL; otherwise
// Playwright builds and serves Relay itself.
const externalBaseUrl = process.env["STRATA_RELAY_BASE_URL"];
const port = Number(process.env["STRATA_RELAY_TEST_PORT"] ?? 4310);

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 30_000,
  use: {
    baseURL: externalBaseUrl ?? `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  ...(externalBaseUrl
    ? {}
    : {
        webServer: {
          command: "pnpm build && pnpm preview",
          env: { NITRO_PORT: String(port) },
          url: `http://127.0.0.1:${port}`,
          reuseExistingServer: false,
          timeout: 180_000,
        },
      }),
});
