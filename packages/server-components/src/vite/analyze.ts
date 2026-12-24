import { dirname, resolve } from "node:path";

import type {
  ParseSourceSpan,
  TmplAstBoundEvent,
  TmplAstContent,
  TmplAstDeferredBlock,
  TmplAstElement,
  TmplAstForLoopBlock,
  TmplAstIfBlock,
  TmplAstSwitchBlock,
  TmplAstTemplate,
} from "@angular/compiler";
import {
  CssSelector,
  ParsedEventType,
  TmplAstRecursiveVisitor,
  parseTemplate,
  tmplAstVisitAll,
} from "@angular/compiler";
import ts from "typescript";

import { readPackageTemplate } from "./package-template.js";

/** The package whose imports are server-component runtime, never client references. */
export const RUNTIME_PACKAGE = "@strata-sc/server-components";

/** The client boundary input (`StrataClientBoundary`) that marks an interactive child. */
const BOUNDARY_INPUT = "strataClient";

const DECORATOR = "ServerComponent";
const SOURCE_EXTENSION = ".ts";
const ELEMENT_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;

export interface ClientReference {
  readonly kind: "local";
  readonly name: string;
  /** Absolute path of the app module declaring the component, without extension. */
  readonly module: string;
  /** The element selector the server-owned template marked, validated at build time. */
  readonly selector: string;
}

export interface PackageClientReference {
  readonly kind: "package";
  readonly name: string;
  /** Bare package specifier, preserved for Vite and Angular AOT resolution. */
  readonly module: string;
  /** The element selector the server-owned template marked, validated at build time. */
  readonly selector: string;
}

export type ResolvedClientReference = ClientReference | PackageClientReference;

/** An opt-in package component that may be used as an explicit client boundary. */
export interface ExternalClientComponent {
  readonly selector: string;
  readonly module: string;
  readonly exportName: string;
}

const PACKAGE_SPECIFIER =
  /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:\/[A-Za-z0-9._~-]+)*$/;
const EXPORTED_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Validate the explicit package registry before any generated graph is committed. */
export function validateExternalClientComponents(
  value: unknown,
): readonly ExternalClientComponent[] {
  if (value === undefined) return [];
  if (!Array.isArray(value))
    throw new Error(
      "[strata] clientComponents must be an array of static component registrations.",
    );

  const selectors = new Map<string, ExternalClientComponent>();
  for (const [index, candidate] of value.entries()) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new Error(
        `[strata] clientComponents[${index}] must be an object with selector, module and exportName strings.`,
      );
    }
    const entry = candidate as Record<string, unknown>;
    const descriptors = Object.getOwnPropertyDescriptors(entry);
    if (
      (Object.getPrototypeOf(entry) !== Object.prototype &&
        Object.getPrototypeOf(entry) !== null) ||
      Reflect.ownKeys(entry).some(
        (key) => typeof key !== "string" || !["selector", "module", "exportName"].includes(key),
      ) ||
      Object.values(descriptors).some((descriptor) => !("value" in descriptor))
    ) {
      throw new Error(`[strata] clientComponents[${index}] contains an unsupported property.`);
    }
    const { selector, module, exportName } = entry;
    if (typeof selector !== "string" || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(selector)) {
      throw new Error(
        `[strata] clientComponents[${index}] has invalid custom-element selector ${JSON.stringify(selector)}.`,
      );
    }
    if (typeof module !== "string" || !PACKAGE_SPECIFIER.test(module)) {
      throw new Error(
        `[strata] clientComponents[${index}] has invalid bare package specifier ${JSON.stringify(module)}.`,
      );
    }
    if (typeof exportName !== "string" || !EXPORTED_IDENTIFIER.test(exportName)) {
      throw new Error(
        `[strata] clientComponents[${index}] has invalid named export ${JSON.stringify(exportName)}.`,
      );
    }
    const registration = { selector, module, exportName };
    const previous = selectors.get(selector);
    if (previous) {
      throw new Error(
        `[strata] duplicate client component selector "${selector}" in registry (${previous.module}#${previous.exportName} and ${module}#${exportName}).`,
      );
    }
    selectors.set(selector, registration);
  }
  return [...selectors.values()];
}

