import { dirname, join, resolve } from "node:path";

import ts from "typescript";

/**
 * The template of a component an installed Angular package exports, read from its partial
 * declaration (`static ɵcmp = i0.ɵɵngDeclareComponent({ …, template: "…" })`).
 *
 * The Angular Package Format publishes libraries partially compiled, and the partial declaration
 * is a stable contract between a library and the linker: it keeps the template as a string. That
 * is the only form read here. A fully compiled definition (`ɵɵdefineComponent`, a template
 * function) carries no template text, and nothing is inferred from its instructions.
 *
 * Only the package's own files are read: the entry the caller resolved, and the relative modules
 * it re-exports from. No template text ever leaves this module except to the caller's parser.
 */
export type PackageTemplate =
  | { readonly kind: "template"; readonly text: string }
  | { readonly kind: "unreadable"; readonly reason: string };

/** Reads a package file; throws when it does not exist. */
type ReadFile = (path: string) => string;

const MAX_REEXPORT_DEPTH = 8;
const PARTIAL_DECLARATION = "ɵɵngDeclareComponent";
const FULL_DEFINITION = "ɵɵdefineComponent";

export function readPackageTemplate(
  entry: string,
  exportName: string,
  readFile: ReadFile,
): PackageTemplate {
  return find(entry, exportName, readFile, 0, new Set());
}

function find(
  file: string,
  name: string,
  readFile: ReadFile,
  depth: number,
  seen: Set<string>,
): PackageTemplate {
  const key = `${file}#${name}`;

  if (depth > MAX_REEXPORT_DEPTH || seen.has(key)) {
    return { kind: "unreadable", reason: "its re-export chain is too deep to follow" };
  }
  seen.add(key);

  let text: string;

  try {
    text = readFile(file);
  } catch {
    return { kind: "unreadable", reason: "a module of the package could not be read" };
  }

  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let local = name;
  const stars: string[] = [];

  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement)) continue;

    const from =
      statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
        ? statement.moduleSpecifier.text
        : undefined;

    if (!statement.exportClause) {
      if (from?.startsWith(".")) stars.push(from);
      continue;
    }
    if (!ts.isNamedExports(statement.exportClause)) continue;

    for (const element of statement.exportClause.elements) {
      if (element.name.text !== name) continue;

      const original = (element.propertyName ?? element.name).text;

      if (from === undefined) {
        local = original;
      } else if (from.startsWith(".")) {
        return find(resolve(dirname(file), from), original, readFile, depth + 1, seen);
      } else {
        return { kind: "unreadable", reason: `it is re-exported from another package ("${from}")` };
      }
    }
  }

  const definition = componentDefinition(source, local);

  if (definition) return templateOf(definition);

  for (const from of stars) {
    const found = find(resolve(dirname(file), from), name, readFile, depth + 1, seen);

    if (found.kind === "template") return found;
  }

  return { kind: "unreadable", reason: "no Angular component definition was found for it" };
}

/** The call that initializes `ɵcmp` of class `name`: a static member, or an assignment after it. */
function componentDefinition(source: ts.SourceFile, name: string): ts.CallExpression | undefined {
  let found: ts.CallExpression | undefined;

  const visit = (node: ts.Node): void => {
    if (found) return;

    if (ts.isClassLike(node) && classNameOf(node) === name) {
      for (const member of node.members) {
        if (
          ts.isPropertyDeclaration(member) &&
          member.name.getText(source) === "ɵcmp" &&
          member.initializer &&
          ts.isCallExpression(member.initializer)
        ) {
          found = member.initializer;

          return;
        }
      }
    }

    // `Widget.ɵcmp = i0.ɵɵngDeclareComponent({ … })`, as older targets emit it.
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === "ɵcmp" &&
      ts.isIdentifier(node.left.expression) &&
      node.left.expression.text === name &&
      ts.isCallExpression(node.right)
    ) {
      found = node.right;

      return;
    }

    ts.forEachChild(node, visit);
  };

  visit(source);

  return found;
}

function classNameOf(node: ts.ClassLikeDeclaration): string | undefined {
  if (node.name) return node.name.text;

  // `let Widget = class Widget_1 { … }` and `const Widget = class { … }`.
  const parent = node.parent;

  return ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)
    ? parent.name.text
    : undefined;
}

function templateOf(call: ts.CallExpression): PackageTemplate {
  const callee = ts.isPropertyAccessExpression(call.expression)
    ? call.expression.name.text
    : ts.isIdentifier(call.expression)
      ? call.expression.text
      : "";

  if (callee === FULL_DEFINITION) {
    return {
      kind: "unreadable",
      reason: "the package ships it fully compiled, without its template text",
    };
  }

  const [metadata] = call.arguments;

  if (callee !== PARTIAL_DECLARATION || !metadata || !ts.isObjectLiteralExpression(metadata)) {
    return { kind: "unreadable", reason: "its component definition has an unknown form" };
  }

  for (const member of metadata.properties) {
    if (
      ts.isPropertyAssignment(member) &&
      (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)) &&
      member.name.text === "template"
    ) {
      const value = member.initializer;

      if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
        return { kind: "template", text: value.text };
      }

      return { kind: "unreadable", reason: "its template is not a string literal" };
    }
  }

  return { kind: "unreadable", reason: "its partial declaration has no template" };
}

/** The export conditions an Angular package's browser-and-server ESM entry is published under. */
const ENTRY_CONDITIONS = ["esm2022", "esm", "import", "module", "default"] as const;

/**
 * The ESM entry of `specifier` as installed for `importer`, found by walking `node_modules`
 * upwards and reading the package manifest. Deliberately not `require.resolve`: an Angular package
 * publishes ESM, often under `default` only, and nothing is loaded or executed here. `undefined`
 * when the package or the subpath cannot be found.
 */
export function resolvePackageEntry(
  specifier: string,
  importer: string,
  read: (path: string) => string | undefined,
): string | undefined {
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
  const subpath = specifier.length > name.length ? `.${specifier.slice(name.length)}` : ".";

  for (let dir = dirname(importer); ; dir = dirname(dir)) {
    const root = join(dir, "node_modules", name);
    const manifest = read(join(root, "package.json"));

    if (manifest !== undefined) {
      const target = entryOf(manifest, subpath);

      return target === undefined ? undefined : resolve(root, target);
    }
    if (dirname(dir) === dir) return undefined;
  }
}

function entryOf(manifest: string, subpath: string): string | undefined {
  let parsed: { exports?: unknown; module?: unknown; main?: unknown };

  try {
    parsed = JSON.parse(manifest) as typeof parsed;
  } catch {
    return undefined;
  }

  const { exports } = parsed;

  if (exports === undefined) {
    if (subpath !== ".") return undefined;

    return typeof parsed.module === "string"
      ? parsed.module
      : typeof parsed.main === "string"
        ? parsed.main
        : undefined;
  }

  const isSubpathMap =
    typeof exports === "object" &&
    exports !== null &&
    Object.keys(exports).every((key) => key.startsWith("."));
  const target = isSubpathMap
    ? (exports as Record<string, unknown>)[subpath]
    : subpath === "."
      ? exports
      : undefined;

  return conditional(target);
}

function conditional(target: unknown): string | undefined {
  if (typeof target === "string") return target;
  if (typeof target !== "object" || target === null || Array.isArray(target)) return undefined;

  for (const condition of ENTRY_CONDITIONS) {
    const found = conditional((target as Record<string, unknown>)[condition]);

    if (found !== undefined) return found;
  }

  return undefined;
}
