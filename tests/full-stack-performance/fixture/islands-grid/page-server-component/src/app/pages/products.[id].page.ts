import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  inject,
} from "@angular/core";
import { ActivatedRoute } from "@angular/router";

import { ProductDetailsServerComponent } from "../products/product-details.server-component";

@Component({
  selector: "app-product-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductDetailsServerComponent],
  template: `<main>
      <product-details [productId]="id" />
    </main>
    <nav><a id="to-about" href="/about">About (document link)</a></nav>`,
})
export default class ProductPage {
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id") ?? "";

  constructor() {
    // Benchmark hook (browser only, identical in all four arms): lets the smoke destroy the
    // application and observe each island's own cleanup.
    const appRef = inject(ApplicationRef);

    afterNextRender(() => {
      (window as unknown as { __perfApp?: ApplicationRef }).__perfApp = appRef;
    });
  }
}
