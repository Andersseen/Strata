import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ShowcaseReuseComponent } from "./showcase-reuse.component";
import { ShowcaseVisitsComponent } from "./showcase-visits.component";
import { ShowcaseRepository } from "./showcase.repository";

/** The showcase's second document: a different Server Component, reached by a document link. */
@ServerComponent()
@Component({
  selector: "strata-showcase-ownership",
  imports: [ShowcaseReuseComponent, ShowcaseVisitsComponent, StrataClientBoundary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="showcase" aria-labelledby="showcase-ownership-title">
    <div class="showcase-server" data-reuse-probe="server">
      <p class="owner-tag owner-server">Server · rendered per request, never shipped</p>
      <h2 id="showcase-ownership-title">Who owns what</h2>
      <table class="sc-ledger showcase-ownership" data-reuse-probe="server">
        <caption>
          Every part of the showcase, where it runs and whether the browser downloads it
        </caption>
        <thead>
          <tr>
            <th scope="col">Part</th>
            <th scope="col">Kind</th>
            <th scope="col">Runs on</th>
            <th scope="col">Shipped</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows; track row.part) {
            <tr data-reuse-probe="server">
              <th scope="row">{{ row.part }}</th>
              <td>{{ row.kind }}</td>
              <td [class.sc-yes]="row.runs === 'browser'">{{ row.runs }}</td>
              <td [class.sc-yes]="row.shipped">{{ row.shipped ? "yes" : "no" }}</td>
            </tr>
          }
        </tbody>
      </table>
      <p class="showcase-rendered">
        Rendered at <span data-testid="showcase-rendered-at">{{ renderedAt }}</span>
      </p>
      <p class="showcase-next">
        <a href="/demos/server-components" data-testid="showcase-to-overview"
          >← Back to the release checklist</a
        >
      </p>
    </div>

    <div class="showcase-islands">
      <p class="owner-tag owner-client">Browser · hydrated islands</p>
      <strata-showcase-reuse scope="This page" [strataClient]="{ scope: 'This page' }" />
      <strata-showcase-visits page="ownership" [strataClient]="{ page: 'ownership' }" />
    </div>
  </section>`,
})
export class ShowcaseOwnershipComponent {
  private readonly repository = inject(ShowcaseRepository);

  protected readonly rows = this.repository.ownership();
  protected readonly renderedAt = this.repository.board().renderedAt;
}
