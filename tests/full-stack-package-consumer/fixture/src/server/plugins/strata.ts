import { registerControllers } from "@strata-sc/analog";
import type { StrataAnalogInterceptor } from "@strata-sc/analog";
import { defineNitroPlugin } from "nitropack/runtime";

import {
  needsReader,
  openChunkReader,
  StreamingController,
  streamingGuard,
  streamingInterceptor,
} from "../strata/streaming.controller";
import {
  CorrelatedController,
  CorrelatedLogController,
  recordCorrelated,
  stage,
} from "../strata/correlated.controller";
import { lifecycleStats } from "../strata/lifecycle-stats";
import { ProductsController } from "../strata/products.controller";
import { QualificationController } from "../strata/qualification.controller";
import { HttpContractController } from "../strata/http-contract.controller";
import {
  GuardedProductsController,
  syntheticAuthorizationGuard,
} from "../strata/guarded-products.controller";
import {
  ProtectedProductsController,
  protectedControllerGuard,
} from "../strata/protected.controller";

const interceptController: StrataAnalogInterceptor = async (_context, next) => next();

// The documented Nitro integration: Strata only adds routes to the router Nitro
// already owns. The controller factory is plain TypeScript; there is no Angular
// injector here and none is shared with SSR.
//
// `/api` is an explicitly owned API namespace: an unknown `/api/*` path answers a
// JSON 404 instead of the Analog HTML shell, and a known path with an unsupported
// method answers 405 with `Allow`. The native `GET /api/health` route is declared
// so its wrong-method answer is accurate too; it is still served by Nitro itself.
const apiBoundary = {
  prefixes: ["/api"],
  options: "allow",
  nativeRoutes: [{ path: "/api/health", methods: ["GET"] }],
} as const;

export default defineNitroPlugin((nitroApp) => {
  registerControllers(nitroApp.router, [ProductsController, QualificationController], {
    apiBoundary,
    controllerFactory: (Controller, { onCleanup }) => {
      lifecycleStats.created++;
      onCleanup(() => {
        lifecycleStats.cleaned++;
      });

      return new Controller();
    },
    interceptors: [interceptController],
  });
  registerControllers(nitroApp.router, [GuardedProductsController], {
    guards: [syntheticAuthorizationGuard],
    interceptors: [interceptController],
  });
  registerControllers(nitroApp.router, [ProtectedProductsController], {
    guards: [protectedControllerGuard],
    interceptors: [interceptController],
  });
  registerControllers(nitroApp.router, [HttpContractController], {
    interceptors: [interceptController],
  });
  // HTTP streaming lifecycle (docs/archive/research/analog-stream-lifecycle-v07.md): each request
  // opens its own reader and `streamResponse()` keeps it open until the body ends.
  registerControllers(nitroApp.router, [StreamingController], {
    controllerFactory: (Controller, { request, onCleanup }) =>
      Controller === StreamingController
        ? new StreamingController(
            needsReader(request.path) ? openChunkReader(request, onCleanup) : undefined,
          )
        : new Controller(),
    guards: [streamingGuard],
    interceptors: [streamingInterceptor],
  });
  // Opt-in request correlation (docs/archive/research/analog-request-correlation-v012.md).
  registerControllers(nitroApp.router, [CorrelatedController], {
    requestCorrelation: true,
    guards: [
      ({ request }) => {
        stage("guard", request);
        return request.url.searchParams.has("deny")
          ? { allow: false, status: 403 }
          : { allow: true };
      },
    ],
    interceptors: [
      async ({ request }, next) => {
        stage("interceptor", request);
        return next();
      },
    ],
    controllerFactory(Controller, { request, onCleanup }) {
      stage("factory", request);
      onCleanup(() => {
        stage("cleanup", request);
      });
      return new Controller();
    },
    onRequestSettled(observation) {
      recordCorrelated({ kind: "observation", observation });
    },
  });
  registerControllers(nitroApp.router, [CorrelatedLogController]);
});
