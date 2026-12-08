import { isPlatformBrowser } from "@angular/common";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  PLATFORM_ID,
  signal,
} from "@angular/core";
import {
  VoltBadge,
  VoltButton,
  VoltCard,
  VoltCardContent,
  VoltCardDescription,
  VoltCardHeader,
  VoltCardTitle,
  VoltFormField,
  VoltHint,
  VoltInput,
  VoltLabel,
  VoltSwitch,
  VoltTable,
  VoltTableBody,
  VoltTableCell,
  VoltTableHead,
  VoltTableHeader,
  VoltTableRow,
  VoltTabs,
  VoltTabsContent,
  VoltTabsList,
  VoltTabsTrigger,
} from "@voltui/components";
import { LmnArrowPathIcon } from "lumen-icons/arrow-path";
import { LmnPlusIcon } from "lumen-icons/plus";
import { LmnTrashIcon } from "lumen-icons/trash";

// The files this page talks to, shown as they are: the text below is the source the server runs.
import pluginSource from "../../../server/plugins/strata.ts?raw";
import controllerSource from "../../../server/strata/playground.controller.ts?raw";
import lifecycleSource from "../../../server/strata/playground.lifecycle.ts?raw";
import {
  PLAYGROUND_DEMO_ROLE,
  PLAYGROUND_MAX_NOTES,
  PLAYGROUND_MAX_TITLE,
  PLAYGROUND_ROLE_HEADER,
  PLAYGROUND_SANDBOX_HEADER,
} from "../../../shared/playground.models";
import type { PlaygroundNote, PlaygroundStage } from "../../../shared/playground.models";
import { CodePanelComponent } from "../../components/code-panel.component";

const SANDBOX_KEY = "strata.playground.sandbox";

interface Call {
  readonly label: string;
  readonly method: "GET" | "POST" | "DELETE";
  readonly path: string;
  /** Sent as JSON when present. */
  readonly body?: unknown;
  /** Leaves the sandbox header out, to show the first guard refusing. */
  readonly withoutSandbox?: boolean;
}

/** One HTTP exchange exactly as it happened: nothing here is prepared in advance. */
interface Exchange {
  readonly label: string;
  readonly request: string;
  readonly status: number | null;
  readonly statusText: string;
  readonly contentType: string | null;
  readonly body: string;
  readonly milliseconds: number;
  readonly stages: readonly PlaygroundStage[];
  readonly stagesFrom: "response" | "previous" | null;
}

