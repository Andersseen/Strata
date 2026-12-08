import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

import { SECURITY_DIAGNOSTIC, SECURITY_FILES, SECURITY_FIXED_FILES } from "./security-example";

/**
 * The example of /demos/security, rendered on the server. The diagnostic it quotes is the text of
 * the plugin's own build error, and the site's leak scan requires that text to be absent from every
 * browser file: as a Server Component, this markup arrives as HTML and no browser chunk carries it.
 */
@ServerComponent()
@Component({
  selector: "strata-security-example",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="security-example" aria-labelledby="security-example-title">
    <h2 id="security-example-title">An illegal import, rejected</h2>
    <p class="demo-lede">
      Three files. The repository is marked server-only and holds a synthetic canary. The chart is
      browser code and imports it anyway.
    </p>
    <ol class="security-files">
      @for (file of files; track file.label) {
        <li>
          <figure class="security-file" [attr.data-file]="file.id">
            <figcaption>
              {{ file.label }} · <code>{{ file.name }}</code>
            </figcaption>
            <pre class="playground-wire"><code>{{ file.code }}</code></pre>
          </figure>
        </li>
      }
    </ol>
    <h3 class="security-output-title">What the production build answers</h3>
    <pre class="playground-wire security-diagnostic" data-testid="security-diagnostic">{{
      diagnostic
    }}</pre>
  </section>`,
})
export class SecurityExampleComponent {
  protected readonly files = [
    {
      id: "repository",
      label: "Server-only module",
      name: "src/app/billing.repository.ts",
      code: SECURITY_FILES["src/app/billing.repository.ts"],
    },
    {
      id: "chart",
      label: "Browser code",
      name: "src/app/totals-chart.ts",
      code: SECURITY_FILES["src/app/totals-chart.ts"],
    },
    {
      id: "fixed",
      label: "The fix",
      name: "src/app/totals-chart.ts",
      code: SECURITY_FIXED_FILES["src/app/totals-chart.ts"],
    },
  ] as const;
  protected readonly diagnostic = SECURITY_DIAGNOSTIC;
}