export interface ServerComponentDeclaration {
  readonly className: string;
  readonly selector: string;
  readonly clientReferences: readonly ResolvedClientReference[];
  /**
   * Absolute paths of every file whose content this Server Component's
   * server render depends on and the browser graph never contains: its own
   * module, the modules of the unmarked local components, directives and pipes
   * it renders (at any depth, nested Server Components included) and their
   * `templateUrl` files. A client boundary's files are not among them.
   */
  readonly serverOwnedFiles: readonly string[];
}

/** Reads a source or template file; throws if it does not exist. */
export type ReadFile = (path: string) => string;

/**
 * The file a bare package specifier resolves to for the module that imports it, or `undefined`
 * when it cannot be resolved. Used only to read the template of a registered package island that
 * receives projected content.
 */
export type ResolvePackageEntry = (specifier: string, importer: string) => string | undefined;

/**
 * Per-generation memo of parsed app modules and analyzed component subtrees.
 * Create one per build (or per surrogate generation) and drop it afterwards:
 * it never outlives the files it read.
 */
export interface AnalysisCache {
  readonly modules: Map<string, ParsedModule>;
  readonly subtrees: Map<string, readonly FoundReference[]>;
  /** Component key → the server-owned files of its subtree, itself included. */
  readonly owned: Map<string, ReadonlySet<string>>;
  /**
   * Component key → the client boundary its own `<ng-content>` ends up inside, for the server-owned
   * components that forward what they are given into a boundary. Absent for every other component.
   */
  readonly forwarding: Map<string, string>;
}

export function createAnalysisCache(): AnalysisCache {
  return { modules: new Map(), subtrees: new Map(), owned: new Map(), forwarding: new Map() };
}

// ---------------------------------------------------------------------------
// Internal representation. None of this is exported from the package.

interface ImportBinding {
  readonly specifier: string;
  /** The name the module exports (differs from the local name for `{ A as B }`). */
  readonly exported: string;
  readonly typeOnly: boolean;
}

interface ParsedModule {
  readonly file: string;
  readonly source: ts.SourceFile;
  /** Local name → where it is imported from. */
  readonly imports: ReadonlyMap<string, ImportBinding>;
}

interface TemplateSource {
  /** The file the template text lives in: the component module or its templateUrl. */
  readonly file: string;
  readonly text: string;
  /** For an inline template: its module and the offset of its first character. */
  readonly inline?: { readonly source: ts.SourceFile; readonly start: number };
}

interface AngularComponentDeclaration {
  /** `file#ClassName`: the identity cycle detection and memoization use. */
  readonly key: string;
  readonly file: string;
  readonly className: string;
  /** The single element name this component matches. */
  readonly selector: string;
  readonly serverComponent: boolean;
  readonly declaration: ts.ClassDeclaration;
  readonly metadata: ts.ObjectLiteralExpression;
  readonly module: ParsedModule;
}

/** A client reference with the selector it hydrates, while the graph is walked. */
interface FoundReference extends Omit<ClientReference, "kind"> {
  readonly kind: "local" | "package";
  readonly selector: string;
  /** The component whose template marked it, for diagnostics. */
  readonly markedIn: string;
}

interface AnalysisContext {
  readonly readFile: ReadFile;
  readonly cache: AnalysisCache;
  readonly externalComponents: readonly ExternalClientComponent[];
  readonly resolvePackageEntry: ResolvePackageEntry | undefined;
}

function fail(location: string, message: string): never {
  throw new Error(`${location}: ${message}`);
}

function trailOf(path: readonly AngularComponentDeclaration[]): string {
  return path.map((component) => component.className).join(" → ");
}

// ---------------------------------------------------------------------------
// TypeScript metadata

function decoratorCall(decorator: ts.Decorator, name: string): ts.CallExpression | undefined {
  const expression = decorator.expression;

  return ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === name
    ? expression
    : undefined;
}

/** Whether any decorator anywhere in `node` calls `name`, at any depth. */
function hasDecoratorCall(node: ts.Node, name: string): boolean {
  if (ts.isDecorator(node) && decoratorCall(node, name)) return true;

  return ts.forEachChild(node, (child) => hasDecoratorCall(child, name) || undefined) ?? false;
}

function hasDecorator(node: ts.HasDecorators, name: string): boolean {
  return (ts.getDecorators(node) ?? []).some((d) => decoratorCall(d, name));
}

function property(literal: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
  for (const element of literal.properties) {
    if (
      ts.isPropertyAssignment(element) &&
      ts.isIdentifier(element.name) &&
      element.name.text === name
    ) {
      return element.initializer;
    }
  }

  return undefined;
}

