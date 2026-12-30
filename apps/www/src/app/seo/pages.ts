export const SITE_ORIGIN = "https://strata.andersseen.dev";

export interface PageHead {
  readonly title: string;
  readonly description: string;
}

/**
 * Title and description of every page this application writes itself, by path. Documentation pages are
 * not listed: Doqs takes theirs from the Markdown frontmatter. `seo.spec.ts` compares this list with
 * the files in `pages/`, and the sitemap is generated from it (`scripts/sitemap.ts`).
 */
export const PAGE_HEADS: Readonly<Record<string, PageHead>> = {
  "/": {
    title: "Strata — Angular Server Components and server architecture",
    description:
      "Strata brings Server Components, explicit client islands and structured HTTP controllers to Angular and Analog, on the Nitro runtime. Experimental.",
  },
  "/demos": {
    title: "Live demonstrations · Strata",
    description:
      "Try Strata on its own site: live controllers, Server Components with client islands, the server-only build check, SSR recovery and the JavaScript they save.",
  },
  "/demos/controllers": {
    title: "Controllers playground · Strata",
    description:
      "Send real requests to Strata controllers running on this server: validation, a guard refusal, a bounded mutation and the full request lifecycle.",
  },
  "/demos/server-components": {
    title: "Server Components showcase · Strata",
    description:
      "One Angular Server Component renders this page and five independent client islands hydrate inside it. See which DOM nodes hydration kept.",
  },
  "/demos/server-components/ownership": {
    title: "Server and client ownership · Strata",
    description:
      "A second document with its own Server Component: what the server owns, what each island owns, and what changes on document navigation.",
  },
  "/demos/server-components/composition": {
    title: "Server Component composition matrix · Strata",
    description:
      "Every supported way to compose Angular Server Components and client islands, live, and the shapes the build refuses.",
  },
  "/demos/security": {
    title: "Server-only modules and the build check · Strata",
    description:
      "What the server-only import promises in an Angular app, and the build error you get when browser code reaches a marked module.",
  },
  "/demos/recovery": {
    title: "SSR failures and recovery · Strata",
    description:
      "A recorded run of a failing Angular server render: the generic HTTP 500, what is never cached, and how hydration mismatches are contained.",
  },
  "/demos/markdown": {
    title: "JavaScript saved by Server Components · Strata",
    description:
      "A Markdown article rendered by an Angular Server Component beside the same Analog page without it, and the JavaScript each one downloads.",
  },
};

/** Second versions of a page: a qualification test's landing, and the comparison without Strata. */
const ALIASES: Readonly<Record<string, string>> = {
  "/__strata-www-runtime-ssr": "/",
  "/demos/markdown-without-strata": "/demos/markdown",
};

export const pathOf = (url: string): string => {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, "") || "/";

  return ALIASES[path] ?? path;
};

/**
 * The address search engines should keep. Cloudflare Pages serves the prerendered documentation from
 * directories and redirects `/docs/x` to `/docs/x/`, so those addresses end in a slash.
 */
export function canonicalUrl(url: string): string {
  const path = pathOf(url);
  const directory = path === "/docs" || path.startsWith("/docs/");

  return `${SITE_ORIGIN}${path}${directory ? "/" : ""}`;
}
