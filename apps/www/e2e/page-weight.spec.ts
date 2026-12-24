import { gzipSync } from "node:zlib";

import { expect, test } from "@playwright/test";

/**
 * Compressed JavaScript a first visit may download, in KiB. Above it, look for something that pages
 * not showing it import statically (the documentation engine was a third of this once), before
 * raising the number.
 */
const BUDGET_KIB: Readonly<Record<string, number>> = {
  "/": 220,
  "/demos": 215,
};

for (const [path, budget] of Object.entries(BUDGET_KIB)) {
  test(`${path} downloads at most ${budget} KiB of compressed JavaScript`, async ({ page }) => {
    const scripts = new Map<string, Promise<number>>();

    page.on("response", (response) => {
      if (response.request().resourceType() !== "script" || !response.ok()) return;
      // Compressed here, so the result does not depend on the server the suite runs against.
      scripts.set(
        response.url(),
        response.body().then((body) => gzipSync(body, { level: 9 }).length),
      );
    });
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    await page.waitForLoadState("load");

    const sizes = await Promise.all(scripts.values());
    const total = sizes.reduce((sum, size) => sum + size, 0) / 1024;

    test.info().annotations.push({ type: "JavaScript", description: `${total.toFixed(1)} KiB` });
    expect(sizes.length).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(budget);
  });
}