/** The object literal passed to a class's `@<name>(...)`, if it has one. */
function decoratorMetadata(
  declaration: ts.ClassDeclaration,
  name: string,
): ts.ObjectLiteralExpression | undefined {
  const metadata = (ts.getDecorators(declaration) ?? [])
    .map((d) => decoratorCall(d, name))
    .find((call) => call !== undefined)?.arguments[0];

  return metadata && ts.isObjectLiteralExpression(metadata) ? metadata : undefined;
}

function stringLiteral(
  literal: ts.ObjectLiteralExpression,
  name: string,
): ts.StringLiteralLike | undefined {
  const value = property(literal, name);

  return value && ts.isStringLiteralLike(value) ? value : undefined;
}

function parseModule(file: string, text: string): ParsedModule {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports = new Map<string, ImportBinding>();

  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }

    const bindings = statement.importClause?.namedBindings;

    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        imports.set(element.name.text, {
          specifier: statement.moduleSpecifier.text,
          exported: (element.propertyName ?? element.name).text,
          typeOnly: (statement.importClause?.isTypeOnly ?? false) || element.isTypeOnly,
        });
      }
    }
  }

  return { file, source, imports };
}

function loadModule(module: string, context: AnalysisContext): ParsedModule {
  const file = module.endsWith(SOURCE_EXTENSION) ? module : `${module}${SOURCE_EXTENSION}`;
  const cached = context.cache.modules.get(file);

  if (cached) return cached;

  const parsed = parseModule(file, context.readFile(file));

  context.cache.modules.set(file, parsed);

  return parsed;
}

function classNamed(module: ParsedModule, name: string): ts.ClassDeclaration | undefined {
  return module.source.statements.find(
    (statement): statement is ts.ClassDeclaration =>
      ts.isClassDeclaration(statement) && statement.name?.text === name,
  );
}

function location(source: ts.SourceFile, node: ts.Node): string {
  const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));

  return `${source.fileName}:${line + 1}:${character + 1}`;
}

/** Reads a component class into the analyzer's representation, enforcing the restrictions. */
function componentDeclaration(
  module: ParsedModule,
  declaration: ts.ClassDeclaration,
  metadata: ts.ObjectLiteralExpression,
): AngularComponentDeclaration {
  const className = declaration.name?.text ?? "";
  const serverComponent = hasDecorator(declaration, DECORATOR);
  const literal = stringLiteral(metadata, "selector");

  if (literal === undefined) {
    fail(
      module.file,
      serverComponent
        ? "a server component needs a string literal selector."
        : `${className} needs a string literal selector to be composed under a server component.`,
    );
  }

  return {
    key: `${module.file}#${className}`,
    file: module.file,
    className,
    selector: literal.text,
    serverComponent,
    declaration,
    metadata,
    module,
  };
}

/** The single element name `component` matches, or a build failure. */
function elementName(component: AngularComponentDeclaration): string {
  const selectors = CssSelector.parse(component.selector);
  const only = selectors[0];

  if (
    selectors.length !== 1 ||
    !only?.element ||
    only.attrs.length > 0 ||
    only.classNames.length > 0 ||
    only.notSelectors.length > 0 ||
    !ELEMENT_NAME.test(only.element)
  ) {
    fail(
      component.file,
      `${component.className} has selector "${component.selector}". Components composed under a server component need a single custom element selector (e.g. "order-details").`,
    );
  }

  return only.element;
}

function templateOf(
  component: AngularComponentDeclaration,
  context: AnalysisContext,
): TemplateSource {
  const inline = stringLiteral(component.metadata, "template");

  if (inline) {
    return {
      file: component.file,
      text: inline.text,
      inline: {
        source: component.module.source,
        start: inline.getStart(component.module.source) + 1,
      },
    };
  }

  const templateUrl = stringLiteral(component.metadata, "templateUrl");

  if (templateUrl === undefined) {
    fail(
      component.file,
      component.serverComponent
        ? "a server component needs a string literal template or templateUrl."
        : `${component.className} needs a string literal template or a relative templateUrl to be composed under a server component.`,
    );
  }

  const file = resolve(dirname(component.file), templateUrl.text);

  try {
    return { file, text: context.readFile(file) };
  } catch {
    return fail(
      component.file,
      `${component.className} has templateUrl "${templateUrl.text}", but ${file} cannot be read. Create the file or fix the templateUrl.`,
    );
  }
}

