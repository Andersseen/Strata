import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ARTICLE } from "./article.markdown";
import { ChunkCutterComponent } from "./chunk-cutter.component";
import { renderArticle } from "./render-article";

/** The article with Strata: the Markdown, its parser and the highlighter stay on the server. */
@ServerComponent()
@Component({
  selector: "strata-article",
  imports: [ChunkCutterComponent, StrataClientBoundary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<article class="article" [innerHTML]="html"></article>
    <strata-chunk-cutter text="¡€!" [strataClient]="{ text: '¡€!' }" />`,
})
export class ArticleServerComponent {
  protected readonly html = renderArticle(ARTICLE);
}
