import { DOCUMENT } from "@angular/common";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from "@angular/core";

import { reuseOf } from "./reuse-probe";

/**
 * Reports whether hydration kept the server's DOM. It compares the marked elements of the live
 * document with the element objects recorded before Angular started (see reuse-probe.ts).
 */
@Component({
  selector: "strata-showcase-reuse",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "data-reuse-probe": "island" },
  template: `<div class="island-card showcase-island" [attr.data-reuse-state]="state()">
    <p class="island-tag"><span class="island-dot"></span>Client island · DOM reuse</p>
    <p class="island-props">
      {{ scope() }} marks server-owned elements and island hosts. Before Angular starts, the page
      remembers those element objects; this island then looks for them in the live document.
    </p>
    <output class="island-count" aria-live="polite">
      @switch (state()) {
        @case ("pending") {
          Waiting for hydration
        }
        @case ("reused") {
          {{ result().reused }} of {{ result().total }} marked nodes are the server's own
        }
        @default {
          {{ result().reused }} of {{ result().total }} marked nodes survived: some were recreated
        }
      }
    </output>
  </div>`,
})
export class ShowcaseReuseComponent {
  readonly scope = input.required<string>();

  private readonly document = inject(DOCUMENT);
  protected readonly result = signal({ total: 0, reused: 0 });
  private readonly checked = signal(false);
  protected readonly state = computed(() =>
    !this.checked()
      ? "pending"
      : this.result().total > 0 && this.result().reused === this.result().total
        ? "reused"
        : "recreated",
  );

  constructor() {
    afterNextRender(() => {
      this.result.set(reuseOf(this.document));
      this.checked.set(true);
    });
  }
}
