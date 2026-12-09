//@variant:server-only-import

import { Injectable } from "@angular/core";

import { fingerprint } from "./server-helper";
import { COUNTERS, TILES } from "./grid";
import type { CounterView, TileView } from "./grid";

const GRID_SERVER_MARKER = "PERF_GRID_SERVER_MARKER";

// Confidential in the Server Component arms: consumed to order the grid, never returned.
const PRIVATE_GRID_NOTE = "PERF_PRIVATE_GRID_CANARY_c41e";

export interface Grid {
  readonly tiles: readonly TileView[];
  readonly counters: readonly CounterView[];
  /** Computed at runtime from the server-owned marker and the private note. */
  readonly provenance: string;
}

@Injectable({ providedIn: "root" })
export class GridRepository {
  find(): Grid {
    return {
      tiles: TILES,
      counters: COUNTERS,
      provenance: `${fingerprint(GRID_SERVER_MARKER)}.${fingerprint(PRIVATE_GRID_NOTE)}`,
    };
  }
}
