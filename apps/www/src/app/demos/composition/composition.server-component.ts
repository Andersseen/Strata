import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ShowcaseReuseComponent } from "../showcase/showcase-reuse.component";

import { CompositionCardComponent } from "./composition-card.component";
import { CompositionFrameComponent } from "./composition-frame.component";
import { CompositionToggleComponent } from "./composition-toggle.component";
import { CompositionTotalComponent } from "./composition-total.component";

type Channel = "stable" | "candidate";

/**
 * Every composition shape this release supports, in one production page. Each case is exercised
 * in a real browser by e2e/demos.spec.ts; the shapes the build refuses are listed, not rendered,
 * because a refused shape cannot be built.
 */
@ServerComponent()
@Component({
  selector: "strata-composition",
  imports: [
    CompositionCardComponent,
    CompositionFrameComponent,
    CompositionToggleComponent,
    CompositionTotalComponent,
    ShowcaseReuseComponent,
    StrataClientBoundary,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="composition" aria-labelledby="composition-title">
    <h2 id="composition-title">Supported shapes, rendered</h2>
    <ol class="composition-cases">
      <li data-case="siblings" data-reuse-probe="server">
        <h3>Sibling islands</h3>
        <p>Two boundaries next to each other. Each keeps its own state.</p>
        <strata-composition-toggle name="Left" [strataClient]="{ name: 'Left' }" />
        <strata-composition-toggle name="Right" [strataClient]="{ name: 'Right' }" />
      </li>

      <li data-case="for" data-reuse-probe="server">
        <h3>An island repeated by <code>&#64;for</code></h3>
        <p>The server iterates its own data and writes one boundary per item.</p>
        @for (region of regions; track region) {
          <strata-composition-toggle [name]="region" [strataClient]="{ name: region }" />
        }
      </li>

      <li data-case="if" data-reuse-probe="server">
        <h3>A boundary behind <code>&#64;if</code></h3>
        <p>The condition is evaluated on the server. Only the branch taken exists in the page.</p>
        @if (featureEnabled) {
          <strata-composition-toggle name="Enabled" [strataClient]="{ name: 'Enabled' }" />
        } @else {
          <strata-composition-toggle name="Disabled" [strataClient]="{ name: 'Disabled' }" />
        }
      </li>

      <li data-case="switch" data-reuse-probe="server">
        <h3>A boundary behind <code>&#64;switch</code></h3>
        <p>Channel on the server: {{ channel }}.</p>
        @switch (channel) {
          @case ("stable") {
            <strata-composition-toggle name="Stable" [strataClient]="{ name: 'Stable' }" />
          }
          @case ("candidate") {
            <strata-composition-toggle name="Candidate" [strataClient]="{ name: 'Candidate' }" />
          }
        }
      </li>

      <li data-case="nested" data-reuse-probe="server">
        <h3>A server-owned component with a slot and its own island</h3>
        <p>The card is server-owned. The paragraph inside it is projected static content.</p>
        <strata-composition-card title="Nested">
          <p data-testid="composition-projected-server">Projected by the Server Component.</p>
        </strata-composition-card>
      </li>

      <li data-case="projection" data-reuse-probe="server">
        <h3>Static content projected into an island</h3>
        <p>The island shows and hides nodes the server rendered. It never re-creates them.</p>
        <strata-composition-frame label="details" [strataClient]="{ label: 'details' }">
          <p data-testid="composition-projected-island" data-reuse-probe="server">
            Server-rendered inside an island's slot.
          </p>
        </strata-composition-frame>
      </li>

      <li data-case="outputs" data-reuse-probe="server">
        <h3>Signal inputs and signal outputs</h3>
        <p>
          The server passes the steps as a signal input. The island listens to its own children's
          outputs.
        </p>
        <strata-composition-total [steps]="steps" [strataClient]="{ steps: steps }" />
      </li>
    </ol>
    <strata-showcase-reuse scope="This page" [strataClient]="{ scope: 'This page' }" />
  </section>`,
})
export class CompositionComponent {
  protected readonly regions = ["North", "South", "East"] as const;
  protected readonly featureEnabled = true;
  protected readonly channel: Channel = "candidate";
  protected readonly steps = [1, 5] as const;
}
