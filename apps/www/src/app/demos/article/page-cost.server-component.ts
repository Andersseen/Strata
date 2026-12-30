import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

import { PageCostRepository } from "./page-cost.repository";

/** What the two article pages download, as measured by the build that serves them. */
@ServerComponent()
@Component({
  selector: "strata-page-cost",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
    class="demo-table-wrap"
    tabindex="0"
    role="group"
    aria-label="Page cost, scrollable"
  >
    <table class="sc-ledger page-cost">
      <caption>
        Compressed JavaScript, measured by the build of this site
      </caption>
      <thead>
        <tr>
          <th scope="col">Page</th>
          <th scope="col">This page's own</th>
          <th scope="col">With the site's shell</th>
        </tr>
      </thead>
      <tbody>
        @if (costs; as costs) {
          <tr data-page="analog">
            <th scope="row"><a href="/demos/markdown-without-strata">Analog alone</a></th>
            <td>{{ costs.analog.own }} KiB</td>
            <td>{{ costs.analog.total }} KiB</td>
          </tr>
          <tr data-page="strata">
            <th scope="row"><a href="/demos/markdown">With Strata</a></th>
            <td class="sc-yes">{{ costs.strata.own }} KiB</td>
            <td class="sc-yes">{{ costs.strata.total }} KiB</td>
          </tr>
        } @else {
          <tr>
            <td colspan="3">The production build measures it.</td>
          </tr>
        }
      </tbody>
    </table>
  </div>`,
})
export class PageCostServerComponent {
  protected readonly costs = inject(PageCostRepository).costs;
}
