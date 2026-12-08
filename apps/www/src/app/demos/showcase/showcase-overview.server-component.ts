import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ShowcaseAreasComponent } from "./showcase-areas.component";
import { ShowcaseCounterComponent } from "./showcase-counter.component";
import { ShowcaseFilterComponent } from "./showcase-filter.component";
import { ShowcaseReuseComponent } from "./showcase-reuse.component";
import { ShowcaseVisitsComponent } from "./showcase-visits.component";
import { ShowcaseRepository } from "./showcase.repository";

/**
 * The showcase's first document. Everything outside a `[strataClient]` element is rendered on the
 * server and stays there; the five islands hydrate independently from the props written here.
 */
@ServerComponent()
@Component({
  selector: "strata-showcase-overview",
  imports: [
    ShowcaseAreasComponent,
    ShowcaseCounterComponent,
    ShowcaseFilterComponent,
    ShowcaseReuseComponent,
    ShowcaseVisitsComponent,
    StrataClientBoundary,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section
    class="showcase"
    aria-labelledby="showcase-overview-title"
    [attr.data-server-evidence]="board.evidence"
  >
    <div class="showcase-server" data-reuse-probe="server">
      <p class="owner-tag owner-server">Server · rendered per request, never shipped</p>
      <h2 id="showcase-overview-title">Release checklist</h2>
      <dl class="sc-facts">
        <div data-reuse-probe="server">
          <dt>Rendered at</dt>
          <dd data-testid="showcase-rendered-at">{{ board.renderedAt }}</dd>
        </div>
        <div data-reuse-probe="server">
          <dt>Rendered by</dt>
          <dd>{{ board.runtime }}</dd>
        </div>
        <div data-reuse-probe="server">
          <dt>Tasks read from the server-only repository</dt>
          <dd>{{ board.tasks.length }}</dd>
        </div>
      </dl>
      <strata-showcase-areas [areas]="board.areas" />
      <p class="showcase-next">
        <a href="/demos/server-components/ownership" data-testid="showcase-to-ownership"
          >Next document: who owns what →</a
        >
      </p>
      <p class="showcase-next">
        <a href="/demos/server-components/composition" data-testid="showcase-to-composition"
          >What composes, and what the build refuses →</a
        >
      </p>
    </div>

    <div class="showcase-islands">
      <p class="owner-tag owner-client">Browser · hydrated islands</p>
      <strata-showcase-counter
        label="Approvals"
        [start]="3"
        [step]="1"
        [strataClient]="{ label: 'Approvals', start: 3, step: 1 }"
      />
      <strata-showcase-counter
        label="Blockers"
        [start]="10"
        [step]="5"
        [strataClient]="{ label: 'Blockers', start: 10, step: 5 }"
      />
      <strata-showcase-filter [tasks]="board.tasks" [strataClient]="{ tasks: board.tasks }" />
      <strata-showcase-reuse scope="This page" [strataClient]="{ scope: 'This page' }" />
      <strata-showcase-visits page="overview" [strataClient]="{ page: 'overview' }" />
    </div>
  </section>`,
})
export class ShowcaseOverviewComponent {
  protected readonly board = inject(ShowcaseRepository).board();
}
