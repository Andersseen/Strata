import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { VoltButton } from "@voltui/components";

/** The smallest island: one signal input from the server, one signal of its own. */
@Component({
  selector: "strata-composition-toggle",
  imports: [VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="composition-island" [attr.data-island]="name()">
    <volt-button
      size="sm"
      type="button"
      [variant]="on() ? 'solid' : 'outline'"
      [aria-pressed]="on()"
      (click)="on.set(!on())"
      >{{ name() }}: {{ on() ? "on" : "off" }}</volt-button
    >
  </span>`,
})
export class CompositionToggleComponent {
  readonly name = input.required<string>();

  protected readonly on = signal(false);
}
