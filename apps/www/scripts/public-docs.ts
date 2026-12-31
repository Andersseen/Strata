import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Public documentation of the official website, generated from the repository's own Markdown, so
 * no page has a second, drifting copy. `docs/` stays the source for Entwine; this selects what
 * readers may see. Internal reports, risks and state are deliberately not published: a link to
 * one becomes a link to the file on GitHub.
 *
 *   node --experimental-strip-types scripts/public-docs.ts          write the pages
 *   node --experimental-strip-types scripts/public-docs.ts --check  fail if they are stale
 */

const GITHUB_BLOB = "https://github.com/Andersseen/Strata/blob/main";
const BASE_PATH = "/docs";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const contentDir = join(repoRoot, "apps", "www", "src", "content", "docs");

interface PublicPage {
  /** The repository file this page is generated from. */
  readonly source: string;
  /** Path below the content directory, without `.md`; also the public URL. */
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly group: string;
  readonly order: number;
  /** Only these `##` sections of the source, in this order. Default: the whole file. */
  readonly sections?: readonly string[];
  /** `##` sections left out: repository maintenance, not reader documentation. */
  readonly omit?: readonly string[];
}

/** The Server Components README is one file on npm and four pages here; what is not listed is the guide. */
const SERVER_COMPONENTS_API = [
  "Entries",
  "Use",
  "Client boundary protocol",
  "Server-only modules",
  "Production compilation contract",
];
const SERVER_COMPONENTS_LIMITS = [
  "Limitations (read these first)",
  "Experimental restrictions",
  "Compatibility",
  "Qualification",
  "Security",
];
const SERVER_COMPONENTS_TROUBLESHOOTING = [
  "Troubleshooting",
  "Failure and recovery",
  "Deployment compatibility",
];

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    source: "docs/GETTING-STARTED.md",
    slug: "getting-started",
    title: "Getting started",
    description:
      "Run a complete Strata application in ten minutes, then add its parts to your Analog app.",
    group: "Start here",
    order: 1,
  },
  {
    source: "docs/COMPARISON.md",
    slug: "comparison",
    title: "Strata, Angular SSR and @defer",
    description:
      "What reaches the browser, what hydrates and what the build checks, and when you do not need Strata.",
    group: "Start here",
    order: 2,
  },
  {
    source: "docs/COMPATIBILITY.md",
    slug: "compatibility",
    title: "Compatibility",
    description: "What Strata supports today, and the versioning rules before 1.0.",
    group: "Start here",
    order: 3,
    sections: ["RC5 support contract", "Versioning, deprecation and migration policy (pre-1.0)"],
  },
  {
    source: "packages/server-components/README.md",
    slug: "packages/server-components",
    title: "Server Components",
    description: "Angular components that render on the server, with explicit client islands.",
    group: "Server Components",
    order: 10,
    omit: [
      ...SERVER_COMPONENTS_API,
      ...SERVER_COMPONENTS_LIMITS,
      ...SERVER_COMPONENTS_TROUBLESHOOTING,
    ],
  },
  {
    source: "packages/server-components/README.md",
    slug: "packages/server-components-api",
    title: "Server Components API",
    description: "Entry points, client props, server-only modules and what the build guarantees.",
    group: "Server Components",
    order: 11,
    sections: SERVER_COMPONENTS_API,
  },
  {
    source: "packages/server-components/README.md",
    slug: "packages/server-components-limits",
    title: "Server Components limits",
    description: "What is unsupported or experimental, the tested versions and the security model.",
    group: "Server Components",
    order: 12,
    sections: SERVER_COMPONENTS_LIMITS,
  },
  {
    source: "packages/server-components/README.md",
    slug: "packages/server-components-troubleshooting",
    title: "Server Components troubleshooting",
    description: "Symptoms and fixes, failed renders, refused islands and mixed deployments.",
    group: "Server Components",
    order: 13,
    sections: SERVER_COMPONENTS_TROUBLESHOOTING,
  },
  {
    source: "packages/core/README.md",
    slug: "packages/core",
    title: "Core",
    description: "Standard-decorator controllers and route metadata.",
    group: "Controllers",
    order: 20,
  },
  {
    source: "packages/analog/README.md",
    slug: "packages/analog",
    title: "Analog adapter",
    description: "Registers Strata controllers in an Analog and Nitro application.",
    group: "Controllers",
    order: 21,
  },
  {
    source: "docs/INTEGRATIONS.md",
    slug: "integrations",
    title: "Integrations",
    description: "How controllers and Server Components attach to the runtimes you already own.",
    group: "Guides",
    order: 30,
  },
  {
    source: "docs/CONTROLLER-CONTRACTS.md",
    slug: "controller-contracts",
    title: "Controller contracts",
    description: "Validation, registration, ordering, lifetimes, cancellation and timeouts.",
    group: "Controllers",
    order: 22,
  },
  {
    source: "docs/DEPLOYMENT-NODE.md",
    slug: "deployment-node",
    title: "Deploying on Node",
    description:
      "A persistent Node 22 deployment: releases, reverse proxy, rollback and operations.",
    group: "Guides",
    order: 31,
    omit: ["Evidence"],
  },
];