/**
 * Event listeners on the component host (`host: { "(click)": ... }` or
 * `@HostListener`): interaction the server-owned class would never run.
 */
function checkHostListeners(
  declaration: ts.ClassDeclaration,
  metadata: ts.ObjectLiteralExpression,
  source: ts.SourceFile,
  owner: string,
): void {
  const host = property(metadata, "host");

  if (host && ts.isObjectLiteralExpression(host)) {
    for (const entry of host.properties) {
      const name = entry.name && (ts.isStringLiteralLike(entry.name) ? entry.name.text : undefined);

      if (name?.startsWith("(")) {
        fail(
          location(source, entry),
          `host listener "${name}" on ${owner}, which is server-owned and never runs in the browser. Move this interaction into an Angular component marked with [${BOUNDARY_INPUT}].`,
        );
      }
    }
  }

  for (const member of declaration.members) {
    if (ts.canHaveDecorators(member) && hasDecorator(member, "HostListener")) {
      fail(
        location(source, member),
        `@HostListener on ${owner}, which is server-owned and never runs in the browser. Move this interaction into an Angular component marked with [${BOUNDARY_INPUT}].`,
      );
    }
  }
}

/**
 * The local components a server-owned component can render, by element name,
 * resolved only through its own `imports: [...]`. Package imports (and the
 * runtime) stay opaque: they are never crawled.
 */
function componentScope(
  component: AngularComponentDeclaration,
  context: AnalysisContext,
  owned: Set<string>,
): {
  local: Map<string, AngularComponentDeclaration>;
  external: Map<string, ExternalClientComponent>;
} {
  const scope = new Map<string, AngularComponentDeclaration>();
  const external = new Map<string, ExternalClientComponent>();
  const imports = property(component.metadata, "imports");
  const owner = component.serverComponent ? "server component" : component.className;

  if (imports && !ts.isArrayLiteralExpression(imports)) {
    fail(component.file, `${owner} imports must be an array literal.`);
  }

  for (const element of imports?.elements ?? []) {
    if (!ts.isIdentifier(element)) {
      fail(component.file, `${owner} imports must be plain identifiers.`);
    }

    const binding = component.module.imports.get(element.text);

    if (!binding) fail(component.file, `cannot find the import of ${element.text}.`);
    if (binding.typeOnly) {
      fail(
        component.file,
        `${element.text} is a type-only import and cannot be listed as an Angular component in ${component.className}.`,
      );
    }

    // Package modules remain opaque except for an exact explicit registration
    // whose exported symbol is imported by this component.
    if (!binding.specifier.startsWith(".")) {
      const registered = context.externalComponents.find(
        (candidate) =>
          candidate.module === binding.specifier && candidate.exportName === binding.exported,
      );
      if (registered) {
        if (scope.has(registered.selector)) {
          fail(
            component.file,
            `<${registered.selector}> is ambiguous: a local component and a registered package component claim the same selector.`,
          );
        }
        if (external.has(registered.selector)) {
          fail(
            component.file,
            `two registered package imports declare selector "${registered.selector}" in ${component.className}.`,
          );
        }
        external.set(registered.selector, registered);
      }
      continue;
    }

    const module = loadModule(resolve(dirname(component.file), binding.specifier), context);
    const declaration = classNamed(module, binding.exported);

    if (!declaration) {
      fail(
        component.file,
        `${element.text} is imported from "${binding.specifier}", which does not declare class ${binding.exported}. Re-exports and barrels are not supported under a server component.`,
      );
    }

    if (hasDecorator(declaration, "NgModule")) {
      fail(
        component.file,
        `${element.text} is an NgModule. Import standalone components directly under a server component.`,
      );
    }

    const directive = decoratorMetadata(declaration, "Directive");

    if (directive) {
      checkHostListeners(declaration, directive, module.source, `directive ${binding.exported}`);
      owned.add(module.file);
      continue;
    }

    const metadata = decoratorMetadata(declaration, "Component");

    if (!metadata) {
      // A pipe, or not an Angular class: nothing to render, but the server
      // render executes it, so editing it needs a new server render.
      owned.add(module.file);
      continue;
    }

    const child = componentDeclaration(module, declaration, metadata);
    const name = elementName(child);
    const existing = scope.get(name);

    if (existing && existing.key !== child.key) {
      fail(
        component.file,
        `<${name}> is ambiguous in ${component.className}: both ${existing.className} (${existing.file}) and ${child.className} (${child.file}) declare selector "${name}".`,
      );
    }

    if (external.has(name)) {
      fail(
        component.file,
        `<${name}> is ambiguous: a local component and a registered package component claim the same selector.`,
      );
    }
    scope.set(name, child);
  }

  return { local: scope, external };
}

