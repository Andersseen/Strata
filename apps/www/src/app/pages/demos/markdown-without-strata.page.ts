import { ChangeDetectionStrategy, Component } from "@angular/core";

import { ArticleComponent } from "../../demos/article/article.component";
import { PageCostServerComponent } from "../../demos/article/page-cost.server-component";
import { DemoHeadingComponent } from "../../demos/demo-heading.component";

@Component({
  selector: "strata-markdown-plain-demo-page",
  imports: [ArticleComponent, DemoHeadingComponent, PageCostServerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="markdown"
      eyebrow="FOR COMPARISON · WITHOUT STRATA"
      title="The same article, hydrated"
      >This page is <a href="/demos/markdown">the article</a> as an ordinary Analog page. It renders
      on the server too. To hydrate, the browser downloads the Markdown, its parser and the
      highlighter, and renders it all a second time.</strata-demo-heading
    >

    <section class="demo-section" aria-labelledby="markdown-cost-title">
      <h2 id="markdown-cost-title">What each page downloads</h2>
      <strata-page-cost />
    </section>

    <section class="demo-section" aria-labelledby="markdown-article-title">
      <h2 id="markdown-article-title">Why accents break in request bodies</h2>
      <strata-article-plain />
    </section>
  </main>`,
})
export default class MarkdownPlainDemoPage {}
