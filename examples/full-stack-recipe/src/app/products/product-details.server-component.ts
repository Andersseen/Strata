// src/app/products/product-details.server-component.ts
import { RESPONSE } from "@analogjs/router/tokens";
import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import type { OnInit } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { ProductAvailabilityComponent } from "./product-availability.component";
import { ProductRepository } from "./product.repository";

@ServerComponent()
@Component({
  selector: "product-details",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductAvailabilityComponent, StrataClientBoundary],
  template: `@if (product(); as product) {
      <article>
        <h1>{{ product.name }}</h1>
        <p id="tier">Tier: {{ product.tier }}</p>
        <!-- Everything inside [strataClient] is public browser data. -->
        <product-availability [productId]="product.id" [strataClient]="{ productId: product.id }" />
      </article>
    } @else {
      <p id="not-found">Product not found</p>
    }`,
})
export class ProductDetailsServerComponent implements OnInit {
  private readonly products = inject(ProductRepository);
  private readonly response = inject(RESPONSE, { optional: true });

  readonly productId = input.required<string>();

  protected readonly product = computed(() => this.products.findById(this.productId()));

  // This class only runs on the server, before the response is sent, so it can choose the status.
  ngOnInit(): void {
    if (!this.product() && this.response) this.response.statusCode = 404;
  }
}