/** `(click)`, `[(ngModel)]`, `(@fade.done)`: the binding as the author wrote it. */
function bindingText(event: TmplAstBoundEvent): string {
  return event.sourceSpan.toString().replace(/\s*=[\s\S]*$/, "");
}

function templateLocation(
  template: TemplateSource,
  node: { readonly sourceSpan: ParseSourceSpan },
): string {
  const start = node.sourceSpan.start;

  if (template.inline) {
    const { line, character } = template.inline.source.getLineAndCharacterOfPosition(
      template.inline.start + start.offset,
    );

    return `${template.file}:${line + 1}:${character + 1}`;
  }

  return `${template.file}:${start.line + 1}:${start.col + 1}`;
}

function isBoundary(element: TmplAstElement): boolean {
  return [...element.inputs, ...element.attributes].some(
    (attribute) => attribute.name === BOUNDARY_INPUT,
  );
}

/** The first `[strataClient]` element anywhere in a defer block, its sub-blocks included. */
function firstBoundaryIn(deferred: TmplAstDeferredBlock): TmplAstElement | undefined {
  let found: TmplAstElement | undefined;

  class BoundaryFinder extends TmplAstRecursiveVisitor {
    override visitElement(element: TmplAstElement): void {
      if (!found && isBoundary(element)) found = element;
      super.visitElement(element);
    }
  }

  deferred.visitAll(new BoundaryFinder());

  return found;
}

/** `@defer (hydrate on interaction; hydrate never)` → `hydrate on interaction, hydrate never`. */
function hydrateTriggerText(deferred: TmplAstDeferredBlock): string {
  return Object.keys(deferred.hydrateTriggers)
    .map((kind) =>
      kind === "never" ? "hydrate never" : kind === "when" ? "hydrate when" : `hydrate on ${kind}`,
    )
    .join(", ");
}

/**
 * Why a `@defer` block cannot work in a server-owned template. The owner is
 * absent from the browser graph (its surrogate template is empty), so
 * Angular has no client-side defer block to schedule, load or hydrate.
 * Measured in docs/archive/research/server-component-defer-poc.md.
 */
function deferProblem(deferred: TmplAstDeferredBlock): string {
  const boundary = firstBoundaryIn(deferred);
  const hydrate = hydrateTriggerText(deferred);

  if (boundary) {
    return deferred.hydrateTriggers.never
      ? `It contains the client boundary <${boundary.name}>. Under "hydrate never" Angular writes no hydration annotation for it, yet Strata would still hydrate it when the page loads, rendering it a second time.`
      : `It contains the client boundary <${boundary.name}>. Strata hydrates every client boundary under a Server Component when the page loads, so this block's triggers${hydrate ? ` (${hydrate})` : ""} would not be honoured.`;
  }

  if (deferred.hydrateTriggers.never) {
    return `Whether the server renders its main content or its @placeholder under "hydrate never" depends on the application's hydration configuration, which the build cannot verify; a placeholder could never be replaced.`;
  }

  if (hydrate) {
    return `The server renders its main content, but no browser code owns the block, so its hydrate triggers (${hydrate}) can never complete.`;
  }

  return "The server renders its @placeholder (if any), and no browser code can ever load the main content.";
}

/**
 * Whether a client component can remove a slot it projects into: `<ng-content>`
 * below a control-flow block or an `<ng-template>`. A template the analyzer
 * cannot read is not judged.
 */
function hasConditionalSlot(
  component: AngularComponentDeclaration,
  context: AnalysisContext,
): boolean {
  const inline = stringLiteral(component.metadata, "template");
  const url = stringLiteral(component.metadata, "templateUrl");

  if (!inline && !url) return false;

  const template = templateOf(component, context);

  return templateHasConditionalSlot(template.text, template.file);
}

