import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltCard,
  VoltCardContent,
  VoltCardDescription,
  VoltCardHeader,
  VoltCardTitle,
} from "@voltui/components";

import { IconComponent } from "../../components/icon.component";
import { DEMO_LINKS } from "../../demos/demo-links";

@Component({
  selector: "strata-demos-page",
  imports: [
    IconComponent,
    VoltCard,
    VoltCardContent,
    VoltCardDescription,
    VoltCardHeader,
    VoltCardTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <header class="demo-heading">
      <p class="eyebrow">DEMONSTRATIONS</p>
      <h1>See each layer work.</h1>
      <p class="demo-lede">
        Every demonstration runs on this site's own build of Strata 1.0.0-rc, a release candidate.
        Data is synthetic. Where a page shows a recording or a measurement instead of a live result,
        it says so and names where the numbers come from.
      </p>
    </header>
    <ul class="demo-index">
      @for (demo of demos; track demo.id; let index = $index) {
        <li>
          <a class="demo-index-link" [href]="demo.path">
            <volt-card class="demo-index-card">
              <volt-card-header>
                <span class="note-number">0{{ index + 1 }}</span>
                <volt-card-title>{{ demo.title }}</volt-card-title>
                <volt-card-description>{{ demo.summary }}</volt-card-description>
              </volt-card-header>
              <volt-card-content
                ><span class="demo-index-open"
                  >Open <strata-icon name="arrow-right" [size]="14" /></span
              ></volt-card-content>
            </volt-card>
          </a>
        </li>
      }
    </ul>
  </main>`,
})
export default class DemosPage {
  protected readonly demos = DEMO_LINKS;
}
