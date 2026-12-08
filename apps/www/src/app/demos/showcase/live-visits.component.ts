import { afterNextRender, ChangeDetectionStrategy, Component, input, signal } from "@angular/core";

const VISITS_KEY = "strata.showcase.documents";

/**
 * Makes document navigation visible: the count lives in session storage and grows once per
 * document this tab loads, and the navigation type comes from the browser's own timing entry.
 */
@Component({
  selector: "strata-showcase-visits",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "data-reuse-probe": "island" },
  template: `<div class="island-card showcase-island" [attr.data-visits]="documents() ?? 'pending'">
    <p class="island-tag"><span class="island-dot"></span>Client island · document navigation</p>
    <p class="island-props">
      This is the <code>{{ page() }}</code> document. Moving between the two showcase pages loads a
      new document: island state starts again, and the server renders again.
    </p>
    <output class="island-count" aria-live="polite">
      @if (documents(); as count) {
        Showcase documents loaded in this tab: {{ count }} · this one by {{ type() }}
      } @else {
        Waiting for hydration
      }
    </output>
  </div>`,
})
export class ShowcaseVisitsComponent {
  readonly page = input.required<string>();

  protected readonly documents = signal<number | null>(null);
  protected readonly type = signal("navigate");

  constructor() {
    afterNextRender(() => {
      const entry = performance.getEntriesByType("navigation")[0] as
        PerformanceNavigationTiming | undefined;

      this.type.set(entry?.type ?? "navigate");
      this.documents.set(countDocument());
    });
  }
}

/** Once per document, even if the island is created more than once in it. */
let counted: number | undefined;

function countDocument(): number {
  if (counted !== undefined) return counted;

  try {
    counted = Number(sessionStorage.getItem(VISITS_KEY) ?? "0") + 1;
    sessionStorage.setItem(VISITS_KEY, String(counted));
  } catch {
    counted = 1;
  }

  return counted;
}