interface Section {
  /** The `##` heading this one belongs to. */
  readonly parent: string;
  readonly anchor: string;
}

/** The `##` and `###` headings of a document, with the address the site and GitHub give each one. */
function documentSections(markdown: string): readonly Section[] {
  let parent = "";

  return [...markdown.replace(/^```[\s\S]*?^```/gm, "").matchAll(/^(##|###) (.+)$/gm)].map(
    ([, level, heading = ""]) => {
      if (level === "##") parent = heading;
      const anchor = heading
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_\- ]/gu, "")
        .replaceAll(" ", "-");
      return { parent, anchor };
    },
  );
}

export const headingAnchors = (markdown: string): readonly string[] =>
  documentSections(markdown).map(({ anchor }) => anchor);

/** The page that publishes a section: a source can be split into several. */
function pageWith(source: string, anchor: string | undefined): PublicPage | undefined {
  const pages = PUBLIC_PAGES.filter((page) => page.source === source);
  if (pages.length < 2 || !anchor) return pages[0];

  const markdown = readFileSync(join(repoRoot, source), "utf8");
  const parent = documentSections(markdown).find((section) => section.anchor === anchor)?.parent;
  if (parent === undefined) throw new Error(`${source} has no section "#${anchor}".`);

  return pages.find(({ sections }) => sections?.includes(parent)) ?? pages[0];
}

function resolveLink(target: string, page: PublicPage): string {
  if (/^([a-z]+:|\/\/)/i.test(target)) return target;

  const [path = "", anchor] = target.split("#");
  const file = path === "" ? page.source : normalize(join(dirname(page.source), path));
  const suffix = anchor ? `#${anchor}` : "";
  const destination = pageWith(file, anchor);

  if (path === "" && (!destination || destination.slug === page.slug)) return target;
  return destination
    ? `${BASE_PATH}/${destination.slug}${suffix}`
    : `${GITHUB_BLOB}/${file}${suffix}`;
}

/** Selects sections, drops the source's frontmatter and title, and retargets relative links. */
export function renderPage(page: PublicPage, markdown: string): string {
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const lines = body.split("\n");
  const firstHeading = lines.findIndex((line) => line.startsWith("# "));
  const content = firstHeading === -1 ? lines : lines.slice(firstHeading + 1);
  const section = (heading: string): readonly [number, number] => {
    const start = content.indexOf(`## ${heading}`);
    if (start === -1) throw new Error(`${page.source} has no section "${heading}".`);
    const next = content.findIndex((line, index) => index > start && line.startsWith("## "));
    return [start, next === -1 ? content.length : next];
  };
  const omitted = (page.omit ?? []).map(section);
  const selected = page.sections
    ? page.sections.flatMap((heading) => content.slice(...section(heading)))
    : content.filter(
        (_line, index) => !omitted.some(([start, end]) => index >= start && index < end),
      );

  let fenced = false;
  const linked = selected.map((line) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) return line;
    return line.replace(
      /(\]\()([^)\s]+)(\))/g,
      (_match, open: string, target: string, close: string) =>
        `${open}${resolveLink(target, page)}${close}`,
    );
  });

  return [
    "---",
    `title: ${JSON.stringify(page.title)}`,
    `description: ${JSON.stringify(page.description)}`,
    `group: ${JSON.stringify(page.group)}`,
    `order: ${page.order}`,
    "---",
    "",
    `<!-- Generated from ${page.source} by apps/www/scripts/public-docs.ts. Do not edit. -->`,
    "",
    linked.join("\n").trim(),
    "",
  ].join("\n");
}

export const expectedPages = (): ReadonlyMap<string, string> =>
  new Map(
    PUBLIC_PAGES.map((page) => [
      `${page.slug}.md`,
      renderPage(page, readFileSync(join(repoRoot, page.source), "utf8")),
    ]),
  );

function currentFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(contentDir, join(entry.parentPath, entry.name)));
}

/** Files that differ from what the sources generate. */
export function stalePages(): string[] {
  const expected = expectedPages();
  const files = currentFiles(contentDir);
  const extra = files.filter((file) => !expected.has(file));
  const changed = [...expected].flatMap(([file, text]) => {
    try {
      return readFileSync(join(contentDir, file), "utf8") === text ? [] : [file];
    } catch {
      return [file];
    }
  });

  return [...changed, ...extra];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const stale = stalePages();
    if (stale.length > 0) {
      console.error(`Stale public docs: ${stale.join(", ")}. Run pnpm www:docs:sync.`);
      process.exitCode = 1;
    }
  } else {
    rmSync(contentDir, { recursive: true, force: true });
    for (const [file, text] of expectedPages()) {
      const path = join(contentDir, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
  }
}
