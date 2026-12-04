// src/app/products/product-availability.component.ts
import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";

// The interactive island: an ordinary component. It reaches the server only over public HTTP.
@Component({
  selector: "product-availability",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" [disabled]="loading()" (click)="refresh()">
      Check availability
    </button>
    <output aria-live="polite">{{ status() }}</output>`,
})
export class ProductAvailabilityComponent {
  readonly productId = input.required<string>();

  protected readonly status = signal("Not checked");
  protected readonly loading = signal(false);

  protected async refresh(): Promise<void> {
    this.loading.set(true);

    try {
      const response = await fetch(`/api/products/${encodeURIComponent(this.productId())}`);

      if (!response.ok) {
        this.status.set(`Error ${response.status}`);
        return;
      }

      const product = (await response.json()) as { readonly available: boolean };
      this.status.set(product.available ? "Available" : "Unavailable");
    } catch {
      this.status.set("Network error");
    } finally {
      this.loading.set(false);
    }
  }
}
