import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  input,
  signal,
} from "@angular/core";

import { now, probe } from "./probe";
import { TileActionComponent } from "./tile-action.component";

// Emitted by the repeated local tile island. It must reach the browser output.
const TILE_CLIENT_MARKER = "PERF_TILE_CLIENT_MARKER";

interface PublicTile {
  readonly sku: string;
  readonly units: number;
}

/**
 * A repeated local island: many instances of this one component, each with its own signal inputs,
 * its own state and its own public request. The click arrives through a child's output.
 */
@Component({
  selector: "product-tile",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TileActionComponent],
  template: `<tile-action
      [sku]="sku()"
      [label]="label()"
      [busy]="loading()"
      [attr.data-marker]="marker"
      (pressed)="check($event)"
    />
    <output>{{ status() }}</output>`,
})
export class ProductTileComponent {
  readonly sku = input.required<string>();
  readonly label = input.required<string>();

  protected readonly marker = TILE_CLIENT_MARKER;
  protected readonly status = signal("Tile: not checked");
  protected readonly loading = signal(false);

  constructor() {
    probe({ kind: "construct", slot: "", at: now() });
    afterNextRender(() => probe({ kind: "render", slot: this.sku(), at: now() }));
    inject(DestroyRef).onDestroy(() => probe({ kind: "destroy", slot: this.sku(), at: now() }));
  }

  protected async check(clickAt: number): Promise<void> {
    this.loading.set(true);

    try {
      const response = await fetch(`/api/products/42/tiles/${encodeURIComponent(this.sku())}`);

      if (!response.ok) {
        this.status.set(`Tile: error ${response.status}`);

        return;
      }

      const tile = (await response.json()) as PublicTile;

      this.status.set(`Tile ${tile.sku}: ${tile.units} units`);
      probe({ kind: "effect", slot: this.sku(), at: now(), clickAt });
    } catch {
      this.status.set("Tile: network error");
    } finally {
      this.loading.set(false);
    }
  }
}
