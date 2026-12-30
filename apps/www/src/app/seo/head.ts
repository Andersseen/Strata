import { canonicalUrl, PAGE_HEADS, pathOf } from "./pages";

function setMeta(document: Document, key: "name" | "property", name: string, content: string) {
  let tag = document.head.querySelector(`meta[${key}="${name}"]`);

  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(key, name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/**
 * Writes the head of one page. This owns title and description of the pages in `PAGE_HEADS`; Doqs owns
 * them for documentation pages. The social tags always copy what the head says, so they cannot differ.
 * A missing page claims no address and asks not to be indexed.
 */
export function writeHead(document: Document, url: string, missing: boolean): void {
  const page = PAGE_HEADS[pathOf(url)];

  if (page) {
    document.title = page.title;
    setMeta(document, "name", "description", page.description);
  } else if (missing) {
    document.title = "Page not found · Strata";
    setMeta(
      document,
      "name",
      "description",
      "There is no page at this address on the Strata site.",
    );
  }

  let canonical = document.head.querySelector('link[rel="canonical"]');

  if (missing) {
    canonical?.remove();
    document.head.querySelector('meta[property="og:url"]')?.remove();
    setMeta(document, "name", "robots", "noindex");
  } else {
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", canonicalUrl(url));
    setMeta(document, "property", "og:url", canonicalUrl(url));
    document.head.querySelector('meta[name="robots"]')?.remove();
  }

  const description =
    document.head.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";

  setMeta(document, "property", "og:title", document.title);
  setMeta(document, "property", "og:description", description);
  setMeta(document, "name", "twitter:title", document.title);
  setMeta(document, "name", "twitter:description", description);
}
