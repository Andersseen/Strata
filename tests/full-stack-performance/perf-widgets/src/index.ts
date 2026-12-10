import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
} from "@angular/core";

// Emitted by the installed library island. It must reach the browser output.
const LIBRARY_CLIENT_MARKER = "PERF_LIBRARY_CLIENT_MARKER";

interface ProbeEvent {
  readonly kind: "construct" | "render" | "effect" | "destroy";
  readonly slot: string;
  readonly at: number;
  readonly clickAt?: number;
}

const now = (): number => (typeof performance === "undefined" ? 0 : performance.now());

/** Browser-only timing probe of the benchmark (fixture code, not Strata runtime). */
function probe(event: ProbeEvent): void {
  if (typeof window === "undefined") return;

  const target = window as unknown as { __perfProbe?: ProbeEvent[] };

  (target.__perfProbe ??= []).push(event);
}

/**
 * A repeated island from an INSTALLED, partial-compiled Angular library: signal inputs, purely local
 * state (no request) and a local output. Each click adds exactly one to this instance only.
 */
@Component({
  selector: "perf-counter",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
      type="button"
      [attr.data-counter]="name()"
      [attr.data-marker]="marker"
      (click)="add($event)"
    >
      Add one to {{ name() }}
    </button>
    <output>Counter {{ name() }}: {{ value() }}</output>`,
})
export class PerfCounterComponent {
  readonly name = input.required<string>();
  readonly start = input(0);
  /** Local output: no parent binds it across the island boundary. */
  readonly changed = output<number>();

  protected readonly marker = LIBRARY_CLIENT_MARKER;
  private readonly added = signal(0);
  protected readonly value = () => this.start() + this.added();

  constructor() {
    probe({ kind: "construct", slot: "", at: now() });
    afterNextRender(() => probe({ kind: "render", slot: this.name(), at: now() }));
    inject(DestroyRef).onDestroy(() => probe({ kind: "destroy", slot: this.name(), at: now() }));
  }

  protected add(event: Event): void {
    this.added.update((count) => count + 1);
    this.changed.emit(this.value());
    probe({ kind: "effect", slot: this.name(), at: now(), clickAt: event.timeStamp });
  }
}
