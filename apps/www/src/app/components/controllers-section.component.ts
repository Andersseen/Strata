import { ChangeDetectionStrategy, Component } from "@angular/core";
import { VoltTabs, VoltTabsContent, VoltTabsList, VoltTabsTrigger } from "@voltui/components";
import { MoveInViewDirective } from "angular-movement";

import { ANALOG_EXAMPLE, CONTROLLER_EXAMPLE } from "../content";

import { CodePanelComponent } from "./code-panel.component";

@Component({
  selector: "strata-controllers-section",
  imports: [
    MoveInViewDirective,
    CodePanelComponent,
    VoltTabs,
    VoltTabsContent,
    VoltTabsList,
    VoltTabsTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section
    id="controllers"
    class="landing-section section-wrap"
    aria-labelledby="controllers-title"
  >
    <span id="analog" class="old-anchor"></span>
    <div class="section-heading" [moveInView]="{ y: [24, 0] }" moveInViewOnce="true">
      <h2 id="controllers-title">Controllers, when you need HTTP.</h2>
      <p>
        Classes with standard decorators, registered on the Nitro router you already have. Native
        routes keep working.
      </p>
    </div>
    <volt-tabs
      class="integration-tabs"
      value="controller"
      [moveInView]="{ y: [28, 0] }"
      moveInViewOnce="true"
    >
      <volt-tabs-list>
        <volt-tabs-trigger value="controller">users.controller.ts</volt-tabs-trigger>
        <volt-tabs-trigger value="plugin">plugins/strata.ts</volt-tabs-trigger>
      </volt-tabs-list>
      <volt-tabs-content value="controller"
        ><strata-code-panel filename="src/server/strata/users.controller.ts" [code]="controller"
      /></volt-tabs-content>
      <volt-tabs-content value="plugin"
        ><strata-code-panel filename="src/server/plugins/strata.ts" [code]="plugin"
      /></volt-tabs-content>
    </volt-tabs>
  </section>`,
})
export class ControllersSectionComponent {
  protected readonly controller = CONTROLLER_EXAMPLE;
  protected readonly plugin = ANALOG_EXAMPLE;
}
