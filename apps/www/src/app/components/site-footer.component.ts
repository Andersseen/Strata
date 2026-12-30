import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

import { SITE_LINKS } from "../links";

/** Links and text on every page: the browser needs its HTML, not its code. */
@ServerComponent()
@Component({
  selector: "strata-site-footer",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<footer class="footer section-wrap">
    <div class="footer-brand">
      <a class="brand" href="/"
        ><img class="brand-logo" src="/strata-mark.svg" width="28" height="28" alt="" /><span
          >strata</span
        ></a
      >
      <p>Server Components and structured APIs for Angular and Analog.</p>
    </div>
    <nav class="footer-columns" aria-label="Footer">
      @for (column of columns; track column.title) {
        <div>
          <h2>{{ column.title }}</h2>
          <ul>
            @for (item of column.items; track item.label) {
              <li>
                <a
                  [href]="item.href"
                  [attr.target]="item.href.startsWith('/') ? null : '_blank'"
                  [attr.rel]="item.href.startsWith('/') ? null : 'noopener noreferrer'"
                  >{{ item.label }}</a
                >
              </li>
            }
          </ul>
        </div>
      }
    </nav>
    <div class="footer-bottom">
      <p>MIT © {{ year }} Strata contributors</p>
      <p>Built with Analog, Strata Server Components, Volt UI and Angular Movement.</p>
    </div>
  </footer>`,
})
export class SiteFooterComponent {
  protected readonly year = new Date().getFullYear();
  protected readonly columns = [
    {
      title: "Project",
      items: [
        { label: "Documentation", href: SITE_LINKS.docs },
        { label: "Demonstrations", href: SITE_LINKS.demos },
        { label: "Getting started", href: SITE_LINKS.gettingStarted },
        { label: "Releases", href: SITE_LINKS.releases },
        { label: "Issues", href: "https://github.com/Andersseen/Strata/issues" },
      ],
    },
    {
      title: "Packages",
      items: [
        {
          label: "@strata-sc/server-components",
          href: "https://www.npmjs.com/package/@strata-sc/server-components",
        },
        { label: "@strata-sc/core", href: "https://www.npmjs.com/package/@strata-sc/core" },
        { label: "@strata-sc/analog", href: "https://www.npmjs.com/package/@strata-sc/analog" },
      ],
    },
    {
      title: "Ecosystem",
      items: [
        { label: "AnalogJS", href: "https://analogjs.org" },
        { label: "Volt UI", href: "https://voltui.dev" },
        { label: "Angular Movement", href: "https://github.com/Andersseen/angular-movement" },
        { label: "Lumen Icons", href: "https://github.com/Andersseen/lumen-icons" },
      ],
    },
  ] as const;
}
