import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const HEADINGS: Readonly<Record<string, RegExp>> = {
  "/": /the server layer angular was missing/i,
  "/docs/getting-started/": /getting started/i,
  "/demos": /./,
};

/** Playwright calls an element with `opacity: 0` visible, so the ancestors' opacity counts too. */
async function expectReadableHeading(page: Page, name: RegExp): Promise<void> {
  const heading = page.getByRole("heading", { level: 1, name });

  await expect(heading).toBeVisible();
  expect(
    await heading.evaluate((element) => {
      let opacity = 1;

      for (let node: Element | null = element; node; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
      }
      return opacity;
    }),
  ).toBe(1);
}

for (const [path, heading] of Object.entries(HEADINGS)) {
  test.describe(path, () => {
    test("is readable when its JavaScript never arrives", async ({ page }) => {
      await page.route("**/*.js", (route) => route.abort());
      await page.goto(path);
      await expectReadableHeading(page, heading);
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("is readable", async ({ page }) => {
        await page.goto(path);
        // Nothing runs in the page, so its computed styles are read from here.
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expect(page.locator("app-root")).toHaveCSS("visibility", "visible");
      });
    });
  });
}

for (const theme of ["dark", "light"]) {
  test(`hydration neither hides nor moves what the server sent (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem("strata-theme", value);

      const seen = { hidden: [] as string[], shift: 0 };
      const opacity = new WeakMap<Element, number>();
      const sample = () => {
        for (const element of document.querySelectorAll("main, main *")) {
          const now = Number(getComputedStyle(element).opacity);

          if ((opacity.get(element) ?? 0) === 1 && now < 0.5) {
            seen.hidden.push(`${element.tagName}.${element.getAttribute("class") ?? ""}`);
          }
          opacity.set(element, now);
        }
        requestAnimationFrame(sample);
      };

      requestAnimationFrame(sample);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          seen.shift += (entry as PerformanceEntry & { value: number }).value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      (window as unknown as { seen: typeof seen }).seen = seen;
    }, theme);

    // The script arrives after the first paint, as on a slow connection.
    await page.route("**/*.js", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    await page.waitForTimeout(500);

    const seen = await page.evaluate(
      () => (window as unknown as { seen: { hidden: string[]; shift: number } }).seen,
    );

    expect(seen.hidden).toEqual([]);
    expect(seen.shift).toBeLessThan(0.02);
  });
}
