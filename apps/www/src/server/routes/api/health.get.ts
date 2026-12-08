import { defineEventHandler } from "h3";

/**
 * A native Nitro route beside the Strata controllers. It also has a structural job: Analog serves
 * `/api` from Nitro's own router only when `src/server/routes/api` exists. Without the directory
 * it installs a middleware that strips the prefix and forwards the request, and a controller
 * registered at `/api/...` is never reached.
 */
export default defineEventHandler(() => ({ status: "ok" }));
