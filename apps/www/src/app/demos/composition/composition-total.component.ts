import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";

import { LiveOutputDirective } from "../live-output.directive";

import { CompositionStepperComponent } from "./composition-stepper.component";

/**
 * An island that listens to its own children's signal outputs. Outputs are handled in the browser,
 * so the listener lives in this client template: a server-owned template may not bind one.
 */
@Component({
  selector: "strata-composition-total",
  imports: [LiveOutputDirective, CompositionStepperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="composition-island" data-island="total">
    @for (step of steps(); track step) {
      <strata-composition-stepper [by]="step" (stepped)="add($event)" />
    }
    <output strataLiveOutput>Total: {{ total() }}</output>
  </span>`,
})
export class CompositionTotalComponent {
  readonly steps = input.required<readonly number[]>();

  protected readonly total = signal(0);

  protected add(amount: number): void {
    this.total.update((total) => total + amount);
  }
}
