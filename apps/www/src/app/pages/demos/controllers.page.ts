import { ChangeDetectionStrategy, Component } from "@angular/core";

import { ControllersPlaygroundComponent } from "../../demos/controllers/controllers-playground.component";
import { DemoHeadingComponent } from "../../demos/demo-heading.component";

@Component({
  selector: "strata-controllers-demo-page",
  imports: [ControllersPlaygroundComponent, DemoHeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="controllers"
      eyebrow="CONTROLLERS · LIVE ENDPOINTS"
      title="Controllers playground"
      >These requests reach Strata controllers registered on this site's own Nitro router. A valid
      request, an invalid one, a guard refusal, a bounded mutation and the full request lifecycle
      are each one click away, and each shows the real exchange.</strata-demo-heading
    >
    <strata-controllers-playground />
  </main>`,
})
export default class ControllersDemoPage {}
