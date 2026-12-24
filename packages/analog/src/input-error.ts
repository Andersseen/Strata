import type { StrataAnalogRequest } from "./types.js";

/** One problem a schema reported. The rejected value is not part of it. */
export interface StrataAnalogInputIssue {
  /** Where the problem is, from the root of the validated input; empty for the input as a whole. */
  readonly path: readonly (string | number)[];
  /** The validator's own text. Some validators quote the rejected value in it. */
  readonly message: string;
}

/** Input Strata refused before, or instead of, handing it to a controller. */
export interface StrataAnalogInputRejection {
  readonly source: "params" | "query" | "headers" | "body";
  readonly status: 400 | 413 | 415;
  /** What the schema reported. Empty when no schema ran (malformed body, 413, 415). */
  readonly issues: readonly StrataAnalogInputIssue[];
}

/**
 * Receives each rejected input. Returning a plain object makes it the JSON body of the response;
 * returning nothing keeps Strata's generic one. The status cannot be changed.
 */
export type StrataAnalogInputRejectionHandler = (
  rejection: StrataAnalogInputRejection,
  request: StrataAnalogRequest,
) => Readonly<Record<string, unknown>> | void | Promise<Readonly<Record<string, unknown>> | void>;

const NO_ISSUES: readonly StrataAnalogInputIssue[] = Object.freeze([]);

/** Internal marker used only to translate expected invalid client input. */
export class StrataAnalogInputError extends Error {
  /** Private, so that logging the error cannot print what the client sent. */
  readonly #issues: readonly StrataAnalogInputIssue[];

  constructor(
    readonly source: StrataAnalogInputRejection["source"],
    readonly status: StrataAnalogInputRejection["status"],
    issues: readonly StrataAnalogInputIssue[] = NO_ISSUES,
  ) {
    super("Invalid request input.");
    this.#issues = issues;
  }

  rejection(): StrataAnalogInputRejection {
    return Object.freeze({ source: this.source, status: this.status, issues: this.#issues });
  }
}
