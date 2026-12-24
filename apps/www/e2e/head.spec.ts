import { expect, test } from "@playwright/test";

const ORIGIN = "https://strata.andersseen.dev";

const head = (html: string) => {
  const content = (pattern: RegExp) => pattern.exec(html)?.[1];

  return {
    title: content(/<title>([^<]*)<\/title>/),
    description: content(/<meta name="description" content="([^"]*)"/),
    canonical: content(/<link rel="canonical" href="([^"]*)"/),
    ogUrl: content(/<meta property="og:url" content="([^"]*)"/),
    ogTitle: content(/<meta property="og:title" content="([^"]*)"/),
    robots: content(/<meta name="robots" content="([^"]*)"/),
  };
};

test("every page of the sitemap is served with a head of its own", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  expect(urls.length).toBeGreaterThan(10);
  for (const url of urls) {
    const response = await request.get(url.replace(ORIGIN, ""));
    const { title, description, canonical, ogUrl, ogTitle, robots } = head(await response.text());

    expect(response.status(), url).toBe(200);
    expect({ canonical, ogUrl, ogTitle, robots }, url).toEqual({
      canonical: url,
      ogUrl: url,
      ogTitle: title,
      robots: undefined,
    });
    titles.add(title!);
    descriptions.add(description!);
  }
  expect(titles.size).toBe(urls.length);
  expect(descriptions.size).toBe(urls.length);
});

for (const path of ["/noexiste", "/docs/noexiste"]) {
  test(`${path} answers 404, claims no address and is not indexed`, async ({ request }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(404);
    expect(head(await response.text())).toMatchObject({
      title: "Page not found · Strata",
      canonical: undefined,
      ogUrl: undefined,
      robots: "noindex",
    });
  });
}

test("moving between documents in the browser updates the address", async ({ page }) => {
  await page.goto("/docs/getting-started/");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await page.getByRole("link", { name: "Compatibility" }).first().click();
  await expect(page).toHaveTitle("Compatibility · Strata");

  const canonical = page.locator('link[rel="canonical"]');

  await expect(canonical).toHaveAttribute("href", `${ORIGIN}/docs/compatibility/`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Compatibility · Strata",
  );
});
