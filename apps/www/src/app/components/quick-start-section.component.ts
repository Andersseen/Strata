import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltBadge,
  VoltTabs,
  VoltTabsContent,
  VoltTabsList,
  VoltTabsTrigger,
} from "@voltui/components";
import { MoveInViewDirective } from "angular-movement";

import { INSTALL_EXAMPLE, TSCONFIG_EXAMPLE, VITE_CONFIG_EXAMPLE } from "../content";
import { SITE_LINKS } from "../links";

import { CodePanelComponent } from "./code-panel.component";
import { IconComponent } from "./icon.component";

@Component({
  selector: "strata-quick-start-section",
  imports: [
    MoveInViewDirective,
    CodePanelComponent,
    IconComponent,
    VoltBadge,
    VoltTabs,
    VoltTabsContent,
    VoltTabsList,
    VoltTabsTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section id="start" class="landing-section section-wrap" aria-labelledby="start-title">
    <div class="section-heading" [moveInView]="{ y: [24, 0] }" moveInViewOnce="true">
      <h2 id="start-title">Four steps to the first island.</h2>
    </div>

    <div class="start-grid" [moveInView]="{ y: [28, 0] }" moveInViewOnce="true">
      <ol class="start-steps">
        <li>
          <volt-badge variant="outline" class="step-index">1</volt-badge>
          <div>
            <b>Install</b>
            <p>
              In an Analog 3 app. Controllers are separate packages: skip them if you need none.
            </p>
          </div>
        </li>
        <li>
          <volt-badge variant="outline" class="step-index">2</volt-badge>
          <div>
            <b>Configure Vite</b>
            <p>
              Put the plugin before <code>analog()</code>. It writes an empty browser stand-in for
              each Server Component.
            </p>
          </div>
        </li>
        <li>
          <volt-badge variant="outline" class="step-index">3</volt-badge>
          <div>
            <b>Configure TypeScript</b>
            <p>
              Turn on <code>experimentalDecorators</code>, compile the generated files, and add
              <code>src/generated</code> to <code>.gitignore</code>.
            </p>
          </div>
        </li>
        <li>
          <volt-badge variant="outline" class="step-index">4</volt-badge>
          <div>
            <b>Mark a component</b>
            <p>
              Add <code>&#64;ServerComponent()</code>, then name what hydrates with
              <code>[strataClient]</code>, as in
              <a href="#server-components-code">the example above</a>.
            </p>
          </div>
        </li>
      </ol>

      <volt-tabs class="integration-tabs start-tabs" value="install">
        <volt-tabs-list>
          <volt-tabs-trigger value="install">1 · Install</volt-tabs-trigger>
          <volt-tabs-trigger value="vite">2 · vite.config.ts</volt-tabs-trigger>
          <volt-tabs-trigger value="tsconfig">3 · tsconfig</volt-tabs-trigger>
        </volt-tabs-list>
        <volt-tabs-content value="install"
          ><strata-code-panel filename="terminal" language="shell" [code]="installExample"
        /></volt-tabs-content>
        <volt-tabs-content value="vite"
          ><strata-code-panel filename="vite.config.ts" [code]="viteExample"
        /></volt-tabs-content>
        <volt-tabs-content value="tsconfig"
          ><strata-code-panel
            filename="tsconfig.json and tsconfig.app.json"
            [code]="tsconfigExample"
        /></volt-tabs-content>
      </volt-tabs>
    </div>

    <a class="section-link" [href]="links.gettingStarted"
      >Read the guide <strata-icon name="arrow-right" [size]="16"
    /></a>
  </section>`,
})
export class QuickStartSectionComponent {
  protected readonly installExample = INSTALL_EXAMPLE;
  protected readonly viteExample = VITE_CONFIG_EXAMPLE;
  protected readonly tsconfigExample = TSCONFIG_EXAMPLE;
  protected readonly links = SITE_LINKS;
}
