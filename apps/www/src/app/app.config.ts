import { provideFileRouter, withExtraRoutes } from "@analogjs/router";
import { Directionality } from "@angular/cdk/bidi";
import type { ApplicationConfig } from "@angular/core";
import { provideClientHydration } from "@angular/platform-browser";
import type { Route } from "@angular/router";
import { provideVoltTheme } from "@voltui/components";

import { doqPaths } from "../doq.paths";

import { provideBrowserHead } from "./seo/provide-head";

// The empty path consumes nothing, so Doqs's own matchers still see the full URL. Nothing imported here
// may import Doqs or Analog's content package: every other page would download them.
const docsRoute: Route = {
  path: "",
  canMatch: [(_route, segments) => `/${segments[0]?.path}` === doqPaths.basePath],
  loadChildren: () => import("./docs/docs.routes").then((module) => module.docsRoutes),
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideFileRouter(withExtraRoutes([docsRoute])),
    provideClientHydration(),
    ...(import.meta.env.SSR ? [] : [provideBrowserHead()]),
    provideVoltTheme({ dark: true }),
    // Volt's navigation primitives resolve CDK directionality during SSR. This
    // explicit factory keeps that construction inside Angular's injection context.
    { provide: Directionality, useFactory: () => new Directionality() },
  ],
};
