import { provideContent, withMarkdownRenderer } from "@analogjs/content";
import { DOCUMENT } from "@angular/common";
import { afterNextRender, ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import type { Routes } from "@angular/router";
import { defineDoqConfig, doqRoutes, provideDoq } from "@doqs/analog";

import { doqPaths } from "../../doq.paths";

import { movedUrl } from "./moved-anchors";

const doqConfig = defineDoqConfig({
  ...doqPaths,
  // DocsLayoutComponent renders `main`, so the skip link of the header has its target here too.
  landmark: "host",
  search: { enabled: true },
  presentation: {
    documentationLabel: "Docs",
    indexTitle: "Strata documentation",
    indexDescription: "Guides and reference for Strata's Angular and Analog packages.",
    pageTitleSuffix: "Strata",
  },
});

@Component({
  selector: "strata-docs-layout",
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1"><router-outlet /></main>`,
})
class DocsLayoutComponent {
  constructor() {
    const { defaultView } = inject(DOCUMENT);

    // `replace`, so Back does not return to the old address and forward again.
    afterNextRender(() => {
      const location = defaultView?.location;
      const url = location && movedUrl(location.pathname, location.hash);
      if (url) location.replace(url);
    });
  }
}

/**
 * The documentation region. Doqs, Analog's content package and the Markdown renderer are imported
 * only here, so the browser downloads them when a documentation URL is opened (see app.config.ts).
 */
export const docsRoutes: Routes = [
  {
    path: "",
    component: DocsLayoutComponent,
    providers: [provideContent(withMarkdownRenderer()), provideDoq(doqConfig)],
    children: doqRoutes(doqConfig),
  },
];
