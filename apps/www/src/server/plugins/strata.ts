import { registerControllers } from "@strata-sc/analog";
import { defineNitroPlugin } from "nitropack/runtime";

import { PlaygroundController, PlaygroundReportsController } from "../strata/playground.controller";
import {
  playgroundFactory,
  roleGuard,
  sandboxGuard,
  traceInterceptor,
} from "../strata/playground.lifecycle";

/**
 * The endpoints behind the Controllers playground (/demos/controllers). Two registrations on the
 * router Nitro already owns: the reports controller has one more guard than the notes controller.
 */
export default defineNitroPlugin((nitroApp) => {
  const shared = { controllerFactory: playgroundFactory(), interceptors: [traceInterceptor] };

  registerControllers(nitroApp.router, [PlaygroundController], {
    ...shared,
    guards: [sandboxGuard],
  });
  registerControllers(nitroApp.router, [PlaygroundReportsController], {
    ...shared,
    guards: [sandboxGuard, roleGuard],
  });
});
