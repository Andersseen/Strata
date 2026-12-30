import "@strata-sc/server-components/server-only";

import { Injectable } from "@angular/core";

/** Compressed JavaScript of one page: everything it loads, and what it adds to the site's own. */
export interface PageCost {
  readonly total: string;
  readonly own: string;
}

export interface PageCosts {
  readonly strata: PageCost;
  readonly analog: PageCost;
  /** How much less the page with Strata downloads. */
  readonly saved: string;
}

/**
 * Written into the server bundle by `scripts/page-cost.ts`, from the files of the same build. It can
 * only live in server code: the browser files are what is being measured.
 */
const MEASURED = "__STRATA_PAGE_COSTS__";

@Injectable({ providedIn: "root" })
export class PageCostRepository {
  /** `undefined` in development, where there is no build to measure. */
  readonly costs: PageCosts | undefined = MEASURED.startsWith("{")
    ? (JSON.parse(MEASURED) as PageCosts)
    : undefined;
}
