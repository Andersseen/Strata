// src/app/pages/products.[id].page.ts (Controllers only)
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ActivatedRoute } from "@angular/router";

import { ProductAvailabilityComponent } from "../products/product-availability.component";

// An ordinary Angular page, hydrated by Angular. It reaches the controller over public HTTP.
@Component({
  selector: "app-product-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductAvailabilityComponent],
  template: `<main>
    <h1>Product {{ id }}</h1>
    <product-availability [productId]="id" />
    <a href="/">Home</a>
  </main>`,
})
export default class ProductPage {
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id") ?? "";
}
