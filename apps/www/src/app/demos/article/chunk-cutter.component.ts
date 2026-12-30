import { ChangeDetectionStrategy, Component, computed, input, signal } from "@angular/core";
import { VoltButton } from "@voltui/components";

import { LiveOutputDirective } from "../live-output.directive";

/** The interactive part of the article, the same in both pages: cut a text and decode the pieces. */
@Component({
  selector: "strata-chunk-cutter",
  imports: [LiveOutputDirective, VoltButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="island-card article-island">
    <p class="island-tag"><span class="island-dot"></span>Interactive · cut the text yourself</p>
    <p class="article-bytes" aria-hidden="true">
      @for (byte of bytes(); track $index) {
        <span [class.article-byte-cut]="$index === cut()">{{ byte }}</span>
      }
    </p>
    <div class="article-controls">
      <volt-button size="sm" variant="outline" type="button" (click)="move(-1)"
        >Cut earlier</volt-button
      >
      <volt-button size="sm" variant="outline" type="button" (click)="move(1)"
        >Cut later</volt-button
      >
    </div>
    <output class="article-result" strataLiveOutput>
      <span>Cut before byte {{ cut() + 1 }} of {{ bytes().length }}</span>
      <span
        >One decoder per piece: <b data-testid="article-naive">{{ naive() }}</b></span
      >
      <span
        >One decoder: <b data-testid="article-streamed">{{ streamed() }}</b></span
      >
    </output>
  </div>`,
})
export class ChunkCutterComponent {
  readonly text = input.required<string>();

  private readonly encoded = computed(() => new TextEncoder().encode(this.text()));
  protected readonly bytes = computed(() =>
    Array.from(this.encoded(), (byte) => byte.toString(16).padStart(2, "0")),
  );
  protected readonly cut = signal(4);
  private readonly pieces = computed(() => [
    this.encoded().slice(0, this.cut()),
    this.encoded().slice(this.cut()),
  ]);
  protected readonly naive = computed(() =>
    this.pieces()
      .map((piece) => new TextDecoder().decode(piece))
      .join(""),
  );
  protected readonly streamed = computed(() => {
    const decoder = new TextDecoder();

    return (
      this.pieces()
        .map((piece) => decoder.decode(piece, { stream: true }))
        .join("") + decoder.decode()
    );
  });

  protected move(by: number): void {
    this.cut.update((cut) => Math.min(Math.max(cut + by, 1), this.encoded().length - 1));
  }
}
