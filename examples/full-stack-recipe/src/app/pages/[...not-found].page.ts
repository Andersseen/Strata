// src/app/pages/[...not-found].page.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

// Every URL no other page claims, `/favicon.ico` included. Without this page the router throws
// for them, and the SSR failure contract answers 500 as for any other failed render.
@Component({
  selector: "app-not-found-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main>
    <h1>Page not found</h1>
    <a href="/">Home</a>
  </main>`,
})
export default class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE, { optional: true });

    if (response) response.statusCode = 404;
  }
}
