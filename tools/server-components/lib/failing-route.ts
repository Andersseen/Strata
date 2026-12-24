/**
 * An overlay for a copy of `examples/full-stack-recipe`: `/boom` renders a Server Component that
 * writes unsafe headers and then throws `privateError`. The recipe itself carries no test hook.
 */
export function failingRoute(privateError: string): Readonly<Record<string, string>> {
  return {
    "src/app/products/boom.server-component.ts": `import { RESPONSE } from "@analogjs/router/tokens";
import { Component, inject } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

@ServerComponent()
@Component({ selector: "boom-details", template: "<p>never rendered</p>" })
export class BoomServerComponent {
  constructor() {
    const response = inject(RESPONSE, { optional: true });
    response?.setHeader("cache-control", "public, max-age=3600");
    response?.setHeader("set-cookie", "tenant=${privateError}");
    response?.setHeader("x-tenant", "${privateError}");
    throw new TypeError("${privateError}");
  }
}
`,
    "src/app/pages/boom.page.ts": `import { Component } from "@angular/core";

import { BoomServerComponent } from "../products/boom.server-component";

@Component({
  selector: "app-boom-page",
  imports: [BoomServerComponent],
  template: "<h1>PARTIAL_DOCUMENT_MARKER</h1><boom-details />",
})
export default class BoomPage {}
`,
  };
}
