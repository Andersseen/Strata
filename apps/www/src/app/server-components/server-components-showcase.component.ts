import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";

import { PageCostRepository } from "../demos/article/page-cost.repository";

import { ServerComponentDemoComponent } from "./server-component-demo.component";
import { ServerComponentFactsRepository } from "./server-component-facts.repository";

// Qualification evidence (`pnpm test:www:server-components`); never rendered as text.
const SERVER_COMPONENT_MARKER = "STRATA_WWW_SERVER_COMPONENT_MARKER";

/**
 * The landing's Server Component section, rendered by the experimental
 * @strata-sc/server-components package. In the browser graph the Vite plugin
 * replaces this module with a generated surrogate, so neither this class nor
 * the repositories it injects (nor what they import) ships. Only
 * ServerComponentDemoComponent, marked `[strataClient]`, hydrates.
 *
 * The template is plain HTML on purpose, and Volt UI and Lumen Icons live in
 * the client island: package components are opaque to the Server Component
 * analysis, which only walks local application components.
 */
@ServerComponent()
@Component({
  selector: "strata-server-components-showcase",
  imports: [ServerComponentDemoComponent, StrataClientBoundary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section
    id="server-components"
    class="sc-section section-wrap"
    aria-labelledby="server-components-title"
    [attr.data-server-evidence]="evidence"
  >
    <div class="sc-heading">
      <h2 id="server-components-title">Angular components that stay on the server.</h2>
      @if (costs; as costs) {
        <p class="sc-saving">
          <b>{{ costs.strata.own }} KiB instead of {{ costs.analog.own }} KiB.</b> The JavaScript of
          one Markdown article, <a href="/demos/markdown">with Strata</a> and
          <a href="/demos/markdown-without-strata">with Analog alone</a>, measured when this site
          was built.
        </p>
      }
    </div>

    <div class="sc-grid">
      <figure class="sc-graph" aria-labelledby="sc-graph-caption">
        <figcaption id="sc-graph-caption">This section’s module graph</figcaption>
        <div class="sc-tree" role="list">
          @for (module of facts.graph; track module.name; let first = $first) {
            <div
              class="sc-node"
              role="listitem"
              [class.sc-node-root]="first"
              [class.sc-node-client]="module.runtime === 'browser'"
            >
              <code>{{ module.name }}</code>
              <small>{{ module.role }}</small>
              <span class="sc-runtime" [class.sc-runtime-browser]="module.runtime === 'browser'">
                {{ module.runtime === "browser" ? "→ browser" : "server" }}
              </span>
            </div>
          }
        </div>
      </figure>

      <div class="sc-proof" aria-labelledby="sc-proof-title">
        <p class="sc-proof-kicker">Live · rendered on the server</p>
        <h3 id="sc-proof-title">This panel is the proof.</h3>
        <dl class="sc-facts">
          <div>
            <dt>Server Component</dt>
            <dd>{{ componentId }}</dd>
          </div>
          <div>
            <dt>Implementation</dt>
            <dd class="sc-yes">server only <span aria-hidden="true">✓</span></dd>
          </div>
          <div>
            <dt>Data dependency</dt>
            <dd class="sc-yes">server only <span aria-hidden="true">✓</span></dd>
          </div>
          <div>
            <dt>Rendered by</dt>
            <dd>{{ facts.runtime }}</dd>
          </div>
        </dl>
        <strata-server-demo
          [label]="facts.islandLabel"
          [componentId]="componentId"
          [serverOnlyModules]="facts.serverOnlyModules"
          [strataClient]="{
            label: facts.islandLabel,
            componentId: componentId,
            serverOnlyModules: facts.serverOnlyModules,
          }"
        />
      </div>
    </div>
  </section>`,
})
export class ServerComponentsShowcaseComponent {
  /** `undefined` in development, where there is no build to measure. */
  protected readonly costs = inject(PageCostRepository).costs;
  private readonly repository = inject(ServerComponentFactsRepository);

  protected readonly facts = this.repository.getFacts();
  protected readonly componentId =
    this.facts.graph.find((module) => module.role === "Server Component")?.name ?? "unknown";
  protected readonly evidence = `${this.repository.evidenceFor(SERVER_COMPONENT_MARKER)}.${this.facts.provenance}`;
}
