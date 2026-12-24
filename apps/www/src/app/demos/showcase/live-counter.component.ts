import { ChangeDetectionStrategy, Component, computed, input, signal } from "@angular/core";
import { VoltButton } from "@voltui/components";

import { LiveOutputDirective } from "../live-output.directive";

/**
 * A client island used more than once on the page. Each instance receives its own props from the
 * server and keeps its own signals: changing one never touches another.
 */
@Component({
  selector: "strata-showcase-counter",
  imports: [LiveOutputDirective, VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "data-reuse-probe": "island" },
  template: `<div class="island-card showcase-island" [attr.data-counter]="label()">
    <p class="island-tag"><span class="island-dot"></span>Client island · {{ label() }}</p>
    <p class="island-props">
      Server props: start <code>{{ start() }}</code>, step <code>{{ step() }}</code>. Signals:
      <code>offset</code> → <code>count</code> → <code>parity</code>.
    </p>
    <div class="island-actions">
      <volt-button
        variant="outline"
        size="sm"
        type="button"
        [aria-label]="'Decrease ' + label() + ': −' + step()"
        (click)="change(-1)"
        >−{{ step() }}</volt-button
      >
      <output class="island-count" strataLiveOutput>{{ count() }} · {{ parity() }}</output>
      <volt-button
        size="sm"
        type="button"
        [aria-label]="'Increase ' + label() + ': +' + step()"
        (click)="change(1)"
        >+{{ step() }}</volt-button
      >
    </div>
  </div>`,
})
export class ShowcaseCounterComponent {
  readonly label = input.required<string>();
  readonly start = input.required<number>();
  readonly step = input.required<number>();

  private readonly offset = signal(0);
  protected readonly count = computed(() => this.start() + this.offset());
  protected readonly parity = computed(() => (this.count() % 2 === 0 ? "even" : "odd"));

  protected change(direction: 1 | -1): void {
    this.offset.update((offset) => offset + direction * this.step());
  }
}
