import { ChangeDetectionStrategy, Component } from "@angular/core";

import { ArticleServerComponent } from "../../demos/article/article.server-component";
import { PageCostServerComponent } from "../../demos/article/page-cost.server-component";
import { DemoHeadingComponent } from "../../demos/demo-heading.component";

@Component({
  selector: "strata-markdown-demo-page",
  imports: [ArticleServerComponent, DemoHeadingComponent, PageCostServerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="markdown"
      eyebrow="SERVER COMPONENTS · JAVASCRIPT SAVED"
      title="An article without its Markdown parser"
      >The article below is Markdown with highlighted code. The server parses it; the browser gets
      the HTML and one interactive piece.
      <a href="/demos/markdown-without-strata">The same page without Strata</a> also renders on the
      server, but has to download the parser, the highlighter and the text again to
      hydrate.</strata-demo-heading
    >

    <section class="demo-section" aria-labelledby="markdown-cost-title">
      <h2 id="markdown-cost-title">What each page downloads</h2>
      <strata-page-cost />
      <p class="demo-footnote">
        Both use <code>marked</code> and <code>prismjs</code>, and are otherwise the same component.
        Your browser's network panel shows the same files. When a page only needs finished HTML, an
        Analog <code>load</code> function that returns it saves the same code without Strata. Strata
        does it by component, with islands inside, and the build fails if server code leaks.
      </p>
    </section>

    <section class="demo-section" aria-labelledby="markdown-article-title">
      <h2 id="markdown-article-title">Why accents break in request bodies</h2>
      <strata-article />
    </section>
  </main>`,
})
export default class MarkdownDemoPage {}
