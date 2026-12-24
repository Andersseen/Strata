import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltAlert,
  VoltAlertDescription,
  VoltAlertTitle,
  VoltBadge,
  VoltCard,
  VoltCardContent,
  VoltCardDescription,
  VoltCardHeader,
  VoltCardTitle,
  VoltTable,
  VoltTableBody,
  VoltTableCell,
  VoltTableHead,
  VoltTableHeader,
  VoltTableRow,
} from "@voltui/components";

import { DemoHeadingComponent } from "../../demos/demo-heading.component";
import evidence from "../../demos/recovery/recovery-evidence.json";

const NOTES: Readonly<Record<string, string>> = {
  healthy: "The Server Component reads its repository and renders the result.",
  "expected-failure":
    "The repository is unavailable and the component is written to expect that. It renders a generic fallback, and the response says so with its status and forbids caching.",
  recovered: "Nothing was left behind by the failed request. The same route renders again.",
  "unexpected-failure":
    "Nothing in the application handles this error. Angular and Analog own the response: the status is theirs, and the failing component is simply absent. Strata does not turn this into a success of its own, and adds no detail to it.",
  "after-unexpected": "The server keeps answering. The failure belonged to one request.",
};

@Component({
  selector: "strata-recovery-demo-page",
  imports: [
    DemoHeadingComponent,
    VoltAlert,
    VoltAlertDescription,
    VoltAlertTitle,
    VoltBadge,
    VoltCard,
    VoltCardContent,
    VoltCardDescription,
    VoltCardHeader,
    VoltCardTitle,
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
      current="recovery"
      eyebrow="SSR AND RECOVERY · RECORDED RUN"
      title="SSR and recovery"
      >What a failing render looks like from outside, and what happens next. The failures on this
      page were produced in a controlled fixture, not on this site: the server that carries the
      documentation has no route that fails on request.</strata-demo-heading
    >

    <volt-alert variant="info" class="demo-section">
      <volt-alert-title>This is a recording, not a live result</volt-alert-title>
      <volt-alert-description
        >Recorded on {{ recordedAt }} from <code>{{ evidence.fixture }}</code>, on
        {{ evidence.environment.runtime }} ({{ evidence.environment.machine }}), with
        {{ evidence.environment.browser }}. The repository command
        <code>pnpm www:recovery-evidence</code> runs the scenarios again and fails if this recording
        no longer describes what they do.</volt-alert-description
      >
    </volt-alert>

    <section class="demo-section" aria-labelledby="recovery-http-title">
      <h2 id="recovery-http-title">Five requests, in order</h2>
      <ol class="recovery-steps">
        @for (step of evidence.http; track step.id; let index = $index) {
          <li [attr.data-step]="step.id">
            <volt-card>
              <volt-card-header>
                <volt-card-title
                  >{{ index + 1 }}. {{ step.title }}
                  <volt-badge
                    [variant]="
                      step.status < 300 ? 'success' : step.status < 500 ? 'warning' : 'destructive'
                    "
                    >{{ step.status }}</volt-badge
                  ></volt-card-title
                >
                <volt-card-description>{{ notes[step.id] }}</volt-card-description>
              </volt-card-header>
              <volt-card-content>
                <pre class="playground-wire"
                  >{{ step.request }}

{{ step.status }} · {{ step.contentType }} · cache-control: {{
                    step.cacheControl ?? "(not set)"
                  }} · {{ step.bodyBytes }} bytes</pre>
                <dl class="demo-facts">
                  @for (fact of factsOf(step.facts); track fact.question) {
                    <div>
                      <dt>The body {{ fact.question }}</dt>
                      <dd>{{ fact.answer ? "yes" : "no" }}</dd>
                    </div>
                  }
                </dl>
              </volt-card-content>
            </volt-card>
          </li>
        }
      </ol>
      <p class="demo-footnote" data-testid="recovery-overlap">
        {{ evidence.overlap.pairs }} failing and {{ evidence.overlap.pairs }} healthy requests were
        then sent at the same time. Failing requests answered
        {{ evidence.overlap.failureStatuses.join(", ") }}; healthy ones answered
        {{ evidence.overlap.successStatuses.join(", ") }}.
        {{
          evidence.overlap.isolated
            ? "No response carried the other's content."
            : "Responses were not isolated."
        }}
      </p>
    </section>

    <section class="demo-section" aria-labelledby="recovery-hydration-title">
      <h2 id="recovery-hydration-title">A hydration mismatch, contained</h2>
      <p class="demo-lede">
        The fixture page has three independent hosts, each with three islands.
        {{ evidence.hydration.mismatch.tamper }} Strata checks a host's boundaries before it creates
        any island in it.
      </p>
      <div
        class="demo-table-wrap"
        tabindex="0"
        role="group"
        aria-label="Hydration result per host, scrollable"
      >
        <volt-table aria-label="Hydration result per host">
          <volt-table-header>
            <volt-table-row>
              <volt-table-head>Host</volt-table-head>
              <volt-table-head>Islands in the markup</volt-table-head>
              <volt-table-head>Healthy response</volt-table-head>
              <volt-table-head>Altered response</volt-table-head>
            </volt-table-row>
          </volt-table-header>
          <volt-table-body>
            @for (row of hosts; track row.host) {
              <volt-table-row [attr.data-host]="row.host">
                <volt-table-cell>{{ row.host }}</volt-table-cell>
                <volt-table-cell>{{ row.islands }}</volt-table-cell>
                <volt-table-cell>{{ row.healthy }}</volt-table-cell>
                <volt-table-cell>{{ row.altered }}</volt-table-cell>
              </volt-table-row>
            }
          </volt-table-body>
        </volt-table>
      </div>
      <h3 class="security-output-title">What Strata's hydration observer reported</h3>
      <ul class="demo-list" data-testid="recovery-observations">
        @for (entry of observations; track $index) {
          <li>
            <code>{{ entry.outcome }}</code>: {{ entry.committedBoundaries }} of
            {{ entry.discoveredBoundaries }} boundaries committed{{
              entry.failureCategory ? ", category " + entry.failureCategory : ""
            }}
          </li>
        }
      </ul>
      <dl class="demo-facts" data-testid="recovery-bounds">
        <div>
          <dt>Document loads during the altered run</dt>
          <dd>{{ evidence.hydration.mismatch.documentLoads }}</dd>
        </div>
        <div>
          <dt>Refusals reported to Angular's ErrorHandler</dt>
          <dd>{{ evidence.hydration.mismatch.reportedBoundaryErrors }}</dd>
        </div>
        <div>
          <dt>Uncaught page errors</dt>
          <dd>{{ evidence.hydration.mismatch.pageErrors }}</dd>
        </div>
      </dl>
      <p class="demo-footnote">
        Recovery is bounded: the refused host stays as the server rendered it, without
        interactivity. Strata does not reload the page, retry, or re-render the host in the browser.
        One document load means there was no reload loop.
      </p>
    </section>

    <section class="demo-section" aria-labelledby="recovery-candidate-title">
      <h2 id="recovery-candidate-title">What was measured</h2>
      <dl class="demo-facts">
        @for (entry of candidate; track entry.name) {
          <div>
            <dt>{{ entry.name }}</dt>
            <dd>{{ entry.version }}</dd>
          </div>
        }
      </dl>
    </section>
  </main>`,
})
export default class RecoveryDemoPage {
  protected readonly evidence = evidence;
  protected readonly notes = NOTES;
  protected readonly recordedAt = evidence.recordedAt.slice(0, 10);
  protected readonly candidate = Object.entries(evidence.candidate).map(([name, version]) => ({
    name,
    version,
  }));
  protected readonly observations = evidence.hydration.mismatch.observations;
  protected readonly hosts = evidence.hydration.healthy.hosts.map((healthy) => {
    const altered = evidence.hydration.mismatch.hosts.find((host) => host.host === healthy.host);

    return {
      host: healthy.host,
      islands: healthy.islands,
      healthy: describe(healthy.interactive),
      altered: altered ? describe(altered.interactive) : "not observed",
    };
  });

  /** The JSON types every step with every question; a step answers only its own. */
  protected factsOf(facts: Readonly<Record<string, boolean | undefined>>) {
    return Object.entries(facts).flatMap(([question, answer]) =>
      answer === undefined ? [] : [{ question, answer }],
    );
  }
}

function describe(interactive: boolean): string {
  return interactive ? "hydrated: answers a click" : "inert: server markup, no interaction";
}
