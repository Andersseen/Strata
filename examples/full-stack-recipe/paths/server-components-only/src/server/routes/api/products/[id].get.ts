// src/server/routes/api/products/[id].get.ts (Server Components only)
import { createError, defineEventHandler, getRouterParam } from "h3";

// A native Nitro route. Server Components do not need Strata controllers: an island may call
// any public HTTP endpoint.
export default defineEventHandler((event) => {
  const id = getRouterParam(event, "id");

  if (id !== "42") throw createError({ statusCode: 404, statusMessage: "Not Found" });

  return { id, available: true };
});
