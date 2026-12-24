import { DOCUMENT, inject, provideEnvironmentInitializer } from "@angular/core";
import type { EnvironmentProviders } from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";

import { writeHead } from "./head";

/**
 * Keeps the head right when the Router moves between pages in the browser. The first navigation is
 * skipped: the server already wrote that head, and only the server knows whether the page was found.
 */
export function provideBrowserHead(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const document = inject(DOCUMENT);
    let first = true;

    inject(Router).events.subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      // After the new page has rendered, so its own title is already in the head.
      if (!first) setTimeout(() => writeHead(document, event.urlAfterRedirects, false));
      first = false;
    });
  });
}
