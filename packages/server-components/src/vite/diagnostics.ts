import { basename, relative } from "node:path";

import { stripQuery } from "./module-id.js";
import { SERVER_ONLY_SPECIFIER, reExportChain } from "./server-only.js";
import type { ServerOnlyModule } from "./server-only.js";

/**
 * Why a module may never be loaded by Vite's `client` environment:
 * automatically for a `@ServerComponent()` module, explicitly for a module
 * asserting server-only (or a barrel re-exporting one).
 */
export type BrowserForbidden =
  | { readonly kind: "server-component"; readonly file: string }
  | { readonly kind: "server-only"; readonly module: ServerOnlyModule }
  | { readonly kind: "server-only-specifier" }
  | { readonly kind: "server-only-optimized" }
  | {
      /** Reached outside `sourceDir`, typically in an installed package. */
      readonly kind: "server-only-package";
      /** The bare specifier the importer wrote; absent for a path, which may name the machine. */
      readonly entry?: string | undefined;
      /** The entry module, then each re-export, down to the module that asserts. */
      readonly chain: readonly string[];
    }
  | { readonly kind: "server-only-emitted" };

export interface BrowserGraphContext {
  readonly root: string;
  readonly serverOnly: ReadonlyMap<string, ServerOnlyModule>;
  /** Generated surrogate → the Server Component module it stands in for. */
  readonly surrogateOf: (id: string) => string | undefined;
}

/** How one module reached the next, when the bundler said; `undefined` when it did not. */
export type ImportEdge = "import" | "dynamic import" | "re-export" | "new URL()" | "require()";

export interface ChainStep {
  readonly id: string;
  /** How the previous step imports this one; absent for the first step and when unknown. */
  readonly edge?: ImportEdge | undefined;
}

/**
 * The browser graph above a refused module, as the bundler reported it: the
 * first step is where the chain starts, the last the refused module's importer.
 * A prefix of what the bundler knows, never an invention: a step the bundler
 * did not report is not here.
 */
export interface ImportChain {
  readonly steps: readonly ChainStep[];
  /**
   * - `entry`: the first step is an entry of the browser build.
   * - `root`: the bundler reported no importer of the first step and did not say
   *   it is an entry (a dev server page module, or an importer it never named).
   * - `limit`: the search stopped at its limit; the chain continues above.
   */
  readonly start: "entry" | "root" | "limit";
}

export const NO_CHAIN: ImportChain = { steps: [], start: "root" };

/** The import that crossed into server-only code, as its importer wrote it. */
export interface Boundary {
  /** The specifier as written; omitted when the bundler did not pass it. */
  readonly specifier?: string | undefined;
  readonly edge?: ImportEdge | undefined;
  /** The specifier is bare and names an app module: a Vite alias or a tsconfig `paths` entry. */
  readonly aliased?: boolean | undefined;
}

/** Maps a bundler's import kind to the edge a diagnostic names. */
export function edgeOfKind(kind: string | undefined): ImportEdge | undefined {
  switch (kind) {
    case "import-statement":
      return "import";
    case "dynamic-import":
      return "dynamic import";
    case "new-url":
      return "new URL()";
    case "require-call":
      return "require()";
    default:
      return undefined;
  }
}

const ASSERTION = `import "${SERVER_ONLY_SPECIFIER}";`;

/**
 * An app-relative path where the file is inside the app root, the path from
 * its last `node_modules/` segment for a dependency, and otherwise only the
 * file name: a diagnostic must not reveal where on the machine a file lives.
 */
export function displayPath(file: string, root: string): string {
  if (!file.startsWith("/")) return file;

  const path = relative(root, file);

  if (!path.startsWith("..")) return path;

  const marker = "/node_modules/";
  const at = file.lastIndexOf(marker);

  return at === -1 ? `<outside the app root>/${basename(file)}` : file.slice(at + 1);
}

function display(id: string, context: BrowserGraphContext): string {
  const file = stripQuery(id);
  const path = displayPath(file, context.root);
  const query = id.slice(file.length);
  const surrogate = context.surrogateOf(file);

  return `${path}${query}${
    surrogate
      ? ` (the generated browser surrogate of ${displayPath(surrogate, context.root)}, which imports its [strataClient] islands)`
      : ""
  }`;
}

