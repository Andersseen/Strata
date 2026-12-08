import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { VoltButton } from "@voltui/components";

/** A child of an island, not a boundary itself. It reports through a signal output. */
@Component({
  selector: "strata-composition-stepper",
  imports: [VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<volt-button size="sm" variant="outline" type="button" (click)="stepped.emit(by())"
    >Step by {{ by() }}</volt-button
  >`,
})
export class CompositionStepperComponent {
  readonly by = input.required<number>();
  readonly stepped = output<number>();
}
