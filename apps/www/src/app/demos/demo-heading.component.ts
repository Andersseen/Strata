import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { VoltNativeButton } from "@voltui/components";

import { IconComponent } from "../components/icon.component";

import { DEMO_LINKS } from "./demo-links";
import type { DemoId } from "./demo-links";

/**
 * The heading every demonstration shares: the way back to the index, the page title and the other
 * demonstrations. Links are plain document links: each demonstration is its own document.
 */
@Component({
  selector: "strata-demo-heading",
  imports: [IconComponent, VoltNativeButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<header class="demo-heading">
    <a class="demo-back" href="/demos"
      ><strata-icon name="arrow-left" [size]="14" />All demonstrations</a
    >
    <p class="eyebrow">{{ eyebrow() }}</p>
    <h1>{{ title() }}</h1>
    <p class="demo-lede"><ng-content /></p>
    <nav class="demo-nav" aria-label="Demonstrations">
      @for (demo of demos; track demo.id) {
        <a
          voltButton
          size="sm"
          [variant]="demo.id === current() ? 'solid' : 'outline'"
          [attr.aria-current]="demo.id === current() ? 'page' : null"
          [href]="demo.path"
          >{{ demo.title }}</a
        >
      }
    </nav>
  </header>`,
})
export class DemoHeadingComponent {
  readonly current = input.required<DemoId>();
  readonly eyebrow = input.required<string>();
  readonly title = input.required<string>();

  protected readonly demos = DEMO_LINKS;
}
