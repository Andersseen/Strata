import "@angular/platform-server/init";
import { render } from "@analogjs/router/server";
import { withStrataSsrFailureContract } from "@strata-sc/server-components/ssr";

import { App } from "./app/app";
import { config } from "./app/app.config.server";

// The SSR failure contract: a render that reports an unexpected error answers a generic HTTP 500
// (no-store) instead of HTTP 200 with an incomplete page. Its other half is in app.config.server.ts.
export default withStrataSsrFailureContract(render(App, config));