function reasonOf(forbidden: BrowserForbidden, context: BrowserGraphContext): string {
  switch (forbidden.kind) {
    case "server-component":
      return "it declares a @ServerComponent() class. The browser graph may only contain its generated surrogate, and this path bypassed that replacement.";
    case "server-only-specifier":
      return `the importer asserts server-only, but the pre-scan of sourceDir did not register it (it lives outside sourceDir, for example in an installed or linked package, or the import is not the plain side-effect form \`${ASSERTION}\`). A package is not exempt from the server-only contract because it is listed in clientComponents or installed from npm.`;
    case "server-only-optimized":
      return `it declares \`${ASSERTION}\` and is part of a dependency the dev server pre-bundles for the browser (optimizeDeps). It is reached from a browser-visible import, directly, through a package re-export or through a dynamic import. Dependency pre-bundling collapses a package's internal imports, so only the importers the optimizer reports are listed and the app import that started the chain may be unavailable.`;
    case "server-only-emitted":
      return `an output file of the browser build is a copy of a module that declares \`${ASSERTION}\`. \`new URL(…, import.meta.url)\` and CSS \`url()\` copy or inline a file without loading it as a module, so the assertion cannot run; this check reads the emitted file instead.`;
    case "server-only-package": {
      const chain = forbidden.chain.map((file) => displayPath(file, context.root));

      return chain.length === 1
        ? `the module declares \`${ASSERTION}\`. An installed package is not exempt from the server-only contract.`
        : `it re-exports a server-only module: ${chain.join(" → ")}, which declares \`${ASSERTION}\`. A module that re-exports a server-only module is server-only for the browser, whichever of its exports the importer selects.`;
    }
    case "server-only": {
      const { module } = forbidden;

      if (module.reason === "server-only-assertion") {
        return `the module declares \`${ASSERTION}\`.`;
      }

      const chain = reExportChain(module, context.serverOnly).map((file) =>
        displayPath(file, context.root),
      );

      return `it re-exports a server-only module: ${chain.join(" → ")}, which declares \`${ASSERTION}\`. A module that re-exports a server-only module is server-only for the browser.`;
    }
  }
}

function adviceOf(forbidden: BrowserForbidden): string {
  switch (forbidden.kind) {
    case "server-only-package":
      return "Import the browser-safe exports from a package subpath that does not reach this module, or use the module only from a @ServerComponent() or the server-owned components it renders and pass plain data to the island through [strataClient]. Only this entry is refused, not the package.";
    case "server-only-emitted":
      return "Do not reference a server-only module from browser code by URL. Move the reference behind the Server Component boundary.";
    case "server-component":
      return "Import the Server Component only through Angular component imports, so its module resolves to the surrogate, and do not reach it through a glob import or a query.";
    case "server-only-optimized":
    case "server-only-specifier":
      return "Move the module behind the Server Component boundary, or into sourceDir so the assertion is checked at its own import site. A package that must run in the browser cannot import the server-only entry: remove that import from its browser entry points.";
    case "server-only":
      return forbidden.module.reason === "server-only-assertion"
        ? "Move the dependency behind the Server Component boundary (use it only from a @ServerComponent() or the server-owned components it renders, and pass plain data to the island through [strataClient]), or remove the browser import."
        : "Import the browser-safe exports from a module that does not re-export server-only code, or move the dependency behind the Server Component boundary.";
  }
}

function noImporter(forbidden: BrowserForbidden): string {
  switch (forbidden.kind) {
    case "server-only-optimized":
      return "none known (it is an entry the dependency optimizer pre-bundles: a browser-visible import resolved to it directly)";
    case "server-only-emitted":
      return "not applicable (an emitted file has no importer; search the browser sources for the `new URL` or `url()` reference)";
    case "server-only-package":
      return "unavailable (another plugin resolved this module before the Strata plugin)";
    default:
      return "unavailable (the bundler did not report an importer for this module, e.g. it was reached through a glob import)";
  }
}

/** The refused module, then what it re-exports down to the module that declares server-only. */
function refusedTail(
  forbidden: BrowserForbidden,
  id: string,
  context: BrowserGraphContext,
): { readonly steps: readonly ChainStep[]; readonly declares: string } {
  switch (forbidden.kind) {
    case "server-component":
      return { steps: [{ id }], declares: "declares a @ServerComponent() class" };
    case "server-only":
      return {
        steps: reExportChain(forbidden.module, context.serverOnly).map((file, index) =>
          index === 0 ? { id } : { id: file, edge: "re-export" },
        ),
        declares: "declares server-only",
      };
    case "server-only-package":
      return {
        steps: forbidden.chain.map((file, index) =>
          index === 0 ? { id } : { id: file, edge: "re-export" },
        ),
        declares: "declares server-only",
      };
    default:
      return { steps: [{ id }], declares: "declares server-only" };
  }
}

