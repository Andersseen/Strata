// src/server/products/products.controller.ts
import { StrataAnalogHttpError, jsonResponse } from "@strata-sc/analog";
import type { StrataAnalogRequest } from "@strata-sc/analog";
import { Controller, Get, Post } from "@strata-sc/core";
import { z } from "zod";

const reservation = z.object({ quantity: z.number().int().min(1).max(10) });

const PRODUCTS: Readonly<Record<string, { id: string; available: boolean }>> = {
  "42": { id: "42", available: true },
};

@Controller("/api/products")
export class ProductsController {
  @Get("/:id")
  findOne(request: StrataAnalogRequest) {
    return this.require(request);
  }

  @Post("/:id/reservations")
  async reserve(request: StrataAnalogRequest) {
    const product = this.require(request);
    // Validates content type, size and shape. `readJson<T>()` would only assert a type.
    const input = await request.readValidatedJson(reservation);

    return jsonResponse({ productId: product.id, quantity: input.quantity }, { status: 201 });
  }

  private require(request: StrataAnalogRequest) {
    const id = request.params["id"] ?? "";
    const product = Object.hasOwn(PRODUCTS, id) ? PRODUCTS[id] : undefined;

    if (!product) throw new StrataAnalogHttpError(404, "product_not_found");

    return product;
  }
}
