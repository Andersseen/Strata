// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { contentDir } from "../../../scripts/public-docs";
import { sitemapUrls } from "../../../scripts/sitemap";

import { canonicalUrl, PAGE_HEADS, SITE_ORIGIN } from "./pages";

const pagesDir = join(import.meta.dirname, "..", "pages");
/** Not pages of their own: the not-found page and the second versions of a page. */
const NOT_LISTED = /\[|__strata|without-strata/;
const paths = readdirSync(pagesDir, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".page.ts") && !NOT_LISTED.test(file))
  .map((file) => `/${file.replace(/\.page\.ts$/, "").replace(/(^|\/)index$/, "")}`)
  .sort();

describe("search metadata", () => {
  it("covers every page of the application", () => {
    expect(Object.keys(PAGE_HEADS).sort()).toEqual(paths);
  });

  it("has one title and one description per page, of a length results show", () => {
    const heads = Object.values(PAGE_HEADS);

    expect(new Set(heads.map(({ title }) => title)).size).toBe(heads.length);
    expect(new Set(heads.map(({ description }) => description)).size).toBe(heads.length);
    for (const { title, description } of heads) {
      expect(title.length, title).toBeLessThanOrEqual(65);
      expect(description.length, title).toBeGreaterThan(70);
      expect(description.length, title).toBeLessThanOrEqual(160);
    }
  });

  it("gives documentation the address Cloudflare Pages serves, without query or fragment", () => {
    expect(canonicalUrl("/docs")).toBe(`${SITE_ORIGIN}/docs/`);
    expect(canonicalUrl("/docs/getting-started/?a=1#install")).toBe(
      `${SITE_ORIGIN}/docs/getting-started/`,
    );
    expect(canonicalUrl("/demos/security/")).toBe(`${SITE_ORIGIN}/demos/security`);
    expect(canonicalUrl("/")).toBe(`${SITE_ORIGIN}/`);
  });

  it("lists every page and document in the sitemap", () => {
    const documents = readdirSync(contentDir, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".md"))
      .map((file) => `/docs/${file.replace(/\.md$/, "")}`);

    expect(sitemapUrls().sort()).toEqual(
      [...paths, "/docs", ...documents].map(canonicalUrl).sort(),
    );
  });
});
