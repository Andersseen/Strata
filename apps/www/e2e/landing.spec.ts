import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Angular's own runtime errors (hydration mismatches, NG0xxx codes, duplicate
// component or selector collisions). Unrelated console noise is not a failure.
const ANGULAR_ERROR = /hydrat|NG0\d{3}|duplicate|selector|multiple components match/i;

function collectAngularErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (
      (message.type() === "error" || message.type() === "warning") &&
      ANGULAR_ERROR.test(message.text())
    ) {
      errors.push(`console.${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

  return errors;
}

test("renders the SSR landing and supports its essential interactions", async ({ page }) => {
  const errors = collectAngularErrors(page);

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await expect(
    page.getByRole("heading", { name: /the server layer angular was missing/i }),
  ).toBeVisible();
  await expect(page.locator("volt-card.layer-card").first()).toHaveCSS(
    "border-top-left-radius",
    "11px",
  );
  await expect(page.locator("volt-tabs-list").first()).toHaveCSS(
    "background-color",
    "rgb(23, 28, 38)",
  );

  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  const codePanel = page.locator("strata-code-panel").first();
  await codePanel.getByRole("button", { name: "Copy" }).click();
  await expect(codePanel.getByRole("button", { name: "Copied" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("says it in six blocks, in this order, with one notice about the release", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  await expect(page.getByRole("main").locator("h1, h2")).toHaveText([
    "The server layer Angular was missing.",
    "Angular components that stay on the server.",
    "One decorator, one explicit boundary.",
    "Next to what Angular already does.",
    "Controllers, when you need HTTP.",
    "Four steps to the first island.",
  ]);

  // Who copies the first command must have seen it, and once is enough.
  const words = (await page.locator("body").innerText()).toLowerCase();

  expect(words.split("release candidate").length - 1).toBe(1);
  expect(words.match(/\bexperimental\b/g)).toHaveLength(1);

  // It was 13,851 px on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(8000);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});

test("opens the demonstration with what this build measured, and links both pages", async ({
  page,
  request,
}) => {
  const served = await (await request.get("/demos/markdown")).text();
  const own = (name: string) =>
    new RegExp(`data-page="${name}".*?<td[^>]*>([\\d.]+) KiB`, "s").exec(served)?.[1];

  await page.goto("/");
  const section = page.locator("#server-components");

  await expect(section.locator(".sc-saving")).toContainText(
    `${own("strata")} KiB instead of ${own("analog")} KiB.`,
  );
  await expect(section.getByRole("link", { name: "with Strata" })).toHaveAttribute(
    "href",
    "/demos/markdown",
  );
  await expect(section.getByRole("link", { name: "with Analog alone" })).toHaveAttribute(
    "href",
    "/demos/markdown-without-strata",
  );
});

test("compares Strata with what Angular already does", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#comparison");

  await expect(section.getByRole("columnheader")).toHaveText([
    "Question",
    "Angular SSR",
    "@defer + hydrate",
    "Strata",
  ]);
  await expect(section.getByRole("row", { name: /Server code by mistake/ })).toContainText(
    "Build error",
  );
  await expect(section.getByText(/Skip Strata when/)).toBeVisible();
  await expect(section.getByRole("link", { name: "Full comparison" })).toHaveAttribute(
    "href",
    "/docs/comparison",
  );
});

for (const [anchor, title] of [
  ["why", "Next to what Angular already does."],
  ["architecture", "Next to what Angular already does."],
  ["analog", "Controllers, when you need HTTP."],
  ["controllers", "Controllers, when you need HTTP."],
  ["server-components-code", "One decorator, one explicit boundary."],
  ["start", "Four steps to the first island."],
]) {
  test(`an old link to #${anchor} still arrives`, async ({ page }) => {
    await page.goto(`/#${anchor}`);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    await expect(page.getByRole("heading", { name: title })).toBeInViewport();
  });
}

test("no page ends with a call to action", async ({ page }) => {
  for (const path of ["/", "/docs/getting-started", "/demos"]) {
    await page.goto(path);
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByText("Build the next layer with us.")).toHaveCount(0);
  }
});

test("hydrates the Server Component's client island and nothing else", async ({ page }) => {
  const errors = collectAngularErrors(page);

  await page.goto("/");

  const section = page.locator("#server-components");
  const island = section.locator("strata-server-demo");
  const output = island.locator("output");
  const button = island.getByRole("button", { name: "Run interaction" });

  await expect(
    section.getByRole("heading", { name: /angular components that stay on the server/i }),
  ).toBeVisible();
  await expect(section.locator(".sc-node", { hasText: "→ browser" })).toHaveCount(1);

  // The island hydrated from the server-serialized props, as its own root.
  await expect(island).toHaveAttribute("data-strata-hydrated", "");
  await expect(page.locator("[data-strata-hydrated]")).toHaveCount(1);
  await expect(island).toContainText("ServerComponentsShowcase");
  await expect(island).toContainText("4 server-only modules");
  await expect(output).toHaveText("Interactions: 0");

  await button.click();
  await expect(output).toHaveText("Interactions: 1");

  await button.focus();
  await page.keyboard.press("Enter");
  await expect(output).toHaveText("Interactions: 2");

  expect(errors).toEqual([]);
});

