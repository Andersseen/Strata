import { expect, test } from "@playwright/test";

// Focused checks, not a WCAG audit: names, landmarks, keyboard reach, direct documentation URLs,
// history navigation, theme and horizontal overflow.

for (const path of [
  "/",
  "/docs/getting-started",
  "/docs/controller-contracts",
  "/demos",
  "/demos/controllers",
  "/demos/server-components",
  "/demos/server-components/ownership",
  "/demos/server-components/composition",
  "/demos/security",
  "/demos/recovery",
  "/demos/performance",
]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${path} (${colorScheme}): named controls, one main heading, no page overflow`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const response = await page.goto(path);

      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

      const unnamed = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea")]
          .filter((element) => element.checkVisibility())
          .filter(
            (element) =>
              !(
                element.getAttribute("aria-label") ||
                element.getAttribute("aria-labelledby") ||
                element.getAttribute("title") ||
                element.textContent?.trim() ||
                element.querySelector("img[alt]:not([alt=''])") ||
                (element as HTMLInputElement).labels?.length ||
                element.getAttribute("placeholder")
              ),
          )
          .map((element) => element.outerHTML.slice(0, 160)),
      );

      expect(unnamed).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(1);
    });
  }
}

test("keyboard focus reaches a visible control and shows an indicator", async ({
  page,
  browserName,
}) => {
  // WebKit's default Tab order skips links, like Safari without full keyboard access.
  test.skip(browserName === "webkit");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");

  await expect(focused).toBeVisible();
  expect(await focused.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe(
    "none",
  );
});

test("documentation survives back, forward and homepage reentry", async ({ page }) => {
  await page.goto("/docs/getting-started");
  const title = page.getByRole("heading", { level: 1 });
  const guide = await title.innerText();

  await page.goto("/");
  await expect(page.locator("#server-components")).toBeVisible();
  await page.goBack();
  await expect(title).toHaveText(guide);
  await page.goForward();
  await expect(page.locator("#server-components")).toBeVisible();
});
