import { expect, test } from "@playwright/test";

/**
 * What a proxy in front of the site can break. CI runs this file against the deployed site; by hand:
 * `STRATA_WWW_BASE_URL=https://strata.andersseen.dev pnpm www:test:e2e deployed`
 *
 * Cloudflare's Email Address Obfuscation takes `package@version` for an address.
 */
for (const path of ["/", "/docs/getting-started/"]) {
  test(`${path} is served with its install commands intact`, async ({ page, request }) => {
    const served = await (await request.get(path, { headers: { accept: "text/html" } })).text();

    expect(served).not.toContain("__cf_email__");
    expect(served).not.toContain("/cdn-cgi/l/email-protection");
    expect(served).toMatch(/@strata-sc\/server-components@\d/);

    // Right after a deployment, the page and its files can come from servers that have different
    // versions for some seconds: load it again until it starts. A page that never starts still fails.
    test.setTimeout(90_000);
    await expect(async () => {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    }).toPass({ timeout: 60_000 });
    await expect(page.locator("body")).not.toContainText("[email");
  });
}

test("the install command on screen is the one the button copies", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  const shown = await page.locator(".install-chip code").innerText();

  await page.getByRole("button", { name: "Copy install command" }).click();
  await expect(page.getByRole("button", { name: "Install command copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown.trim());
  expect(shown).toMatch(/^pnpm add -E @strata-sc\/server-components@[\w.-]+$/);
});