const STAGE_LABELS: Record<PlaygroundStage, string> = {
  "guard:sandbox": "Guard: sandbox",
  "guard:role": "Guard: role",
  "interceptor:enter": "Interceptor enters",
  factory: "Factory builds the controller",
  handler: "Handler",
  "interceptor:leave": "Interceptor leaves",
  "cleanup:factory": "Cleanup: factory",
  "cleanup:guard": "Cleanup: guard",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStages = (value: unknown): value is PlaygroundStage[] =>
  Array.isArray(value) &&
  value.every((stage) => typeof stage === "string" && stage in STAGE_LABELS);

const isNotes = (value: unknown): value is PlaygroundNote[] =>
  Array.isArray(value) &&
  value.every(
    (note) => isRecord(note) && typeof note["id"] === "number" && typeof note["title"] === "string",
  );

/**
 * The Controllers playground. Every button sends one request to the Strata controllers this site
 * registers under /api/playground and shows what came back. State lives on the server, in a
 * sandbox named by a random identifier this tab generates; it holds a few synthetic notes.
 */
@Component({
  selector: "strata-controllers-playground",
  imports: [
    CodePanelComponent,
    LmnArrowPathIcon,
    LmnPlusIcon,
    LmnTrashIcon,
    VoltBadge,
    VoltButton,
    VoltCard,
    VoltCardContent,
    VoltCardDescription,
    VoltCardHeader,
    VoltCardTitle,
    VoltFormField,
    VoltHint,
    VoltInput,
    VoltLabel,
    VoltSwitch,
    VoltTable,
    VoltTableBody,
    VoltTableCell,
    VoltTableHead,
    VoltTableHeader,
    VoltTableRow,
    VoltTabs,
    VoltTabsContent,
    VoltTabsList,
    VoltTabsTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
      class="playground"
      [attr.data-ready]="ready() ? 'true' : 'false'"
      [attr.data-busy]="busy() ? 'true' : 'false'"
    >
      <volt-card class="playground-controls">
        <volt-card-header>
          <volt-card-title>Send a request</volt-card-title>
          <volt-card-description
            >Each control below performs one <code>fetch</code> against this
            server.</volt-card-description
          >
        </volt-card-header>
        <volt-card-content>
          <form class="playground-form" (submit)="create($event)">
            <volt-form-field>
              <volt-label htmlFor="playground-title">Note title</volt-label>
              <volt-input
                id="playground-title"
                name="title"
                autocomplete="off"
                placeholder="Ship the release candidate"
                [(value)]="title"
              />
              <volt-hint
                >1 to {{ maxTitle }} characters. Send it empty to see the validation
                refusal.</volt-hint
              >
            </volt-form-field>
            <volt-button type="submit" [disabled]="!idle()"
              ><lmn-plus [size]="16" />Create note</volt-button
            >
          </form>

          <div class="playground-actions" role="group" aria-label="Notes requests">
            <volt-button variant="outline" type="button" [disabled]="!idle()" (click)="list()"
              ><lmn-arrow-path [size]="16" />List notes</volt-button
            >
            <volt-button variant="outline" type="button" [disabled]="!idle()" (click)="wrongType()"
              >Send a number as the title</volt-button
            >
            <volt-button variant="outline" type="button" [disabled]="!idle()" (click)="reset()"
              ><lmn-trash [size]="16" />Clear notes</volt-button
            >
          </div>

          <div class="playground-actions" role="group" aria-label="Guard requests">
            <label class="playground-switch" for="playground-role">
              <volt-switch id="playground-role" [(checked)]="withRole" />
              <span
                >Send <code>{{ roleHeader }}: {{ demoRole }}</code></span
              >
            </label>
            <volt-button variant="outline" type="button" [disabled]="!idle()" (click)="report()"
              >Request the guarded report</volt-button
            >
            <volt-button
              variant="outline"
              type="button"
              [disabled]="!idle()"
              (click)="withoutSandbox()"
              >Request without a sandbox</volt-button
            >
          </div>

          <div class="playground-actions" role="group" aria-label="Lifecycle requests">
            <volt-button variant="outline" type="button" [disabled]="!idle()" (click)="previous()"
              >Show the previous request's full lifecycle</volt-button
            >
          </div>

          <p class="playground-note">
            The role is a label that selects a branch of the demonstration, not a credential. The
            sandbox is a random identifier kept in this tab's session storage. It is not an account,
            and the server keeps at most {{ maxNotes }} synthetic notes for it in memory.
          </p>
        </volt-card-content>
      </volt-card>

      <div class="playground-result" aria-live="polite">
        <volt-card class="playground-exchange">
          <volt-card-header>
            <volt-card-title>Exchange</volt-card-title>
            <volt-card-description>{{
              exchange()?.label ?? "No request sent yet."
            }}</volt-card-description>
          </volt-card-header>
          <volt-card-content>
            @if (exchange(); as last) {
              <h3 class="playground-label">Request</h3>
              <pre class="playground-wire" data-testid="playground-request">{{ last.request }}</pre>
              <h3 class="playground-label">
                Response
                <volt-badge
                  data-testid="playground-status"
                  [variant]="
                    last.status === null
                      ? 'destructive'
                      : last.status < 300
                        ? 'success'
                        : last.status < 500
                          ? 'warning'
                          : 'destructive'
                  "
                  >{{ last.status ?? "no response" }} {{ last.statusText }}</volt-badge
                >
                <span class="playground-meta"
                  >{{ last.contentType ?? "no content type" }} · {{ last.milliseconds }} ms</span
                >
              </h3>
              <pre class="playground-wire" data-testid="playground-response">{{ last.body }}</pre>
              @if (last.stages.length > 0) {
                <h3 class="playground-label">
                  {{
                    last.stagesFrom === "previous"
                      ? "Lifecycle of the previous request, cleanups included"
                      : "Lifecycle up to the response body"
                  }}
                </h3>
                <ol class="playground-stages" data-testid="playground-stages">
                  @for (stage of last.stages; track $index) {
                    <li [attr.data-stage]="stage">{{ stageLabels[stage] }}</li>
                  }
                </ol>
              } @else if (last.status !== null && last.status >= 400) {
                <p class="playground-note">
                  A refused request carries no lifecycle in its body: the server answers with a
                  status and a code only. Ask for the previous request's lifecycle to see how far it
                  got.
                </p>
              }
            } @else {
              <p class="playground-note">
                Send a request to see its method, path, headers and body next to the server's
                answer.
              </p>
            }
          </volt-card-content>
        </volt-card>

        <volt-card class="playground-state">
          <volt-card-header>
            <volt-card-title>Sandbox state on the server</volt-card-title>
            <volt-card-description
              >From the most recent successful notes response.</volt-card-description
            >
          </volt-card-header>
          <volt-card-content>
            @if (notes().length > 0) {
              <volt-table aria-label="Notes in this sandbox">
                <volt-table-header>
                  <volt-table-row>
                    <volt-table-head>Id</volt-table-head>
                    <volt-table-head>Title</volt-table-head>
                  </volt-table-row>
                </volt-table-header>
                <volt-table-body>
                  @for (note of notes(); track note.id) {
                    <volt-table-row>
                      <volt-table-cell>{{ note.id }}</volt-table-cell>
                      <volt-table-cell>{{ note.title }}</volt-table-cell>
                    </volt-table-row>
                  }
                </volt-table-body>
              </volt-table>
            } @else {
              <p class="playground-note" data-testid="playground-empty">
                The sandbox holds no notes.
              </p>
            }
            <p class="playground-meta" data-testid="playground-count">
              {{ notes().length }} of {{ maxNotes }} notes
            </p>
          </volt-card-content>
        </volt-card>
      </div>
    </div>

    <section class="playground-code" aria-labelledby="playground-code-title">
      <h2 id="playground-code-title">The code behind these endpoints</h2>
      <p class="demo-lede">
        These are the files this server runs, included in the page as text at build time.
      </p>
      <volt-tabs class="integration-tabs" value="controller">
        <volt-tabs-list>
          <volt-tabs-trigger value="controller">Controllers</volt-tabs-trigger>
          <volt-tabs-trigger value="lifecycle">Guards, interceptor, factory</volt-tabs-trigger>
          <volt-tabs-trigger value="plugin">Registration</volt-tabs-trigger>
        </volt-tabs-list>
        <volt-tabs-content value="controller"
          ><strata-code-panel
            filename="src/server/strata/playground.controller.ts"
            [code]="controllerSource"
        /></volt-tabs-content>
        <volt-tabs-content value="lifecycle"
          ><strata-code-panel
            filename="src/server/strata/playground.lifecycle.ts"
            [code]="lifecycleSource"
        /></volt-tabs-content>
        <volt-tabs-content value="plugin"
          ><strata-code-panel filename="src/server/plugins/strata.ts" [code]="pluginSource"
        /></volt-tabs-content>
      </volt-tabs>
    </section>`,
})
export class ControllersPlaygroundComponent {
  protected readonly maxNotes = PLAYGROUND_MAX_NOTES;
  protected readonly maxTitle = PLAYGROUND_MAX_TITLE;
  protected readonly roleHeader = PLAYGROUND_ROLE_HEADER;
  protected readonly demoRole = PLAYGROUND_DEMO_ROLE;
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly controllerSource = controllerSource;
  protected readonly lifecycleSource = lifecycleSource;
  protected readonly pluginSource = pluginSource;

  protected readonly title = signal("");
  protected readonly withRole = signal(false);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly idle = computed(() => this.ready() && !this.busy());
  protected readonly exchange = signal<Exchange | null>(null);
  protected readonly notes = signal<readonly PlaygroundNote[]>([]);

  private sandbox = "";

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    afterNextRender(() => {
      this.sandbox = this.openSandbox();
      this.ready.set(true);
    });
  }

  protected create(event: Event): void {
    event.preventDefault();
    void this.send({
      label: "Create a note",
      method: "POST",
      path: "/api/playground/notes",
      body: { title: this.title() },
    });
  }

  protected list(): void {
    void this.send({ label: "List the notes", method: "GET", path: "/api/playground/notes" });
  }

  protected wrongType(): void {
    void this.send({
      label: "Create a note with a title of the wrong type",
      method: "POST",
      path: "/api/playground/notes",
      body: { title: 7 },
    });
  }

  protected reset(): void {
    void this.send({ label: "Clear the notes", method: "DELETE", path: "/api/playground/notes" });
  }

  protected report(): void {
    void this.send({
      label: this.withRole()
        ? "Request the guarded report with the demonstration role"
        : "Request the guarded report without the role",
      method: "GET",
      path: "/api/playground/reports/summary",
    });
  }

  protected withoutSandbox(): void {
    void this.send({
      label: "List the notes without naming a sandbox",
      method: "GET",
      path: "/api/playground/notes",
      withoutSandbox: true,
    });
  }

  protected previous(): void {
    void this.send({
      label: "Read the previous request's lifecycle",
      method: "GET",
      path: "/api/playground/lifecycle",
    });
  }

  private async send(call: Call): Promise<void> {
    if (!this.idle()) return;

    const headers: Record<string, string> = {};

    if (!call.withoutSandbox) headers[PLAYGROUND_SANDBOX_HEADER] = this.sandbox;
    if (this.withRole()) headers[PLAYGROUND_ROLE_HEADER] = PLAYGROUND_DEMO_ROLE;

    const body = call.body === undefined ? undefined : JSON.stringify(call.body);

    if (body !== undefined) headers["content-type"] = "application/json";

    const request = [
      `${call.method} ${call.path}`,
      ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
      ...(body === undefined ? [] : ["", body]),
    ].join("\n");
    const started = performance.now();

    this.busy.set(true);
    try {
      const response = await fetch(call.path, { method: call.method, headers, body });
      const text = await response.text();
      const parsed = parseJson(text);
      const stages = stagesOf(parsed);

      if (response.ok && isRecord(parsed) && isNotes(parsed["notes"])) {
        this.notes.set(parsed["notes"]);
        if (call.method === "POST") this.title.set("");
      }
      this.exchange.set({
        label: call.label,
        request,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type"),
        body: parsed === undefined ? text || "(empty body)" : JSON.stringify(parsed, null, 2),
        milliseconds: Math.round(performance.now() - started),
        ...stages,
      });
    } catch {
      this.exchange.set({
        label: call.label,
        request,
        status: null,
        statusText: "",
        contentType: null,
        body: "The request did not reach the server.",
        milliseconds: Math.round(performance.now() - started),
        stages: [],
        stagesFrom: null,
      });
    } finally {
      this.busy.set(false);
    }
  }

  /** A random identifier per tab. If session storage is unavailable, per page load. */
  private openSandbox(): string {
    try {
      const stored = sessionStorage.getItem(SANDBOX_KEY);

      if (stored !== null && /^[a-z0-9-]{16,64}$/.test(stored)) return stored;

      const created = crypto.randomUUID();

      sessionStorage.setItem(SANDBOX_KEY, created);

      return created;
    } catch {
      return crypto.randomUUID();
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function stagesOf(parsed: unknown): Pick<Exchange, "stages" | "stagesFrom"> {
  if (!isRecord(parsed)) return { stages: [], stagesFrom: null };
  if (isStages(parsed["lifecycle"])) return { stages: parsed["lifecycle"], stagesFrom: "response" };

  const previous = parsed["previous"];

  return isRecord(previous) && isStages(previous["stages"])
    ? { stages: previous["stages"], stagesFrom: "previous" }
    : { stages: [], stagesFrom: null };
}
