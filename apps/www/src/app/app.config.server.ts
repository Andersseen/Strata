import { RESPONSE } from "@analogjs/router/tokens";
import { DOCUMENT, inject, mergeApplicationConfig, RESPONSE_INIT } from "@angular/core";
import type { ApplicationConfig } from "@angular/core";
import { BEFORE_APP_SERIALIZED, provideServerRendering } from "@angular/platform-server";
import { Router } from "@angular/router";
import { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";

import { appConfig } from "./app.config";
import { writeHead } from "./seo/head";

const serverConfig: ApplicationConfig = {
  // The handler half of the SSR failure contract; the render wrapper is in main.server.ts.
  providers: [
    provideServerRendering(),
    provideStrataSsrFailureHandler(RESPONSE),
    {
      // Doqs sets the status of a missing document on Angular's token, which Analog does not read.
      provide: RESPONSE_INIT,
      useFactory: (): ResponseInit => {
        const response = inject(RESPONSE, { optional: true });

        return {
          set status(status: number) {
            if (response) response.statusCode = status;
          },
        };
      },
    },
    {
      // Last, when the page and Doqs have written their own title, description and status.
      provide: BEFORE_APP_SERIALIZED,
      multi: true,
      useFactory: () => {
        const document = inject(DOCUMENT);
        const router = inject(Router);
        const response = inject(RESPONSE, { optional: true });

        return () => writeHead(document, router.url, response?.statusCode === 404);
      },
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
