import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

import { SITE_LINKS } from "../links";

import { IconComponent } from "./icon.component";

/**
 * The short form of docs/COMPARISON.md: each cell must stay true to that page. Nothing in it reacts to
 * the reader, so it is a Server Component and its text is not downloaded twice.
 */
@ServerComponent()
@Component({
  selector: "strata-comparison-section",
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section
    id="comparison"
    class="landing-section section-wrap"
    aria-labelledby="comparison-title"
  >
    <span id="why" class="old-anchor"></span><span id="architecture" class="old-anchor"></span>
    <div class="section-heading">
      <h2 id="comparison-title">Next to what Angular already does.</h2>
    </div>
    <!-- On a phone the question goes above its three answers, and changing a table's display drops
         its roles in some browsers: they are written out. -->
    <table class="comparison" role="table" aria-labelledby="comparison-title">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader"><span class="sr-only">Question</span></th>
          <th scope="col" role="columnheader">Angular SSR</th>
          <th scope="col" role="columnheader"><code>&#64;defer</code> + hydrate</th>
          <th scope="col" role="columnheader">Strata</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        @for (row of rows; track row.question) {
          <tr role="row">
            <th scope="row" role="rowheader">{{ row.question }}</th>
            <td role="cell">{{ row.ssr }}</td>
            <td role="cell">{{ row.defer }}</td>
            <td role="cell" class="comparison-strata">{{ row.strata }}</td>
          </tr>
        }
      </tbody>
    </table>
    <p class="section-note">
      <b>Skip Strata when</b> the page is mostly interactive, you need navigation without reloads,
      or you only want to delay code: <code>&#64;defer</code> does that.
    </p>
    <a class="section-link" [href]="links.comparison"
      >Full comparison <strata-icon name="arrow-right" [size]="16"
    /></a>
  </section>`,
})
export class ComparisonSectionComponent {
  protected readonly links = SITE_LINKS;
  protected readonly rows = [
    {
      question: "Code in the browser",
      ssr: "Every component",
      defer: "Each block, when its trigger fires",
      strata: "Only the islands",
    },
    {
      question: "Static part, interactive child",
      ssr: "Both hydrate",
      defer: "Both hydrate",
      strata: "Only the child hydrates",
    },
    {
      question: "Server code by mistake",
      ssr: "Not checked",
      defer: "Not checked",
      strata: "Build error",
    },
    {
      question: "Navigation",
      ssr: "Angular Router",
      defer: "Angular Router",
      strata: "A new document",
    },
  ] as const;
}
