import { expect, test } from "@playwright/test";

const GUIDE = "/docs/packages/server-components";

test("an old link to a section that moved opens it on its new page", async ({ page }) => {
  await page.goto("/docs");
  await page.goto(`${GUIDE}#client-boundary-protocol`);

  await expect(page).toHaveURL(/\/server-components-api\/?#client-boundary-protocol$/);
  await expect(page.locator("#client-boundary-protocol")).toBeInViewport();

  // The old address leaves no step of its own in the history.
  await page.goBack();
  await expect(page).toHaveURL(/\/docs\/?$/);
});

test("a link to a section of the guide stays in the guide", async ({ page }) => {
  await page.goto(`${GUIDE}#quick-start`);

  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await expect(page.locator("#quick-start")).toBeInViewport();
  await expect(page).toHaveURL(/\/server-components\/?#quick-start$/);
});

test("the documentation can be searched, and nothing is downloaded for it before", async ({
  page,
}) => {
  const index: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/pagefind/")) index.push(request.url());
  });

  await page.goto("/docs/getting-started");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await page.getByRole("button", { name: /search/i }).click();
  expect(index).toEqual([]);

  await page.getByRole("searchbox").fill("server-only");
  const result = page.getByRole("dialog").getByRole("link").first();
  await expect(result).toBeVisible();
  await result.click();

  await expect(page).toHaveURL(/\/docs\/.+/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("on a phone the page index is closed until the reader opens it", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(GUIDE);
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  const link = page.locator(".doq-toc-links").getByRole("link", { name: "Consumer setup" });

  await expect(link).toBeHidden();
  await page.getByRole("button", { name: "On this page" }).click();
  await link.click();
  await expect(link).toBeHidden();

  // Where the page rests, not a section passing by: the index closes above it while it scrolls.
  await page.evaluate(async () => {
    for (let before = -1; before !== window.scrollY;) {
      before = window.scrollY;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  });
  await expect(page.getByRole("heading", { name: "Consumer setup" })).toBeInViewport();
});

test("the last page of the phone menu can be reached", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await page.goto("/docs/getting-started");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  await page.getByRole("button", { name: "Docs menu" }).click();
  const menu = page.getByRole("navigation", { name: "Docs", exact: true });

  // The groups the reader is not in start closed.
  await menu.getByText("Guides", { exact: true }).click();
  const last = menu.getByRole("link").last();

  await last.hover();
  await page.mouse.wheel(0, 2000);
  await expect(last).toBeInViewport({ ratio: 1 });
});
