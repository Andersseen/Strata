// src/app/pages/products.[id].page.ts
import { defineRouteMeta } from "@analogjs/router";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { strataDocumentNavigationGuard } from "@strata-sc/server-components/navigation";

import { ProductDetailsServerComponent } from "../products/product-details.server-component";

// A later Angular Router activation of this route becomes a real document request.
export const routeMeta = defineRouteMeta({
  canActivate: [strataDocumentNavigationGuard],
});

@Component({
  selector: "app-product-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductDetailsServerComponent],
  template: `<main>
    <product-details [productId]="id" />
    <a href="/">Home</a>
  </main>`,
})
export default class ProductPage {
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id") ?? "";
}