/** Whether `<ng-content>` appears below a control-flow block or an `<ng-template>` in `text`. */
function templateHasConditionalSlot(text: string, file: string): boolean {
  let depth = 0;
  let conditional = false;

  class SlotFinder extends TmplAstRecursiveVisitor {
    override visitContent(content: TmplAstContent): void {
      conditional ||= depth > 0;
      super.visitContent(content);
    }
    override visitTemplate(node: TmplAstTemplate): void {
      depth++;
      super.visitTemplate(node);
      depth--;
    }
    override visitDeferredBlock(block: TmplAstDeferredBlock): void {
      depth++;
      super.visitDeferredBlock(block);
      depth--;
    }
    override visitSwitchBlock(block: TmplAstSwitchBlock): void {
      depth++;
      super.visitSwitchBlock(block);
      depth--;
    }
    override visitForLoopBlock(block: TmplAstForLoopBlock): void {
      depth++;
      super.visitForLoopBlock(block);
      depth--;
    }
    override visitIfBlock(block: TmplAstIfBlock): void {
      depth++;
      super.visitIfBlock(block);
      depth--;
    }
  }

  tmplAstVisitAll(new SlotFinder(), parseTemplate(text, file, {}).nodes);

  return conditional;
}

/**
 * Refuses content projected into a registered package island unless the package's own template
 * shows that every slot is unconditional. The template is read from the partial declaration the
 * package publishes; when it cannot be read, nothing is assumed about its slots.
 */
function checkPackageSlots(
  where: string,
  element: TmplAstElement,
  external: ExternalClientComponent,
  owner: string,
  importer: string,
  context: AnalysisContext,
): void {
  if (!context.resolvePackageEntry) return;

  const advice =
    "Pass the data as strataClient props, or render the content from the component's own template.";
  const entry = context.resolvePackageEntry(external.module, importer);
  const template = entry
    ? readPackageTemplate(entry, external.exportName, context.readFile)
    : ({ kind: "unreadable", reason: "the package could not be resolved" } as const);

  if (template.kind === "unreadable") {
    fail(
      where,
      `<${element.name}> receives content from ${owner}, but Strata cannot read the template of ${external.exportName} from package "${external.module}": ${template.reason}. ` +
        "Projection into a package island is supported only when its slots can be verified from the package's Angular partial declaration. " +
        advice,
    );
  }

  if (templateHasConditionalSlot(template.text, `${external.module}#${external.exportName}`)) {
    fail(
      where,
      `<${element.name}> receives content from ${owner}, but ${external.exportName} from package "${external.module}" declares <ng-content> inside a control-flow block or <ng-template>. ` +
        "The browser has only the server-rendered nodes, so content removed from that slot cannot come back. " +
        advice,
    );
  }
}

/**
 * The client references a server-owned component's subtree hydrates, in
 * first-encounter (template document) order. Walks the template; at an
 * element marked `[strataClient]` it records the component and stops; at an
 * unmarked local component (ordinary or `@ServerComponent`) it recurses,
 * because that component is server-owned too.
 */
