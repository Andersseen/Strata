import { isPlatformBrowser } from "@angular/common";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  NgZone,
  PLATFORM_ID,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { VoltNativeButton } from "@voltui/components";
import { MoveTapDirective } from "angular-movement";

import { MENU_LINKS } from "../links";

import { IconComponent } from "./icon.component";
import { ThemeToggleComponent } from "./theme-toggle.component";

/**
 * One list of links for every width. On a phone the stylesheet leaves it to the browser's own
 * `popover`: it opens and closes, takes Escape and a tap outside, and needs no code, so the menu
 * works before hydration too.
 */
@Component({
  selector: "strata-site-header",
  imports: [MoveTapDirective, IconComponent, ThemeToggleComponent, VoltNativeButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<header class="site-header" [class.is-scrolled]="scrolled()">
    <a class="skip-link" href="#main">Skip to content</a>
    <nav class="nav-wrap" aria-label="Primary navigation">
      <a class="brand" href="/" aria-label="Strata home"
        ><img class="brand-logo" src="/strata-mark.svg" width="28" height="28" alt="" /><span
          >strata</span
        ></a
      >
      <ul id="site-menu" class="nav-links" popover (toggle)="onToggle($event)">
        @for (link of menu; track link.href) {
          <li>
            <a
              voltButton
              variant="ghost"
              size="sm"
              [href]="link.href"
              [attr.target]="link.href.startsWith('/') ? null : '_blank'"
              [attr.rel]="link.href.startsWith('/') ? null : 'noopener noreferrer'"
              [attr.aria-current]="current() === link.href ? 'page' : null"
              >{{ link.label }}</a
            >
          </li>
        }
      </ul>
      <div class="nav-actions">
        <strata-theme-toggle />
        <button
          voltButton
          variant="outline"
          size="icon"
          class="menu-button"
          type="button"
          aria-label="Menu"
          popovertarget="site-menu"
          [attr.aria-expanded]="menuOpen()"
          moveWhileTap="press"
        >
          <strata-icon [name]="menuOpen() ? 'x-mark' : 'bars-3'" [size]="20" />
        </button>
      </div>
    </nav>
  </header>`,
})
export class SiteHeaderComponent {
  protected readonly menu = MENU_LINKS;
  protected readonly menuOpen = signal(false);
  protected readonly scrolled = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);

  /** The most specific link the address is under: the comparison is also a documentation page. */
  protected readonly current = computed(() => {
    const path = this.url().split(/[?#]/)[0];

    return this.menu
      .map(({ href }) => href)
      .filter((href) => path === href || path.startsWith(`${href}/`))
      .sort((a, b) => b.length - a.length)[0];
  });

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.url.set(event.urlAfterRedirects);
    });

    if (browser) afterNextRender(() => this.watchScroll());
  }

  protected onToggle(event: Event): void {
    this.menuOpen.set((event as ToggleEvent).newState === "open");
  }

  private watchScroll(): void {
    const view = this.document.defaultView;
    if (!view) return;

    const update = () => {
      const scrolled = view.scrollY > 8;
      if (scrolled !== this.scrolled()) this.zone.run(() => this.scrolled.set(scrolled));
    };

    this.zone.runOutsideAngular(() => view.addEventListener("scroll", update, { passive: true }));
    update();
    this.destroyRef.onDestroy(() => view.removeEventListener("scroll", update));
  }
}