const CHAIN_HEADING: Record<ImportChain["start"], string> = {
  entry:
    "Import chain, from an entry of the browser build (the shortest the bundler reported; ties broken by module id):",
  root: "Import chain, from the outermost importer the bundler reported (the chain may begin higher):",
  limit: "Import chain, from where the search stopped at its limit (the chain begins higher):",
};

function edgeLabel(edge: ImportEdge | undefined, boundary?: Boundary): string {
  if (boundary?.specifier !== undefined) {
    const kind = boundary.edge ?? "import";
    const how = boundary.aliased ? ", through a Vite alias or tsconfig paths" : "";

    return ` (${kind} "${boundary.specifier}"${how})`;
  }

  return edge ? ` (${edge})` : "";
}

/**
 * The chain as numbered lines: the browser-legal steps, the refused module,
 * and what it re-exports down to the module that declares server-only. The
 * refused module is marked, because its import is the one to change.
 */
function chainLines(
  forbidden: BrowserForbidden,
  id: string,
  above: ImportChain,
  boundary: Boundary | undefined,
  context: BrowserGraphContext,
): string[] {
  const tail = refusedTail(forbidden, id, context);
  const lines = [CHAIN_HEADING[above.start]];
  let n = 0;

  for (const step of above.steps) {
    lines.push(`  ${String(++n)}. ${display(step.id, context)}${edgeLabel(step.edge)}`);
  }

  tail.steps.forEach((step, index) => {
    const first = index === 0;
    const last = index === tail.steps.length - 1;
    const marks = [...(first ? ["refused here"] : []), ...(last ? [tail.declares] : [])].join(", ");

    lines.push(
      `  ${String(++n)}. ${display(step.id, context)}${
        first ? edgeLabel(boundary?.edge, boundary) : edgeLabel(step.edge)
      }${marks ? `  <- ${marks}` : ""}`,
    );
  });

  return lines;
}

/**
 * The build error for a forbidden module reaching the client environment:
 * which module, who imported it (when known), why, what to do, and the chain
 * from the browser build down to the module that declares server-only.
 */
export function browserGraphError(
  forbidden: BrowserForbidden,
  id: string,
  importer: string | undefined,
  context: BrowserGraphContext,
  above: ImportChain = NO_CHAIN,
  boundary?: Boundary,
): string {
  const title =
    forbidden.kind === "server-component"
      ? "Server Component module entered the browser graph"
      : "Server-only module entered the browser graph";
  const showChain = forbidden.kind !== "server-only-emitted";

  return [
    `[strata] ${title}: ${display(id, context)}`,
    ...(forbidden.kind === "server-only-package" && forbidden.entry !== undefined
      ? [`Package entry: ${forbidden.entry}`]
      : []),
    `Imported from: ${importer ? display(importer, context) : noImporter(forbidden)}`,
    `Reason: ${reasonOf(forbidden, context)}`,
    adviceOf(forbidden),
    ...(showChain ? chainLines(forbidden, id, above, boundary, context) : []),
    // Under the optimizer the edge is inside a package, which the application cannot change.
    ...(showChain && importer && forbidden.kind !== "server-only-optimized"
      ? [
          `Boundary to correct: the import of ${display(stripQuery(id), context)} in ${display(importer, context)}${
            above.steps.length > 0
              ? ` (step ${String(above.steps.length)} to ${String(above.steps.length + 1)})`
              : ""
          }.`,
        ]
      : []),
  ].join("\n");
}

/** The dev server cannot run `@ServerComponent()` as this tsconfig compiles it. */
export function missingDecoratorsMessage(tsconfig: string): string {
  return (
    `[strata] ${tsconfig} compiles decorators to syntax Node cannot run, so every page with a ` +
    "Server Component will answer 500 (SyntaxError: Invalid or unexpected token). Add this line to " +
    `"compilerOptions" in ${tsconfig}:\n\n    "experimentalDecorators": true,\n`
  );
}
