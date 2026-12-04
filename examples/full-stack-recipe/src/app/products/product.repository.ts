// src/app/products/product.repository.ts
import "@strata-sc/server-components/server-only";

import { Injectable } from "@angular/core";

// A synthetic stand-in for server-owned data. It is used to compute a public value and is
// never returned. Real secrets belong in your platform's secret store, not in source.
const SUPPLIER_CONTRACTS: Readonly<Record<string, string>> = {
  "42": "STRATA_RECIPE_SECRET_CANARY_7D1A9C44E2B0",
};

export interface PublicProductView {
  readonly id: string;
  readonly name: string;
  readonly tier: "premium" | "standard";
}

@Injectable({ providedIn: "root" })
export class ProductRepository {
  findById(id: string): PublicProductView | undefined {
    const contract = Object.hasOwn(SUPPLIER_CONTRACTS, id) ? SUPPLIER_CONTRACTS[id] : undefined;

    if (!contract) return undefined;

    return { id, name: "Product 42", tier: contract.length > 20 ? "premium" : "standard" };
  }
}
