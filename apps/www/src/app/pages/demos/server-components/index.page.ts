import { ChangeDetectionStrategy, Component } from "@angular/core";

import { DemoHeadingComponent } from "../../../demos/demo-heading.component";
import { ShowcaseOverviewComponent } from "../../../demos/showcase/showcase-overview.server-component";

@Component({
  selector: "strata-showcase-demo-page",
  imports: [DemoHeadingComponent, ShowcaseOverviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="server-components"
      eyebrow="SERVER COMPONENTS · EXPERIMENTAL"
      title="Server Components showcase"
      >One Server Component renders this page's content from a server-only repository. Five client
      islands hydrate inside it, each with its own signals. The left column never reaches the
      browser as code; the right column is the only part that does.</strata-demo-heading
    >
    <strata-showcase-overview />
    <p class="demo-footnote">
      Initial load and document navigation are supported. Angular Router navigation into a new
      Server Component subtree is not, which is why the links between these two pages load a new
      document.
    </p>
  </main>`,
})
export default class ShowcaseDemoPage {}
