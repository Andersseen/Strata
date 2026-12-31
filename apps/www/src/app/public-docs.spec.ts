// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  expectedPages,
  headingAnchors,
  PUBLIC_PAGES,
  renderPage,
  repoRoot,
  stalePages,
} from "../../scripts/public-docs";

import { MOVED_ANCHORS, movedUrl } from "./docs/moved-anchors";

const page = { ...PUBLIC_PAGES[0], omit: undefined };

describe("public documentation", () => {
  it("is in sync with the repository Markdown it is generated from", () => {
    expect(stalePages()).toEqual([]);
  });

  it("publishes no internal document", () => {
    const sources = PUBLIC_PAGES.map(({ source }) => source).join(" ");

    expect(sources).not.toMatch(/archive|research|STATE|RISKS|ROADMAP|RELEASE-1\.0|specs\/|adr\//);
  });

  it("never mentions the internal documentation tooling", () => {
    for (const [file, text] of expectedPages()) expect(text, file).not.toMatch(/entwine/i);
  });

  it("omits a section by heading, and refuses one that disappeared", () => {
    const text = renderPage(
      { ...page, omit: ["Internal"] },
      "# T\n\n## Public\n\nkept\n\n## Internal\n\ngone\n\n## Next\n\nkept too\n",
    );

    expect(text).toContain("kept too");
    expect(text).not.toContain("gone");
    expect(() => renderPage({ ...page, omit: ["Missing"] }, "# T\n")).toThrow(/no section/);
  });

  it("leaves no relative link behind that the site could not resolve", () => {
    for (const [file, text] of expectedPages()) {
      const prose = text.replace(/```[\s\S]*?```/g, "");
      const relative = [...prose.matchAll(/\]\((?!https?:|mailto:|#|\/docs)([^)\s]+)\)/g)];

      expect(
        relative.map(([, target]) => target),
        file,
      ).toEqual([]);
    }
  });

  it("retargets public pages to the site and private ones to GitHub", () => {
    const text = renderPage(
      page,
      "# T\n\n[a](COMPATIBILITY.md#x) [b](archive/research/report.md) [c](https://x.dev) [d](#local)\n",
    );

    expect(text).toContain("[a](/docs/compatibility#x)");
    expect(text).toContain(
      "[b](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/report.md)",
    );
    expect(text).toContain("[c](https://x.dev)");
    expect(text).toContain("[d](#local)");
  });

  it("does not rewrite links inside code blocks", () => {
    expect(renderPage(page, "# T\n\n```md\n[a](COMPATIBILITY.md)\n```\n")).toContain(
      "[a](COMPATIBILITY.md)",
    );
  });

  it("fails loudly when a selected section disappears", () => {
    expect(() => renderPage({ ...page, sections: ["Missing"] }, "# T\n")).toThrow(/no section/);
  });

  it("speaks to readers, without the project's internal names", () => {
    for (const [file, text] of expectedPages()) {
      const prose = text
        .replace(/^```[\s\S]*?^```/gm, "")
        .replace(/\]\([^)]*\)/g, "]")
        .replace(/https?:\S+/g, "");

      expect(prose, file).not.toMatch(
        /\bM\d\b|SPEC-\d|ADR-\d|\bR\d{2}\b|RISKS|milestone|[Uu]nqualified|canary|qualification report/,
      );
    }
  });
});

describe("the Server Components reference, split into pages", () => {
  const GUIDE = "packages/server-components";
  const pages = expectedPages();
  const text = (slug: string): string => pages.get(`${slug}.md`) ?? "";
  const parts = [GUIDE, `${GUIDE}-api`, `${GUIDE}-limits`, `${GUIDE}-troubleshooting`];

  it("publishes a guide, an API reference, the limits and the troubleshooting", () => {
    for (const slug of parts) expect(text(slug), slug).not.toBe("");
  });

  it("publishes every section of the README exactly once", () => {
    const readme = readFileSync(join(repoRoot, "packages/server-components/README.md"), "utf8");
    const published = parts.flatMap((slug) => headingAnchors(text(slug)));

    expect([...published].sort()).toEqual([...headingAnchors(readme)].sort());
  });

  it("sends every address of the old single page to the page that has the section now", () => {
    const guide = headingAnchors(text(GUIDE));

    for (const anchor of ANCHORS_BEFORE_THE_SPLIT) {
      const slug = MOVED_ANCHORS[anchor];

      if (slug === undefined) expect(guide, anchor).toContain(anchor);
      else expect(headingAnchors(text(slug)), anchor).toContain(anchor);
    }
  });

  it("only moves addresses of the old page", () => {
    expect(movedUrl("/docs/packages/server-components/", "#security")).toBe(
      "/docs/packages/server-components-limits#security",
    );
    expect(movedUrl("/docs/packages/server-components", "#quick-start")).toBeNull();
    expect(movedUrl("/docs/packages/server-components", "#constructor")).toBeNull();
    expect(movedUrl("/docs/packages/server-components", "")).toBeNull();
    expect(movedUrl("/docs/packages/analog", "#security")).toBeNull();
  });

  it("links to the page that has the section, from inside and outside the reference", () => {
    const [guide] = PUBLIC_PAGES.filter(({ slug }) => slug === GUIDE);
    const links = "# T\n\n[a](#security) [b](#quick-start)\n\n## Quick start\n\n## Security\n";

    expect(renderPage({ ...guide, omit: [] }, links)).toContain(
      "[a](/docs/packages/server-components-limits#security) [b](#quick-start)",
    );
    expect(text("integrations")).toContain(
      "/docs/packages/server-components-api#server-only-modules",
    );
  });
});

/** Every section address the single page had. People have these links: the list never shrinks. */
const ANCHORS_BEFORE_THE_SPLIT = [
  "when-to-use-it-and-when-not",
  "install",
  "composition-support-at-a-glance",
  "troubleshooting",
  "quick-start",
  "external-angular-package-islands",
  "limitations-read-these-first",
  "compatibility",
  "qualification",
  "entries",
  "document-navigation",
  "use",
  "request-context-experimental",
  "consumer-setup",
  "production-compilation-contract",
  "client-boundary-protocol",
  "server-validate-then-serialize",
  "ssr-host-markup",
  "browser-preflight-all-then-commit",
  "composition",
  "angular-defer-and-incremental-hydration",
  "server-only-modules",
  "module-resolution-and-packages",
  "server-only-recipe",
  "dev-server-vite",
  "failure-and-recovery",
  "opt-in-ssr-failure-contract-ssr",
  "deployment-compatibility",
  "security",
  "experimental-restrictions",
];
