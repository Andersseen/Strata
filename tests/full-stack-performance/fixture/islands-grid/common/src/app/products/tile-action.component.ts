import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** A child of each tile. Its `pressed` output is handled by the tile: a purely local output. */
@Component({
  selector: "tile-action",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
    type="button"
    [attr.data-tile-sku]="sku()"
    [disabled]="busy()"
    (click)="pressed.emit($event.timeStamp)"
  >
    Check {{ label() }}
  </button>`,
})
export class TileActionComponent {
  readonly sku = input.required<string>();
  readonly label = input.required<string>();
  readonly busy = input(false);
  readonly pressed = output<number>();
}
