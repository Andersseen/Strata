// Asserted server-only: the build fails if any browser code imports this module.
import "@strata-sc/server-components/server-only";

import { Injectable } from "@angular/core";

// Qualification evidence (`pnpm test:www:server-components`); never rendered as text.
const SHOWCASE_SERVER_CANARY = "STRATA_WWW_SHOWCASE_SERVER_CANARY";

export type ShowcaseArea = "runtime" | "docs" | "release";

/** Plain data: this is what crosses a `[strataClient]` boundary as an island's props. */
export interface ShowcaseTask {
  readonly id: string;
  readonly title: string;
  readonly area: ShowcaseArea;
  readonly done: boolean;
}

export interface ShowcaseBoard {
  /** When this response was rendered. The browser never recomputes it. */
  readonly renderedAt: string;
  readonly runtime: string;
  readonly tasks: readonly ShowcaseTask[];
  readonly areas: readonly {
    readonly area: ShowcaseArea;
    readonly open: number;
    readonly done: number;
  }[];
  /** Opaque, derived at runtime from the canary: proof that this module executed. */
  readonly evidence: string;
}

export interface OwnershipRow {
  readonly part: string;
  readonly kind: string;
  readonly runs: "server" | "browser";
  readonly shipped: boolean;
}

const TASKS: readonly ShowcaseTask[] = [
  { id: "t1", title: "Freeze the dependency tuple", area: "release", done: true },
  { id: "t2", title: "Rehearse the artifact transfer", area: "release", done: false },
  { id: "t3", title: "End a streamed body on disconnect", area: "runtime", done: true },
  { id: "t4", title: "Refuse forwarded boundaries", area: "runtime", done: true },
  { id: "t5", title: "Measure hydration with 32 islands", area: "runtime", done: false },
  { id: "t6", title: "Write the migration guide", area: "docs", done: false },
  { id: "t7", title: "Sync the generated reference", area: "docs", done: true },
];

const AREAS: readonly ShowcaseArea[] = ["runtime", "docs", "release"];

function fingerprint(value: string): string {
  let hash = 0;

  for (let index = 0; index < value.length; index++) {
    hash = (Math.imul(hash, 31) + value.charCodeAt(index)) | 0;
  }

  return (hash >>> 0).toString(16);
}

/** The synthetic data source of the showcase. Only Server Components inject it. */
@Injectable({ providedIn: "root" })
export class ShowcaseRepository {
  board(): ShowcaseBoard {
    return {
      renderedAt: new Date().toISOString(),
      runtime:
        typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers"
          ? "Cloudflare Workers"
          : "Node.js",
      tasks: TASKS,
      areas: AREAS.map((area) => {
        const tasks = TASKS.filter((task) => task.area === area);
        const done = tasks.filter((task) => task.done).length;

        return { area, open: tasks.length - done, done };
      }),
      evidence: fingerprint(SHOWCASE_SERVER_CANARY),
    };
  }

  ownership(): readonly OwnershipRow[] {
    return [
      { part: "ShowcaseOverview", kind: "Server Component", runs: "server", shipped: false },
      { part: "ShowcaseOwnership", kind: "Server Component", runs: "server", shipped: false },
      { part: "ShowcaseAreas", kind: "Server-owned component", runs: "server", shipped: false },
      { part: "ShowcaseRepository", kind: "Injected service", runs: "server", shipped: false },
      { part: "ShowcaseCounter", kind: "Client island", runs: "browser", shipped: true },
      { part: "ShowcaseFilter", kind: "Client island", runs: "browser", shipped: true },
      { part: "ShowcaseReuse", kind: "Client island", runs: "browser", shipped: true },
      { part: "ShowcaseVisits", kind: "Client island", runs: "browser", shipped: true },
    ];
  }
}
