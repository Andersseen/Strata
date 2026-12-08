/**
 * The RC1 composition matrix as the website shows it. docs/COMPATIBILITY.md carries the same rows
 * with the test that backs each one.
 */
export type CompositionStatus = "supported" | "experimental" | "refused" | "upstream-blocked";

export interface CompositionRow {
  readonly shape: string;
  readonly status: CompositionStatus;
  readonly note: string;
}

export const COMPOSITION_MATRIX: readonly CompositionRow[] = [
  {
    shape: "Signal inputs on an island",
    status: "supported",
    note: "Plain data from the server arrives as the island's inputs.",
  },
  {
    shape: "Signal outputs handled inside an island",
    status: "supported",
    note: "An island listens to its own children. Outputs never cross to the server.",
  },
  {
    shape: "An output of an island bound in a server-owned template",
    status: "refused",
    note: "The handler would have to run on the server. Handle it inside the client component.",
  },
  {
    shape: "Sibling islands, and one island used several times",
    status: "supported",
    note: "Every boundary hydrates on its own and keeps its own state.",
  },
  {
    shape: "A boundary inside @if, @for or @switch",
    status: "supported",
    note: "Control flow runs on the server; the page contains the boundaries it produced.",
  },
  {
    shape: "Server-owned components nested to any depth",
    status: "supported",
    note: "Ordinary components rendered only by a Server Component stay on the server.",
  },
  {
    shape: "Static content projected into a server-owned component",
    status: "supported",
    note: "Ordinary Angular projection, rendered once on the server.",
  },
  {
    shape: "Static content projected into an island's unconditional slot",
    status: "experimental",
    note: "The island keeps the server's nodes in place and never updates them.",
  },
  {
    shape: "A boundary inside another boundary, directly or through a slot",
    status: "refused",
    note: "The outer island owns that markup in the browser; the inner one could never hydrate.",
  },
  {
    shape: "Content projected into an island's conditional slot",
    status: "refused",
    note: "A slot inside @if or @for of the island can drop server content. Use an unconditional slot.",
  },
  {
    shape: "Content projected into an island from an installed package",
    status: "refused",
    note: "Refused unless the package's compiled template can be read and its slots are unconditional.",
  },
  {
    shape: "An island that is an approved component of an installed package",
    status: "experimental",
    note: "Listed in clientComponents and resolved from the installed package.",
  },
  {
    shape: "Ordinary Angular hydration around a Server Component",
    status: "supported",
    note: "The rest of the page hydrates as Angular always does.",
  },
  {
    shape: "@defer inside an island's own template",
    status: "supported",
    note: "Angular schedules it. Strata does not inspect or alter it.",
  },
  {
    shape: "@defer in a server-owned template",
    status: "refused",
    note: "Its triggers run in the browser, where that template does not exist.",
  },
  {
    shape: "Incremental hydration (@defer hydrate triggers) of an island",
    status: "experimental",
    note: "Only the combinations the defer suite exercises. Not a general promise.",
  },
  {
    shape: "Event listeners, two-way bindings or host listeners in a server-owned template",
    status: "refused",
    note: "Nothing server-owned runs in the browser. Move the interaction behind a boundary.",
  },
  {
    shape: "Router navigation into a new Server Component subtree",
    status: "upstream-blocked",
    note: "Needs a server round trip Angular's router does not make. Use a document link.",
  },
  {
    shape: "Streaming server rendering",
    status: "upstream-blocked",
    note: "Angular's server render is buffered. Not planned for 1.0.",
  },
];
