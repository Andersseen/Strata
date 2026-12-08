import { ChangeDetectionStrategy, Component } from "@angular/core";

import { DemoHeadingComponent } from "../../../demos/demo-heading.component";
import { ShowcaseOwnershipComponent } from "../../../demos/showcase/showcase-ownership.server-component";

@Component({
  selector: "strata-showcase-ownership-page",
  imports: [DemoHeadingComponent, ShowcaseOwnershipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="server-components"
      eyebrow="SERVER COMPONENTS · EXPERIMENTAL"
      title="Server and client ownership"
      >A second document with its own Server Component. The table is rendered on the server from the
      same repository; the two islands are new instances, hydrated for this
      document.</strata-demo-heading
    >
    <strata-showcase-ownership />
  </main>`,
})
export default class ShowcaseOwnershipPage {}
