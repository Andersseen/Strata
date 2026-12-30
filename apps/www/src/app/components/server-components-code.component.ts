import { ChangeDetectionStrategy, Component } from "@angular/core";
import { VoltTabs, VoltTabsContent, VoltTabsList, VoltTabsTrigger } from "@voltui/components";
import { MoveInViewDirective } from "angular-movement";

import { CLIENT_BOUNDARY_EXAMPLE, SERVER_COMPONENT_EXAMPLE } from "../content";

import { CodePanelComponent } from "./code-panel.component";

@Component({
  selector: "strata-server-components-code",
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
    id="server-components-code"
    class="landing-section section-wrap"
    aria-labelledby="server-components-code-title"
  >
    <div class="section-heading" [moveInView]="{ y: [24, 0] }" moveInViewOnce="true">
      <h2 id="server-components-code-title">One decorator, one explicit boundary.</h2>
    </div>
    <volt-tabs
      class="integration-tabs"
      value="server"
      [moveInView]="{ y: [28, 0] }"
      moveInViewOnce="true"
    >
      <volt-tabs-list>
        <volt-tabs-trigger value="server">Server Component</volt-tabs-trigger>
        <volt-tabs-trigger value="client">Client island</volt-tabs-trigger>
      </volt-tabs-list>
      <volt-tabs-content value="server"
        ><strata-code-panel filename="product-summary.component.ts" [code]="serverExample"
      /></volt-tabs-content>
      <volt-tabs-content value="client"
        ><strata-code-panel filename="add-to-cart.component.ts" [code]="clientExample"
      /></volt-tabs-content>
    </volt-tabs>
    <p class="section-note">
      The browser gets an empty stand-in for the first class and the whole of the second. If browser
      code reaches a module marked server-only, the build fails.
    </p>
  </section>`,
})
export class ServerComponentsCodeComponent {
  protected readonly serverExample = SERVER_COMPONENT_EXAMPLE;
  protected readonly clientExample = CLIENT_BOUNDARY_EXAMPLE;
}
