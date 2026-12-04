// src/main.server.ts
import "@angular/platform-server/init";
import { render } from "@analogjs/router/server";
import { withStrataSsrFailureContract } from "@strata-sc/server-components/ssr";

import { App } from "./app/app";
import { config } from "./app/app.config.server";

// Half 2 of the SSR failure contract. Half 1 is the provider in app.config.server.ts.
export default withStrataSsrFailureContract(render(App, config), {
  // `errorNames` is safe to log. `errors` is private and is deliberately not read here.
  report: ({ phase, errorNames }) => {
    console.error(`[ssr] render failed (${phase}): ${errorNames.join(", ")}`);
  },
});
