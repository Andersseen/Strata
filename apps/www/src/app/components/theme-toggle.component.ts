import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { VoltNativeButton } from "@voltui/components";
import { MoveAnimateDirective, MoveTapDirective } from "angular-movement";

import { ThemeService } from "../theme.service";

import { IconComponent } from "./icon.component";

@Component({
  selector: "strata-theme-toggle",
  imports: [MoveAnimateDirective, MoveTapDirective, IconComponent, VoltNativeButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
    voltButton
    variant="outline"
    size="icon"
    class="theme-toggle"
    type="button"
    moveWhileTap="press"
    (click)="theme.toggle()"
    [attr.aria-label]="label()"
  >
    @if (theme.theme() === "dark") {
      <strata-icon name="moon" [size]="16" move="icon-pulse" />
    } @else {
      <strata-icon name="sun" [size]="16" move="icon-pulse" />
    }
  </button>`,
})
export class ThemeToggleComponent {
  protected readonly theme = inject(ThemeService);
  protected label = () =>
    this.theme.theme() === "dark" ? "Switch to light theme" : "Switch to dark theme";
}
