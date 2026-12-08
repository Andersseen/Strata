import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { VoltButton } from "@voltui/components";

/**
 * An island with a slot. What the server writes between its tags is static server-rendered
 * content: the island keeps those nodes and adds behaviour around them.
 */
@Component({
  selector: "strata-composition-frame",
  imports: [VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="composition-island composition-frame" data-island="frame">
    <volt-button
      size="sm"
      variant="outline"
      type="button"
      [aria-expanded]="open()"
      (click)="open.set(!open())"
      >{{ open() ? "Hide" : "Show" }} {{ label() }}</volt-button
    >
    <div class="composition-slot" [hidden]="!open()"><ng-content /></div>
  </div>`,
})
export class CompositionFrameComponent {
  readonly label = input.required<string>();

  protected readonly open = signal(true);
}
