import { RESPONSE } from "@analogjs/router/tokens";
import type { ApplicationConfig } from "@angular/core";
import { mergeApplicationConfig } from "@angular/core";
import { provideServerRendering } from "@angular/platform-server";
import { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";

import { appConfig } from "./app.config";

const serverConfig: ApplicationConfig = {
  // The handler half of the SSR failure contract; the render wrapper is in main.server.ts.
  providers: [provideServerRendering(), provideStrataSsrFailureHandler(RESPONSE)],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
