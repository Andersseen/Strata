import { defineConfig, devices } from "@playwright/test";

// `pnpm test:www:server-components` runs this suite against servers it already
// built and started (Nitro node-server, then Wrangler's workerd) by setting
// STRATA_WWW_BASE_URL; otherwise Playwright builds and serves the site itself.
const externalBaseUrl = process.env["STRATA_WWW_BASE_URL"];

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  use: {
    baseURL: externalBaseUrl ?? "http://127.0.0.1:3000",
    trace: "retain-on-failure",
  },
  // Chromium is what CI and the qualification gates run. STRATA_ALL_BROWSERS=1 adds Playwright's
  // Firefox, WebKit and two mobile viewports (not a claim about Safari or physical devices).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(process.env["STRATA_ALL_BROWSERS"]
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
          { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
          { name: "mobile-webkit", use: { ...devices["iPhone 15"] } },
        ]
      : []),
  ],
  ...(externalBaseUrl
    ? {}
    : {
        webServer: {
          command: "pnpm build && node dist/analog/server/index.mjs",
          port: 3000,
          reuseExistingServer: !process.env["CI"],
        },
      }),
});
