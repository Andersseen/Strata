import { canonicalUrl, PAGE_HEADS } from "../src/app/seo/pages";
import { doqPaths } from "../src/doq.paths";

import { PUBLIC_PAGES } from "./public-docs";

/** Every page search engines should know: the application's own and the documentation. */
export function sitemapUrls(): string[] {
  const { basePath } = doqPaths;
  const documents = PUBLIC_PAGES.map(({ slug }) => `${basePath}/${slug}`);

  return [...Object.keys(PAGE_HEADS), basePath, ...documents].map(canonicalUrl);
}

export function sitemap(): string {
  const urls = sitemapUrls().map((url) => `  <url><loc>${url}</loc></url>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}
