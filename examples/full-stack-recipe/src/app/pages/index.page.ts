// src/app/pages/index.page.ts
import { ChangeDetectionStrategy, Component } from "@angular/core";

// A plain `href`: server-owned routes are reached by document navigation.
@Component({
  selector: "app-home-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main>
    <h1>Strata recipe</h1>
    <a id="to-product" href="/products/42">Product 42</a>
  </main>`,
})
export default class HomePage {}
