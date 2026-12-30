import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { VoltNativeButton } from "@voltui/components";

@Component({
  selector: "strata-not-found",
  imports: [VoltNativeButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="section-wrap demo-page not-found">
    <p class="eyebrow">404</p>
    <h1>Page not found</h1>
    <p class="not-found-text">There is no page at this address. It may have moved.</p>
    <div class="hero-actions">
      <a voltButton class="primary-action" href="/docs">Documentation</a>
      <a voltButton variant="outline" class="secondary-action" href="/demos">Demos</a>
    </div>
  </main>`,
  styles: `
    .not-found {
      min-height: 60vh;
    }
    .not-found-text {
      margin-block: 1.5rem 2rem;
      color: var(--strata-muted);
    }
  `,
})
export default class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE, { optional: true });

    if (response) response.statusCode = 404;
  }
}
