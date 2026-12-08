import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltAlert,
  VoltAlertDescription,
  VoltAlertTitle,
  VoltCard,
  VoltCardContent,
  VoltCardHeader,
  VoltCardTitle,
} from "@voltui/components";

import { DemoHeadingComponent } from "../../demos/demo-heading.component";
import { SecurityExampleComponent } from "../../demos/security/security-example.server-component";

@Component({
  selector: "strata-security-demo-page",
  imports: [
    DemoHeadingComponent,
    SecurityExampleComponent,
    VoltAlert,
    VoltAlertDescription,
    VoltAlertTitle,
    VoltCard,
    VoltCardContent,
    VoltCardHeader,
    VoltCardTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="security"
      eyebrow="SERVER-ONLY GRAPH · BUILD-TIME CONTRACT"
      title="A marked module cannot reach the browser"
      >A module that imports the server-only assertion declares that no browser build may contain
      it. The Strata Vite plugin enforces that at build time: the build fails, and says which import
      to move.</strata-demo-heading
    >

    <div class="security-grid">
      <volt-card>
        <volt-card-header
          ><volt-card-title>What the contract covers</volt-card-title></volt-card-header
        >
        <volt-card-content>
          <ul class="demo-list">
            <li>
              A module marked with
              <code>import "&#64;strata-sc/server-components/server-only"</code>, and any module
              that re-exports it.
            </li>
            <li>
              Every way browser code can reach it: a static import, a dynamic import, a barrel, a
              <code>?raw</code> or <code>?url</code> query, a lazy <code>&#64;defer</code> chunk and
              a pre-bundled dependency.
            </li>
            <li>The class of a <code>&#64;ServerComponent()</code> and what it alone imports.</li>
          </ul>
        </volt-card-content>
      </volt-card>
      <volt-card>
        <volt-card-header
          ><volt-card-title>What it does not cover</volt-card-title></volt-card-header
        >
        <volt-card-content>
          <ul class="demo-list">
            <li>
              An unmarked module. A secret in a file both graphs import ships like any other code.
            </li>
            <li>
              Data. Whatever a Server Component writes into its HTML or passes to an island as props
              is public by design.
            </li>
            <li>Runtime access control. Authorization still belongs in guards and services.</li>
          </ul>
        </volt-card-content>
      </volt-card>
    </div>

    <strata-security-example />

    <section class="security-example" aria-label="How the example is verified">
      <volt-alert variant="info" class="security-verified">
        <volt-alert-title>How this page is kept honest</volt-alert-title>
        <volt-alert-description
          >This text is not written by hand and left to age. A test in this repository writes the
          three files above to a temporary project, runs a real Vite production build with the
          plugin this site uses, and requires the failure to contain this diagnostic. Two more
          builds accompany it: the fixed code builds without the canary in its output, and the same
          import without the assertion does ship the canary, which shows the scan can see
          it.</volt-alert-description
        >
      </volt-alert>
      <p class="demo-footnote">
        Nothing on this page is reachable at runtime: there is no endpoint to attack and no secret
        behind it. The canary is a made-up string.
      </p>
    </section>
  </main>`,
})
export default class SecurityDemoPage {}
