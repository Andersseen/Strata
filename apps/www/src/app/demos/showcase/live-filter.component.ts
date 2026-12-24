import { ChangeDetectionStrategy, Component, computed, input, signal } from "@angular/core";
import { VoltButton, VoltSwitch } from "@voltui/components";

import { LiveOutputDirective } from "../live-output.directive";

import type { ShowcaseArea, ShowcaseTask } from "./showcase.repository";

type AreaFilter = ShowcaseArea | "all";

/**
 * The server passes the tasks as plain data; filtering them is this island's own state. The type
 * import above is erased at build time, so the server-only repository does not follow it here.
 */
@Component({
  selector: "strata-showcase-filter",
  imports: [LiveOutputDirective, VoltButton, VoltSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "data-reuse-probe": "island" },
  template: `<div class="island-card showcase-island showcase-filter">
    <p class="island-tag"><span class="island-dot"></span>Client island · task filter</p>
    <div class="showcase-filter-controls" role="group" aria-label="Filter tasks by area">
      @for (option of options; track option) {
        <volt-button
          size="sm"
          type="button"
          [variant]="area() === option ? 'solid' : 'outline'"
          [aria-pressed]="area() === option"
          (click)="area.set(option)"
          >{{ option }}</volt-button
        >
      }
      <label class="playground-switch" for="showcase-open-only">
        <volt-switch id="showcase-open-only" [(checked)]="openOnly" />
        <span>Open only</span>
      </label>
    </div>
    <output class="island-count" strataLiveOutput
      >{{ visible().length }} of {{ tasks().length }} tasks</output
    >
    <ul class="showcase-tasks">
      @for (task of visible(); track task.id) {
        <li [attr.data-done]="task.done">
          <span>{{ task.title }}</span><small
            >{{ task.area }} · {{ task.done ? "done" : "open" }}</small
          >
        </li>
      } @empty {
        <li class="showcase-tasks-empty">No task matches.</li>
      }
    </ul>
  </div>`,
})
export class ShowcaseFilterComponent {
  readonly tasks = input.required<readonly ShowcaseTask[]>();

  protected readonly options: readonly AreaFilter[] = ["all", "runtime", "docs", "release"];
  protected readonly area = signal<AreaFilter>("all");
  protected readonly openOnly = signal(false);
  protected readonly visible = computed(() =>
    this.tasks().filter(
      (task) =>
        (this.area() === "all" || task.area === this.area()) && !(this.openOnly() && task.done),
    ),
  );
}
