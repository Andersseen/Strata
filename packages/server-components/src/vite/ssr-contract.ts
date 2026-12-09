import ts from "typescript";

import { stripQuery } from "./module-id.js";

/**
 * What a production SSR build can see of the opt-in SSR failure contract: which modules import its
 * entry and which of its two halves they name. It reads imports, never behaviour: an import does not
 * prove that a half runs. Whether both halves really took part in a render is checked at runtime,
 * on the request, by the halves themselves.
 */

export const SSR_CONTRACT_SPECIFIER = "@strata-sc/server-components/ssr";

const WRAPPER = "withStrataSsrFailureContract";
const PROVIDER = "provideStrataSsrFailureHandler";

/**
 * Whether a resolved import is the SSR failure contract entry: the bare specifier when the SSR
 * build keeps the package external, otherwise the entry file of an installed or linked copy.
 */
export function isSsrContractEntry(id: string): boolean {
  const file = stripQuery(id).replaceAll("\\", "/");

  return (
    file === SSR_CONTRACT_SPECIFIER ||
    /\/server-components\/dist\/fesm2022\/ssr\/index\.js$/.test(file)
  );
}

/** The halves one module names, or `undefined` when its code does not say (namespace, default, dynamic, alias). */
export interface ContractHalves {
  readonly wrapper: boolean;
  readonly provider: boolean;
}

/**
 * The halves `code` imports or re-exports by name from {@link SSR_CONTRACT_SPECIFIER}. `undefined`
 * when the code is unavailable or names the entry in a way that does not list names (a namespace
 * import, `export *`, a dynamic import, or no declaration with the bare specifier at all, as after an
 * alias): the build then makes no claim about halves.
 */
export function contractHalvesIn(code: string | null | undefined): ContractHalves | undefined {
  if (typeof code !== "string" || !code.includes(SSR_CONTRACT_SPECIFIER)) return undefined;

  const source = ts.createSourceFile("module.js", code, ts.ScriptTarget.Latest);
  const names = new Set<string>();
  let declarations = 0;

  for (const statement of source.statements) {
    const specifier =
      (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
        ? statement.moduleSpecifier.text
        : undefined;

    if (specifier !== SSR_CONTRACT_SPECIFIER) continue;
    declarations++;

    if (ts.isImportDeclaration(statement)) {
      const bindings = statement.importClause?.namedBindings;

      if (statement.importClause?.name || !bindings || !ts.isNamedImports(bindings)) {
        if (statement.importClause) return undefined;
        continue; // A side-effect import names nothing.
      }
      for (const element of bindings.elements) {
        names.add((element.propertyName ?? element.name).text);
      }
    } else if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;

      if (!clause || !ts.isNamedExports(clause)) return undefined;
      for (const element of clause.elements) {
        names.add((element.propertyName ?? element.name).text);
      }
    }
  }

  if (declarations === 0) return undefined;

  return { wrapper: names.has(WRAPPER), provider: names.has(PROVIDER) };
}

/** Says what the build saw, and no more: it read imports, not behaviour. */
export function ssrContractWarning(serverComponents: number): string {
  return (
    `[strata] This SSR build contains ${String(serverComponents)} Server Component${
      serverComponents === 1 ? "" : "s"
    } and no module in it imports "${SSR_CONTRACT_SPECIFIER}". ` +
    "That entry is the opt-in SSR failure contract: with it, a render that reports an unexpected " +
    "error answers a generic HTTP 500 instead of the host framework's own response (under Analog, " +
    "HTTP 200 with an incomplete page). This is a statement about the imports of this build. The " +
    "build does not know whether the application handles render failures another way, and an " +
    "import alone would not prove the contract is wired completely: an incomplete wiring is refused " +
    "at runtime, on the request. To opt in, wrap the server render with " +
    `${WRAPPER}() and add ${PROVIDER}() to the server ` +
    'application config. To keep the host behaviour, set ssrFailureContract: "ignore".'
  );
}

/** Exactly one half is imported by name: the build can say which one is missing. */
export function ssrContractHalfWarning(missing: "wrapper" | "provider"): string {
  const [present, absent, where] =
    missing === "wrapper"
      ? [PROVIDER, WRAPPER, "around the server render (main.server.ts under Analog)"]
      : [WRAPPER, PROVIDER, "in the server application config, with the host's response token"];

  return (
    `[strata] This SSR build imports ${present}() from "${SSR_CONTRACT_SPECIFIER}" and no module ` +
    `in it imports ${absent}(). The SSR failure contract needs both halves: with one, every server ` +
    "render is refused at runtime with a generic HTTP 500, healthy pages included. Add " +
    `${absent}() ${where}. This is read from the imports of this build: a half that is imported ` +
    "under another name, or through a namespace, is not seen here, and an import does not prove " +
    "that a half runs."
  );
}
