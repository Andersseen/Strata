import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { VoltButton } from "@voltui/components";

// Without this page the router throws for an unknown URL, and the SSR failure contract answers 500.
@Component({
  selector: "relay-not-found",
  imports: [VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="not-found">
    <h1>Page not found</h1>
    <p>This page does not exist.</p>
    <a voltButton href="/">Back to Relay</a>
  </main>`,
  styles: `
    .not-found {
      display: grid;
      justify-items: start;
      gap: 1rem;
      padding: 6rem 1.5rem;
    }
  `,
})
export default class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE, { optional: true });

    if (response) response.statusCode = 404;
  }
}