function walk(
  component: AngularComponentDeclaration,
  path: readonly AngularComponentDeclaration[],
  context: AnalysisContext,
): readonly FoundReference[] {
  const memo = context.cache.subtrees.get(component.key);

  if (memo) return memo;

  const owned = new Set<string>([component.file]);

  const trail = [...path, component];
  const owner = `server-only component ${component.className}${
    trail.length > 1 ? ` (rendered by ${trailOf(trail)})` : ""
  }`;

  checkHostListeners(component.declaration, component.metadata, component.module.source, owner);

  const scope = componentScope(component, context, owned);
  const template = templateOf(component, context);

  owned.add(template.file);
  const parsed = parseTemplate(template.text, template.file, {});

  if (parsed.errors?.length) {
    fail(template.file, `cannot parse the template: ${parsed.errors[0]?.msg ?? "unknown"}`);
  }

  const found: FoundReference[] = [];
  const add = (reference: FoundReference): void => {
    const clash = found.find((other) => other.selector === reference.selector);

    if (!clash) {
      found.push(reference);
    } else if (clash.module !== reference.module || clash.name !== reference.name) {
      fail(
        component.file,
        `two client components hydrate as <${reference.selector}> under ${component.className}: ${clash.name} (${clash.module}, marked in ${clash.markedIn}) and ${reference.name} (${reference.module}, marked in ${reference.markedIn}).`,
      );
    }
  };

  /**
   * The client boundaries whose content the visitor is inside, outermost first. `via` names the
   * server-owned component that forwards its content into the boundary, when the boundary is not
   * in this template.
   */
  const enclosing: { readonly boundary: string; readonly via?: string }[] = [];
  /** The boundary this component's own `<ng-content>` is rendered inside, if any. */
  let forwardsInto: string | undefined;
  const refuseNested = (element: TmplAstElement, what: string): never => {
    const { boundary, via } = enclosing[0]!;
    const where = via
      ? `is inside <${via}>, which projects its content into the client boundary <${boundary}>,`
      : `is inside the content of the client boundary <${boundary}>`;

    return fail(
      templateLocation(template, element),
      `${what} ${where} in ${owner}. ` +
        `Strata hydrates <${boundary}> as one root and never the boundaries projected into it, so it would stay inert. ` +
        `Render it beside <${via ?? boundary}>, or from <${boundary}>'s own template.`,
    );
  };

  const checkOutputs = (tag: string, outputs: readonly TmplAstBoundEvent[], marked: boolean) => {
    const event = outputs[0];

    if (!event) return;

    const binding = bindingText(event);
    const kind = event.type === ParsedEventType.TwoWay ? "Two-way binding" : "Interactive binding";
    const advice = marked
      ? `<${tag}> is a client boundary, but its outputs would be handled by the server-owned template. Handle the interaction inside the client component.`
      : "Server-owned templates never run in the browser. Move this interaction into an Angular component marked with [strataClient].";

    fail(
      templateLocation(template, event),
      `${kind} "${binding}" on <${tag}> appears in ${owner}. ${advice}`,
    );
  };

  class CompositionVisitor extends TmplAstRecursiveVisitor {
    override visitElement(element: TmplAstElement): void {
      const marked = isBoundary(element);

      checkOutputs(element.name, element.outputs, marked);

      const local = scope.local.get(element.name);
      const external = scope.external.get(element.name);

      if (marked && enclosing.length > 0) {
        refuseNested(element, `The client boundary <${element.name}>`);
      }

      if (marked) {
        if (!local && !external) {
          const registration = context.externalComponents.find(
            (candidate) => candidate.selector === element.name,
          );
          const registeredPackage = registration
            ? ` The registry requests export ${registration.exportName} from package "${registration.module}" for <${element.name}>.`
            : ` No package registration exists for <${element.name}>.`;
          fail(
            component.file,
            `<${element.name}> is marked [${BOUNDARY_INPUT}] in ${component.className}, but no imported local component or registered package export matches it.${registeredPackage} Register the exact module and export, import that named component in ${component.className}, and ensure its Angular selector is "${element.name}".`,
          );
        }

        if (local?.serverComponent) {
          fail(
            component.file,
            `<${element.name}> is marked [${BOUNDARY_INPUT}], but ${local.className} is a @${DECORATOR}(). A server component cannot be a client boundary.`,
          );
        }

        if (local && element.children.length > 0 && hasConditionalSlot(local, context)) {
          fail(
            templateLocation(template, element),
            `<${element.name}> receives content from ${owner}, but ${local.className} declares <ng-content> inside a control-flow block or <ng-template>. ` +
              "The browser has only the server-rendered nodes, so content removed from that slot cannot come back. " +
              "Make the <ng-content> unconditional (hide it with CSS or [hidden]), or pass the data as strataClient props.",
          );
        }

        if (external && element.children.length > 0) {
          checkPackageSlots(
            templateLocation(template, element),
            element,
            external,
            owner,
            component.file,
            context,
          );
        }

        // The boundary: its own template belongs to the browser graph. Stop.
        if (local) {
          add({
            kind: "local",
            name: local.className,
            module: local.file.slice(0, -SOURCE_EXTENSION.length),
            selector: element.name,
            markedIn: component.className,
          });
        } else if (external) {
          add({
            kind: "package",
            name: external.exportName,
            module: external.module,
            selector: element.name,
            markedIn: component.className,
          });
        }
      } else if (local) {
        if (trail.some((ancestor) => ancestor.key === local.key)) {
          fail(
            component.file,
            `Server Component composition cycle: ${trailOf([...trail, local])}. Recursive server-owned composition is not supported.`,
          );
        }

        const nested = walk(local, trail, context);

        if (enclosing.length > 0 && nested.length > 0) {
          refuseNested(
            element,
            `<${element.name}>, which renders the client boundary <${nested[0]?.selector}>,`,
          );
        }
        for (const reference of nested) add(reference);
        for (const file of context.cache.owned.get(local.key) ?? []) owned.add(file);
      }

      // Projected content is still this template's: keep checking it. A server-owned component
      // that forwards its content into a boundary encloses its children exactly as the boundary
      // itself would.
      const forwarded = !marked && local ? context.cache.forwarding.get(local.key) : undefined;
      const entered = marked
        ? { boundary: element.name }
        : forwarded
          ? { boundary: forwarded, via: element.name }
          : undefined;

      if (entered) enclosing.push(entered);
      super.visitElement(element);
      if (entered) enclosing.pop();
    }

    override visitContent(content: TmplAstContent): void {
      forwardsInto ??= enclosing[0]?.boundary;
      super.visitContent(content);
    }

    override visitTemplate(node: TmplAstTemplate): void {
      if (node.tagName === "ng-template") checkOutputs("ng-template", node.outputs, false);
      super.visitTemplate(node);
    }

    override visitDeferredBlock(deferred: TmplAstDeferredBlock): void {
      fail(
        templateLocation(template, deferred),
        `@defer block in ${owner}. The owning component is absent from the browser graph, so Angular cannot run this defer block client-side. ${deferProblem(deferred)} Move the deferred behaviour inside a component marked [${BOUNDARY_INPUT}] (its own template may use @defer and hydrate triggers, which Angular owns), or render the server content directly.`,
      );
    }
  }

  tmplAstVisitAll(new CompositionVisitor(), parsed.nodes);
  if (forwardsInto) context.cache.forwarding.set(component.key, forwardsInto);
  context.cache.subtrees.set(component.key, found);
  context.cache.owned.set(component.key, owned);

  return found;
}

