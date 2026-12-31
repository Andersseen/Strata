import { ChangeDetectionStrategy, Component } from "@angular/core";

import { ComparisonSectionComponent } from "../components/comparison-section.component";
import { ControllersSectionComponent } from "../components/controllers-section.component";
import { HeroComponent } from "../components/hero.component";
import { QuickStartSectionComponent } from "../components/quick-start-section.component";
import { ServerComponentsCodeComponent } from "../components/server-components-code.component";
import { ServerComponentsShowcaseComponent } from "../server-components/server-components-showcase.component";

@Component({
  selector: "strata-landing-page",
  imports: [
    HeroComponent,
    ServerComponentsShowcaseComponent,
    ServerComponentsCodeComponent,
    ComparisonSectionComponent,
    ControllersSectionComponent,
    QuickStartSectionComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1">
    <strata-hero />
    <strata-server-components-showcase />
    <strata-server-components-code />
    <strata-comparison-section />
    <strata-controllers-section />
    <strata-quick-start-section />
  </main>`,
})
export default class LandingPage {}
