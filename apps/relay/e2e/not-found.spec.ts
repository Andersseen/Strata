import { expect, test } from "@playwright/test";

import { collectAngularErrors } from "./angular-errors";

test("an unknown URL answers 404, not the failed-render 500", async ({ page, request }) => {
  const errors = collectAngularErrors(page);

  for (const path of ["/noexiste", "/noexiste/anidado"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }

  await page.goto("/noexiste");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  // The document's own 404 is the browser's only complaint.
  expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
  await page.getByRole("link", { name: "Back to Relay" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the page names an icon that exists, so browsers do not ask for /favicon.ico", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const icon = await page.locator('link[rel="icon"]').getAttribute("href");

  expect((await request.get(icon!)).headers()["content-type"]).toContain("image/svg+xml");
});
