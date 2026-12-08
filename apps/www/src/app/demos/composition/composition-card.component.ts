import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { StrataClientBoundary } from "@strata-sc/server-components";

import { CompositionToggleComponent } from "./composition-toggle.component";

/**
 * A server-owned component: rendered only by the Server Component, never hydrated. It has a slot
 * for static content of its parent and an island of its own, two levels below the Server Component.
 */
@Component({
  selector: "strata-composition-card",
  imports: [CompositionToggleComponent, StrataClientBoundary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="composition-card" data-reuse-probe="server">
    <p class="composition-card-title">{{ title() }}</p>
    <ng-content />
    <strata-composition-toggle [name]="title()" [strataClient]="{ name: title() }" />
  </div>`,
})
export class CompositionCardComponent {
  readonly title = input.required<string>();
}
