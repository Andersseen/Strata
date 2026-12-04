// src/server/routes/api/health.get.ts
import { defineEventHandler } from "h3";

// A native Nitro route beside Strata controllers. Nitro serves it; Strata does not.
export default defineEventHandler(() => ({ status: "ok" }));