const MENU = [
  ["Docs", "/docs"],
  ["Demos", "/demos"],
  ["Comparison", "/docs/comparison"],
  ["GitHub", "https://github.com/Andersseen/Strata"],
];

for (const width of [1280, 360]) {
  test(`the menu has the same four links at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    const button = page.getByRole("button", { name: "Menu", exact: true });

    if (width === 360) await button.click();
    else await expect(button).toBeHidden();

    const links = nav.getByRole("list").getByRole("link");

    await expect(links).toHaveText(MENU.map(([label]) => label));
    for (const [index, [, href]] of MENU.entries()) {
      await expect(links.nth(index)).toBeVisible();
      await expect(links.nth(index)).toHaveAttribute("href", href);
    }
  });
}

test("the phone menu opens and closes by touch and by keyboard", async ({ page }) => {
  const errors = collectAngularErrors(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  const button = page.getByRole("button", { name: "Menu", exact: true });
  const docs = page.locator("#site-menu").getByRole("link", { name: "Docs" });

  await expect(docs).toBeHidden();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(docs).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(docs).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();

  // A second press closes it, and so does a tap anywhere else.
  await button.click();
  await expect(docs).toBeVisible();
  await button.click();
  await expect(docs).toBeHidden();
  await button.click();
  await expect(docs).toBeVisible();
  await page.mouse.click(40, 700);
  await expect(docs).toBeHidden();

  await button.click();
  await docs.click();
  await expect(page).toHaveURL(/\/docs(\/|$)/);

  expect(errors).toEqual([]);
});

test("the install command can be copied on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  await page.getByRole("button", { name: "Copy install command" }).click();
  await expect(page.getByRole("button", { name: "Install command copied" })).toBeVisible();
});

test("serves the Doqs documentation inside the site shell", async ({ page }) => {
  const errors = collectAngularErrors(page);

  await page.goto("/docs/getting-started");

  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Strata home" })).toHaveAttribute("href", "/");

  await page.getByRole("link", { name: "Compatibility" }).first().click();
  await expect(page).toHaveURL(/\/docs\/compatibility$/);
  await expect(page.getByRole("heading", { level: 1, name: "Compatibility" })).toBeVisible();

  // Links from before the short landing point at a section that the comparison replaced.
  await page.goto("/#why");
  await expect(page.locator("#comparison")).toBeInViewport();

  expect(errors).toEqual([]);
});

test("reaches the documentation from the landing page in the same tab", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  await page.getByRole("link", { name: "Get started" }).click();

  await expect(page).toHaveURL(/\/docs\/getting-started$/);
});

test("answers an unknown page with a real 404", async ({ page }) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  const title = page.getByRole("heading", { level: 1, name: "Page not found" });

  await expect(title).toBeVisible();
  // As large as the other pages' titles, with somewhere to go and nothing to sell.
  expect(
    await title.evaluate((heading) => Number.parseFloat(getComputedStyle(heading).fontSize)),
  ).toBeGreaterThan(36);
  const main = page.getByRole("main");

  await expect(main.getByRole("link", { name: "Documentation" })).toHaveAttribute("href", "/docs");
  await expect(main.getByRole("link", { name: "Demos" })).toHaveAttribute("href", "/demos");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /no page at this address/i,
  );
});

test("the footer's links are easy to tap and lead to the right places", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");

  const links = page.getByRole("navigation", { name: "Footer" }).getByRole("link");
  const heights = await links.evaluateAll((all) =>
    all.map((link) => link.getBoundingClientRect().height),
  );

  expect(heights.length).toBeGreaterThan(10);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(24);
  await expect(links.filter({ hasText: "Volt UI" })).toHaveAttribute("href", "https://voltui.dev");
});

test("the island's button is one box, not a box inside another", async ({ page }) => {
  await page.goto("/");

  const button = page.getByRole("button", { name: "Run interaction" });
  const painted = await button.evaluate((element) => {
    const parent = element.parentElement!;

    return getComputedStyle(parent).backgroundColor;
  });

  expect(painted).toBe("rgba(0, 0, 0, 0)");
});

test("files named after their content are cached for good, and pages are not", async ({
  request,
}) => {
  const html = await request.get("/");
  const script = /assets\/index-[^"]+\.js/.exec(await html.text())![0];

  expect((await request.get(`/${script}`)).headers()["cache-control"]).toBe(
    "public, max-age=31536000, immutable",
  );
  expect(html.headers()["cache-control"] ?? "").not.toContain("immutable");
});

test("a file that is not there is never kept as the answer", async ({ request }) => {
  // While a deployment spreads, a browser can ask for a file that this server does not have yet.
  const missing = await request.get("/assets/index-not-there-yet.js");

  expect(missing.status()).toBe(404);
  expect(missing.headers()["cache-control"]).toBe("no-store");
});

test("the navigation marks where the reader is", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  const current = nav.locator("[aria-current]");

  for (const [path, label] of [
    ["/", null],
    ["/docs/getting-started", "Docs"],
    ["/docs/comparison", "Comparison"],
    ["/demos/markdown", "Demos"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    if (label === null) await expect(current).toHaveCount(0);
    else await expect(current).toHaveText(label);
  }

  await page.goto("/docs/getting-started");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await page.getByRole("link", { name: "Compatibility" }).first().click();
  await expect(page).toHaveURL(/\/docs\/compatibility$/);
  await expect(current).toHaveText("Docs");
});