/**
 * Reads what the surrogate needs from a module declaring a `@ServerComponent()`
 * class, or `undefined` if it declares none.
 *
 * Client references are explicit and transitive. The server component's
 * template is walked, and so is the template of every unmarked local
 * component it renders (ordinary components and nested server components
 * alike, at any depth): they are server-owned. An element marked
 * `[strataClient]` is a client reference, and the walk does not enter it.
 * Components are resolved only through the owning component's own `imports`;
 * there is no global registry.
 *
 * Server-owned templates must not be interactive: an event or two-way
 * binding, a host listener, or a `@HostListener` anywhere in them fails the
 * build, as do composition cycles and ambiguous selectors. So does any
 * `@defer` block in them, whatever its triggers: no browser code owns it.
 * A `@defer` inside a `[strataClient]` component's own template is
 * Angular's, and never inspected.
 *
 * Experimental restrictions, enforced with an error rather than guessed around:
 * exactly one named `@ServerComponent()` class per module; string literal
 * selectors (a single custom element name for composed components); an
 * inline string-literal `template` or a relative `templateUrl`; `imports`
 * listing plain identifiers bound by named imports; local components declared
 * in app modules imported by a relative specifier (`./x` resolving to
 * `./x.ts`), not re-exported. Package components are opaque: never crawled,
 * and never client references.
 */
export function analyzeServerComponent(
  file: string,
  text: string,
  readFile: ReadFile,
  cache: AnalysisCache = createAnalysisCache(),
  externalComponents: readonly ExternalClientComponent[] = [],
  resolvePackageEntry?: ResolvePackageEntry,
): ServerComponentDeclaration | undefined {
  if (!text.includes(`@${DECORATOR}(`)) return undefined;

  const module = parseModule(file, text);

  // The text check above is only a prefilter: a module that merely mentions
  // the decorator (a string, a template literal, a comment) declares none.
  // Any real decorator call, however nested, still goes through the checks.
  if (!hasDecoratorCall(module.source, DECORATOR)) return undefined;

  cache.modules.set(file, module);

  const classes = module.source.statements.filter(
    (statement): statement is ts.ClassDeclaration =>
      ts.isClassDeclaration(statement) && hasDecorator(statement, DECORATOR),
  );

  const declaration = classes[0];

  if (classes.length !== 1 || !declaration?.name) {
    fail(file, `expected exactly one named @${DECORATOR}() class.`);
  }

  const metadata = decoratorMetadata(declaration, "Component");

  if (!metadata) fail(file, `@${DECORATOR}() must decorate an @Component({...}) class.`);

  const root = componentDeclaration(module, declaration, metadata);
  const found = walk(root, [], { readFile, cache, externalComponents, resolvePackageEntry });

  return {
    className: root.className,
    selector: root.selector,
    clientReferences: found.map(({ kind, name, module: path, selector }) => ({
      kind,
      name,
      module: path,
      selector,
    })),
    serverOwnedFiles: [...(cache.owned.get(root.key) ?? [])].sort(),
  };
}
