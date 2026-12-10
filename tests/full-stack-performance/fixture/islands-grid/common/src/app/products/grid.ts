import { GRID_COUNTERS, GRID_TILES } from "./grid.generated";

/**
 * The public layout of the 8-, 32- and 128-island profiles: the three distinct islands of the
 * three-island profile, then `GRID_TILES` repeated local tiles and `GRID_COUNTERS` repeated
 * installed-library counters. `grid.generated.ts` is written by tools/performance/lib/arms.ts.
 * Everything here is public: it is exactly what the islands and the tile API expose.
 */
export interface TileView {
  readonly sku: string;
  readonly label: string;
}

export interface CounterView {
  readonly name: string;
  readonly start: number;
}

const pad = (index: number): string => String(index + 1).padStart(3, "0");

export const TILES: readonly TileView[] = Array.from({ length: GRID_TILES }, (_, index) => ({
  sku: `t${pad(index)}`,
  label: `Tile ${pad(index)}`,
}));

export const COUNTERS: readonly CounterView[] = Array.from(
  { length: GRID_COUNTERS },
  (_, index) => ({ name: `c${pad(index)}`, start: (index * 7) % 50 }),
);

/** The public stock of one tile; distinct per tile so a response can never be confused. */
export const tileUnits = (sku: string): number | undefined => {
  const tile = TILES.find((candidate) => candidate.sku === sku);

  return tile ? (Number.parseInt(sku.slice(1), 10) * 13) % 97 : undefined;
};
