import { provideContent, withMarkdownRenderer } from "@analogjs/content";
import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import type { Routes } from "@angular/router";
import { defineDoqConfig, doqRoutes, provideDoq } from "@doqs/analog";

import { doqPaths } from "../../doq.paths";

const doqConfig = defineDoqConfig({
  ...doqPaths,
  // DocsLayoutComponent renders `main`, so the skip link of the header has its target here too.
  landmark: "host",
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
class DocsLayoutComponent {}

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
