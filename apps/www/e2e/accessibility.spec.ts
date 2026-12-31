import { createRequire } from "node:module";

import { expect, test } from "@playwright/test";
import type { AxeResults } from "axe-core";

// Focused checks, not a WCAG audit: axe's automatic rules, names, landmarks, keyboard reach, direct
// documentation URLs, history navigation, theme and horizontal overflow.

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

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
  "/demos/markdown",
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

for (const width of [1280, 390]) {
  for (const theme of ["light", "dark"]) {
    test(`axe finds nothing at ${width}px in the ${theme} theme`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => localStorage.setItem("strata-theme", value), theme);

      const found: string[] = [];

      for (const path of [
        "/",
        "/docs",
        "/docs/getting-started",
        "/docs/compatibility",
        "/demos",
        "/demos/controllers",
        "/demos/server-components",
        "/demos/server-components/ownership",
        "/demos/server-components/composition",
        "/demos/security",
        "/demos/recovery",
        "/demos/markdown",
        "/demos/markdown-without-strata",
        "/docs/comparison",
        "/docs/packages/server-components",
        "/docs/packages/server-components-limits",
        "/noexiste",
      ]) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
        // The copy button, added after hydration, is what makes a scrolling code block focusable.
        await expect(page.locator(".doq-markdown pre:not(:has(button))")).toHaveCount(0);
        await page.addScriptTag({ path: axePath });
        const { violations } = await page.evaluate(() =>
          (globalThis as unknown as { axe: { run(): Promise<AxeResults> } }).axe.run(),
        );

        for (const { id, nodes } of violations) {
          found.push(`${path} ${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`);
        }
      }

      expect(found).toEqual([]);
    });
  }
}

test("the skip link reaches the content, documentation included", async ({ page }) => {
  for (const path of ["/", "/docs/getting-started", "/demos/server-components"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    await page.locator(".skip-link").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  }
});

test("counters are not announced on load, only once the reader uses the page", async ({
  page,
  request,
}) => {
  const path = "/demos/server-components";

  // An `output` is a live region unless it says otherwise.
  const served = (await (await request.get(path)).text()).match(/<output[^>]*>/g) ?? [];

  expect(served.length).toBeGreaterThan(0);
  for (const output of served) expect(output).toContain('aria-live="off"');

  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  const outputs = page.locator("output");

  for (const output of await outputs.all()) {
    await expect(output).toHaveAttribute("aria-live", "off");
  }
  await page.getByRole("button", { name: "Increase Approvals" }).focus();
  await expect(page.locator('[data-counter="Approvals"] output')).toHaveAttribute(
    "aria-live",
    "polite",
  );
});

test("a counter is announced when the reader was already there before it hydrated", async ({
  page,
}) => {
  // Islands hydrate after the page is shown, so the keyboard can reach a button before its counter.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.documentElement.hasAttribute("data-app-ready")) return;
      observer.disconnect();
      document.querySelector<HTMLElement>('[data-counter="Approvals"] button')?.focus();
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-app-ready"] });
  });
  await page.goto("/demos/server-components");

  await expect(page.locator('[data-counter="Approvals"] button:focus')).toHaveCount(1);
  await expect(page.locator('[data-counter="Approvals"] output')).toHaveAttribute(
    "aria-live",
    "polite",
  );
});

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
