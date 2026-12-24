import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltAlert,
  VoltAlertDescription,
  VoltAlertTitle,
  VoltTable,
  VoltTableBody,
  VoltTableCell,
  VoltTableHead,
  VoltTableHeader,
  VoltTableRow,
} from "@voltui/components";

import { DemoHeadingComponent } from "../../demos/demo-heading.component";
import data from "../../demos/performance/performance-data.json";

const ARM_NAMES: Readonly<Record<string, string>> = {
  A: "Native Analog",
  B: "Controllers",
  C: "Server Components",
  D: "Controllers and Server Components",
};

const kib = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KiB`;
const ms = (value: number | null): string => (value === null ? "not measured" : `${value} ms`);

function signed(bytes: number): string {
  if (bytes === 0) return "same";

  return `${bytes > 0 ? "+" : "−"}${kib(Math.abs(bytes))}`;
}

@Component({
  selector: "strata-performance-demo-page",
  imports: [
    DemoHeadingComponent,
    VoltAlert,
    VoltAlertDescription,
    VoltAlertTitle,
    VoltTable,
    VoltTableBody,
    VoltTableCell,
    VoltTableHead,
    VoltTableHeader,
    VoltTableRow,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="performance"
      eyebrow="MEASURED COST · ONE MACHINE, ONE RUN"
      title="Measured cost"
      >The same small application built four ways: native Analog, with Strata controllers, with a
      Server Component, and with both. Each variant installs the packed candidate packages outside
      this repository, with an identical dependency tree for everything that is not
      Strata.</strata-demo-heading
    >

    <volt-alert variant="warning" class="demo-section">
      <volt-alert-title>A local benchmark, not production telemetry</volt-alert-title>
      <volt-alert-description
        >Measured on {{ generatedAt }} on {{ data.environment.machine }}, Node
        {{ data.environment.node }}, with the load generator on the same machine as the server.
        Sizes are deterministic and comparable between variants. Latencies describe this machine
        only: differences of a fraction of a millisecond are within its run-to-run noise. The Worker
        figures come from local workerd through Wrangler {{ data.environment.wrangler }}, not from
        Cloudflare's network. No production budget is derived from this
        page.</volt-alert-description
      >
    </volt-alert>

    <section class="demo-section" aria-labelledby="performance-browser-title">
      <h2 id="performance-browser-title">What the browser downloads</h2>
      <p class="demo-lede">
        JavaScript for the first paint of the product page: the entry script and everything it
        imports statically, gzip level 9. {{ data.islandCount }} interactive island per variant.
      </p>
      <div
        class="demo-table-wrap"
        tabindex="0"
        role="group"
        aria-label="Browser JavaScript by variant, scrollable"
      >
        <volt-table aria-label="Browser JavaScript by variant">
          <volt-table-header>
            <volt-table-row>
              <volt-table-head>Variant</volt-table-head>
              <volt-table-head>First paint, gzip</volt-table-head>
              <volt-table-head>Against native Analog</volt-table-head>
              <volt-table-head>All JavaScript, gzip</volt-table-head>
            </volt-table-row>
          </volt-table-header>
          <volt-table-body>
            @for (arm of arms; track arm.id) {
              <volt-table-row [attr.data-arm]="arm.id">
                <volt-table-cell>{{ arm.name }}</volt-table-cell>
                <volt-table-cell>{{ arm.initial }}</volt-table-cell>
                <volt-table-cell>{{ arm.initialDelta }}</volt-table-cell>
                <volt-table-cell>{{ arm.allJs }}</volt-table-cell>
              </volt-table-row>
            }
          </volt-table-body>
        </volt-table>
      </div>
    </section>

    <section class="demo-section" aria-labelledby="performance-server-title">
      <h2 id="performance-server-title">What the server answers with</h2>
      <p class="demo-lede">
        Median of {{ data.policy.repetitions }} repetitions of the median latency of
        {{ data.policy.requests }} sequential requests, after {{ data.policy.warmup }} warm-up
        requests. The API route returns one product; the page renders it.
      </p>
      <div
        class="demo-table-wrap"
        tabindex="0"
        role="group"
        aria-label="Server latency by variant, scrollable"
      >
        <volt-table aria-label="Server latency by variant">
          <volt-table-header>
            <volt-table-row>
              <volt-table-head>Variant</volt-table-head>
              <volt-table-head>API, Node</volt-table-head>
              <volt-table-head>Page, Node</volt-table-head>
              <volt-table-head>API, local workerd</volt-table-head>
              <volt-table-head>Page, local workerd</volt-table-head>
              <volt-table-head>Node start</volt-table-head>
            </volt-table-row>
          </volt-table-header>
          <volt-table-body>
            @for (arm of arms; track arm.id) {
              <volt-table-row [attr.data-arm]="arm.id">
                <volt-table-cell>{{ arm.name }}</volt-table-cell>
                <volt-table-cell>{{ arm.nodeApi }}</volt-table-cell>
                <volt-table-cell>{{ arm.nodeSsr }}</volt-table-cell>
                <volt-table-cell>{{ arm.workerApi }}</volt-table-cell>
                <volt-table-cell>{{ arm.workerSsr }}</volt-table-cell>
                <volt-table-cell>{{ arm.startup }}</volt-table-cell>
              </volt-table-row>
            }
          </volt-table-body>
        </volt-table>
      </div>
    </section>

    <section class="demo-section" aria-labelledby="performance-bundle-title">
      <h2 id="performance-bundle-title">What the server carries</h2>
      <div
        class="demo-table-wrap"
        tabindex="0"
        role="group"
        aria-label="Server bundle by variant, scrollable"
      >
        <volt-table aria-label="Server bundle by variant">
          <volt-table-header>
            <volt-table-row>
              <volt-table-head>Variant</volt-table-head>
              <volt-table-head>Strata packages installed</volt-table-head>
              <volt-table-head>Node server code</volt-table-head>
              <volt-table-head>Worker code, gzip</volt-table-head>
              <volt-table-head>Page document</volt-table-head>
            </volt-table-row>
          </volt-table-header>
          <volt-table-body>
            @for (arm of arms; track arm.id) {
              <volt-table-row [attr.data-arm]="arm.id">
                <volt-table-cell>{{ arm.name }}</volt-table-cell>
                <volt-table-cell>{{ arm.packages }}</volt-table-cell>
                <volt-table-cell>{{ arm.nodeServer }}</volt-table-cell>
                <volt-table-cell>{{ arm.worker }}</volt-table-cell>
                <volt-table-cell>{{ arm.document }}</volt-table-cell>
              </volt-table-row>
            }
          </volt-table-body>
        </volt-table>
      </div>
    </section>

    <section class="demo-section" aria-labelledby="performance-candidate-title">
      <h2 id="performance-candidate-title">The exact candidate</h2>
      <p class="demo-lede">
        Built from commit <code data-testid="performance-commit">{{ data.headSha }}</code>{{
          data.workingTreeClean ? "" : " with uncommitted changes"
        }}, packed and installed as tarballs. None of these three files is a published release.
      </p>
      <dl class="demo-facts">
        @for (pkg of data.packages; track pkg.name) {
          <div>
            <dt>{{ pkg.name }} {{ pkg.version }}</dt>
            <dd>sha256 {{ pkg.sha256.slice(0, 16) }}…</dd>
          </div>
        }
        @for (entry of tuple; track entry.name) {
          <div>
            <dt>{{ entry.name }}</dt>
            <dd>{{ entry.version }}</dd>
          </div>
        }
      </dl>
      <p class="demo-footnote">
        Reproduce with <code>pnpm test:full-stack-performance</code>, then
        <code>pnpm www:performance-data</code> with the report it prints. The method, its limits and
        earlier runs are in the repository under <code>docs/research</code>.
      </p>
    </section>
  </main>`,
})
export default class PerformanceDemoPage {
  protected readonly data = data;
  protected readonly generatedAt = data.generatedAt.slice(0, 10);
  protected readonly tuple = Object.entries(data.tuple).map(([name, version]) => ({
    name,
    version,
  }));
  protected readonly arms = data.arms.map((arm) => ({
    id: arm.id,
    name: ARM_NAMES[arm.id] ?? arm.label,
    initial: kib(arm.browser.initialGzip),
    initialDelta:
      arm.id === "A"
        ? "baseline"
        : signed(arm.browser.initialGzip - (data.arms[0]?.browser.initialGzip ?? 0)),
    allJs: kib(arm.browser.allJsGzip),
    nodeApi: ms(arm.node.apiP50Ms),
    nodeSsr: ms(arm.node.ssrP50Ms),
    workerApi: ms(arm.workerd.apiP50Ms),
    workerSsr: ms(arm.workerd.ssrP50Ms),
    startup: ms(arm.node.startupMs),
    packages: arm.strataPackages.length === 0 ? "none" : arm.strataPackages.join(", "),
    nodeServer: kib(arm.server.nodeBundledRaw),
    worker: kib(arm.server.workerBundledGzip),
    document: arm.node.ssrDocumentBytes === null ? "not measured" : kib(arm.node.ssrDocumentBytes),
  }));
}
