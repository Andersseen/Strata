import { ChangeDetectionStrategy, Component, input } from "@angular/core";

import type { ShowcaseBoard } from "./showcase.repository";

/**
 * A server-owned component: an ordinary Angular component that only a Server Component renders.
 * It carries no `[strataClient]` boundary, so it renders on the server and is not hydrated.
 */
@Component({
  selector: "strata-showcase-areas",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<table class="sc-ledger showcase-areas" data-reuse-probe="server">
    <caption>
      Open and done, by area
    </caption>
    <tbody>
      @for (row of areas(); track row.area) {
        <tr>
          <th scope="row">{{ row.area }}</th>
          <td>{{ row.open }} open · {{ row.done }} done</td>
        </tr>
      }
    </tbody>
  </table>`,
})
export class ShowcaseAreasComponent {
  readonly areas = input.required<ShowcaseBoard["areas"]>();
}
