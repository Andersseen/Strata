import { ChangeDetectionStrategy, Component } from "@angular/core";

import { ARTICLE } from "./article.markdown";
import { ChunkCutterComponent } from "./chunk-cutter.component";
import { renderArticle } from "./render-article";

/** The same article without Strata: an ordinary Angular component, rendered by SSR and hydrated. */
@Component({
  selector: "strata-article-plain",
  imports: [ChunkCutterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<article class="article" [innerHTML]="html"></article>
    <strata-chunk-cutter text="¡€!" />`,
})
export class ArticleComponent {
  protected readonly html = renderArticle(ARTICLE);
}
