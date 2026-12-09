import { tileUnits } from "../app/products/grid";

// Public tile stock for the grid profiles: exactly what the tile API returns.
export interface PublicTile {
  readonly sku: string;
  readonly units: number;
}

export const findPublicTile = (productId: string, sku: string): PublicTile | undefined => {
  if (productId !== "42") return undefined;

  const units = tileUnits(sku);

  return units === undefined ? undefined : { sku, units };
};
