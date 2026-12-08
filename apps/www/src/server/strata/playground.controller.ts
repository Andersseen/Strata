import { StrataAnalogHttpError } from "@strata-sc/analog";
import type { StrataAnalogRequest } from "@strata-sc/analog";
import { Controller, Delete, Get, Post } from "@strata-sc/core";

import { PLAYGROUND_MAX_TITLE } from "../../shared/playground.models";
import type {
  PlaygroundLifecycleResponse,
  PlaygroundNotesResponse,
  PlaygroundRestrictedResponse,
  PlaygroundStage,
} from "../../shared/playground.models";

import { isFull } from "./playground.store";
import type { Sandbox } from "./playground.store";

/**
 * A Standard Schema written by hand, so the playground adds no validation dependency. Any library
 * that implements the Standard Schema interface is used the same way.
 */
const noteInput = {
  "~standard": {
    version: 1 as const,
    vendor: "strata-www",
    validate(value: unknown) {
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return { issues: [{ message: "Expected an object." }] };
      }

      const title: unknown = (value as { title?: unknown }).title;

      if (typeof title !== "string") {
        return { issues: [{ message: "Expected a string.", path: ["title"] }] };
      }

      const trimmed = title.trim();

      if (trimmed.length === 0 || trimmed.length > PLAYGROUND_MAX_TITLE) {
        return {
          issues: [
            {
              message: `Expected 1 to ${String(PLAYGROUND_MAX_TITLE)} characters.`,
              path: ["title"],
            },
          ],
        };
      }

      return { value: { title: trimmed } };
    },
    // Type-level only: what the schema accepts and what a successful validation yields.
    types: undefined as unknown as { readonly input: unknown; readonly output: { title: string } },
  },
};

@Controller("/api/playground")
export class PlaygroundController {
  constructor(
    private readonly sandbox: Sandbox,
    private readonly trace: PlaygroundStage[],
  ) {}

  @Get("/notes")
  list(): PlaygroundNotesResponse {
    return this.answer();
  }

  /** The body is validated before the handler uses it: a bad one never reaches the sandbox. */
  @Post("/notes")
  async create(request: StrataAnalogRequest): Promise<PlaygroundNotesResponse> {
    const { title } = await request.readValidatedJson(noteInput);

    if (isFull(this.sandbox)) {
      // Only the status and the code leave the server. The message stays in server-side reporting.
      throw new StrataAnalogHttpError(
        409,
        "notes_limit_reached",
        `sandbox holds ${String(this.sandbox.notes.length)} notes`,
      );
    }
    this.sandbox.notes.push({ id: this.sandbox.nextId++, title });

    return this.answer();
  }

  @Delete("/notes")
  reset(): PlaygroundNotesResponse {
    this.sandbox.notes.length = 0;

    return this.answer();
  }

  /** The previous invocation of this sandbox, with the cleanups its own response could not show. */
  @Get("/lifecycle")
  lifecycle(): PlaygroundLifecycleResponse {
    return { previous: this.sandbox.previous };
  }

  private answer(): PlaygroundNotesResponse {
    this.trace.push("handler");

    return { notes: [...this.sandbox.notes], lifecycle: [...this.trace] };
  }
}

/** Registered with one more guard. A refused request never constructs this class. */
@Controller("/api/playground/reports")
export class PlaygroundReportsController {
  constructor(private readonly trace: PlaygroundStage[]) {}

  @Get("/summary")
  summary(): PlaygroundRestrictedResponse {
    this.trace.push("handler");

    return {
      report: "Synthetic report: both guards allowed this request.",
      lifecycle: [...this.trace],
    };
  }
}
