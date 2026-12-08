/** What the Controllers playground exchanges with its Strata endpoints. Synthetic data only. */

export interface PlaygroundNote {
  readonly id: number;
  readonly title: string;
}

/** One step of a controller invocation, in the order the server ran it. */
export type PlaygroundStage =
  | "guard:sandbox"
  | "guard:role"
  | "interceptor:enter"
  | "factory"
  | "handler"
  | "interceptor:leave"
  | "cleanup:factory"
  | "cleanup:guard";

export interface PlaygroundNotesResponse {
  readonly notes: readonly PlaygroundNote[];
  /** The stages that had run when the handler produced this body. */
  readonly lifecycle: readonly PlaygroundStage[];
}

export interface PlaygroundLifecycleResponse {
  /** The complete previous invocation of this sandbox, cleanups included. */
  readonly previous: { readonly route: string; readonly stages: readonly PlaygroundStage[] } | null;
}

export interface PlaygroundRestrictedResponse {
  readonly report: string;
  readonly lifecycle: readonly PlaygroundStage[];
}

export const PLAYGROUND_SANDBOX_HEADER = "x-playground-sandbox";
export const PLAYGROUND_ROLE_HEADER = "x-playground-role";
/** A label, not a credential: the role guard only shows where a refusal happens. */
export const PLAYGROUND_DEMO_ROLE = "demo-maintainer";
export const PLAYGROUND_MAX_NOTES = 5;
export const PLAYGROUND_MAX_TITLE = 60;
