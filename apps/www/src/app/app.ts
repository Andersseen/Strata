import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  PLATFORM_ID,
} from "@angular/core";
import { RouterOutlet } from "@angular/router";

import { BackToTopComponent } from "./components/back-to-top.component";
import { SiteFooterComponent } from "./components/site-footer.component";
import { SiteHeaderComponent } from "./components/site-header.component";

@Component({
  selector: "app-root",
  imports: [RouterOutlet, SiteHeaderComponent, SiteFooterComponent, BackToTopComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="site-shell" id="top">
    <strata-site-header />
    <router-outlet />
    <strata-site-footer />
    <strata-back-to-top />
  </div>`,
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    // The end-to-end tests wait for this mark; nothing on the page depends on it.
    afterNextRender(() => {
      this.document.documentElement.setAttribute("data-app-ready", "true");
    });
  }
}
