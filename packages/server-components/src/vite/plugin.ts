import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";

import { createIdResolver } from "vite";
import type {
  Connect,
  DevEnvironment,
  EnvironmentModuleNode,
  Plugin,
  Rollup,
  ViteDevServer,
} from "vite";

type PluginContext = Rollup.PluginContext;

import { BUILD_ID_DEFINE, isValidBuildId } from "../runtime/build-identity.js";

import { RUNTIME_PACKAGE, validateExternalClientComponents } from "./analyze.js";
import type { ExternalClientComponent } from "./analyze.js";
import { aotIntegrityMessage, inspectCompiledModule } from "./aot-integrity.js";
import {
  NO_CHAIN,
  browserGraphError,
  displayPath,
  edgeOfKind,
  missingDecoratorsMessage,
} from "./diagnostics.js";
import type {
  BrowserForbidden,
  BrowserGraphContext,
  ChainStep,
  ImportChain,
  ImportEdge,
} from "./diagnostics.js";
import {
  EMPTY_GRAPH,
  buildServerComponentGraph,
  decideReload,
  diffGraphs,
  syncGeneratedFiles,
} from "./graph.js";
import type {
  GeneratedFiles,
  GeneratedSync,
  GraphDiff,
  ReloadDecision,
  ServerComponentGraph,
} from "./graph.js";
import { stripQuery } from "./module-id.js";
import { serverOnlyOptimizerPlugin } from "./optimizer.js";
import { resolvePackageEntry } from "./package-template.js";
import { createModuleResolver, findTsconfig, tsconfigMissingDecorators } from "./resolve.js";
import type { ViteAlias } from "./resolve.js";
import {
  SERVER_ONLY_SPECIFIER,
  createInstalledFacts,
  emittedServerOnly,
  findServerOnlyChain,
} from "./server-only.js";
import {
  contractHalvesIn,
  isSsrContractEntry,
  ssrContractHalfWarning,
  ssrContractWarning,
} from "./ssr-contract.js";

/**
 * Experimental build transform of the server-component graph
 * (docs/archive/research/server-component-graph-poc.md). Not public API.
 *
 * A module declaring a `@ServerComponent()` class is replaced, in Vite's
 * `client` environment only, by a generated surrogate: an ordinary Angular
 * component with the same selector, an empty template, and as client
 * references every `[strataClient]` component found by walking the server
 * component's template and, recursively, the templates of the unmarked local
 * components it renders (all server-owned). Every other
 * environment (`ssr`, and therefore Nitro) keeps the real module. The
 * surrogate is written into the consuming app so its Angular compiler
 * AOT-compiles it like any other source file.
 *
 * It is also the browser-graph firewall. A `@ServerComponent()` module is
 * forbidden in the `client` environment automatically; any other app module
 * opts in with `import "@strata-sc/server-components/server-only";`, and so
 * does, implicitly, every module that re-exports one (`export … from`).
 * Resolving or loading a forbidden module in the `client` environment, under
 * any query (`?raw`, `?url`, …), statically or through `import()`, fails the
 * build, and the same holds for an installed package entry that asserts or
 * re-exports the assertion, and for the worker bundles the client environment
 * spawns. Server environments are never restricted.
 *
 * Under `vite` (dev) the graph is derived again after every source edit that
 * can change it (docs/archive/research/server-component-dev-hmr.md), as one
 * transaction: the next graph is analyzed completely, and only then are the
 * generated surrogates synchronized and the graph swapped in. An edit to
 * anything a server render depends on reloads the document, because that
 * implementation is not in the browser graph and cannot be hot-patched there;
 * any other edit is left to Angular and Vite. While the graph cannot be
 * derived, the client environment fails closed.
 */
export interface ServerComponentsOptions {
  /** The Analog app root (the directory holding `vite.config.ts`). */
  readonly root: string;
  /** App-relative directory scanned for `@ServerComponent()` classes. */
  readonly sourceDir: string;
  /**
   * App-relative directory the surrogates are generated into. Must be in the
   * app's Angular program, outside `sourceDir` or excluded from it, and gitignored.
   */
  readonly generatedDir: string;
  /** Explicitly approved Angular package components usable as [strataClient] boundaries. */
  readonly clientComponents?: readonly ExternalClientComponent[];
  /**
   * App-relative tsconfig whose `paths` / `baseUrl` the graph analysis follows
   * when it resolves re-exports. Defaults to `tsconfig.app.json`, then
   * `tsconfig.json`, in the app root. Vite's `resolve.alias` is always read from
   * the resolved config.
   */
  readonly tsconfig?: string;
  /**
   * `false` keeps the real modules in the browser graph: the plain-SSR control build.
   * Omitted means `true`: a config that forgets the option must not silently ship
   * Server Component implementations to the browser.
   */
  readonly enabled?: boolean;
  /**
   * The identity of this application build, shared by its server and browser
   * artifacts: the deployment-skew contract (docs/archive/research/server-component-deployment-skew-v08.md).
   * Server-rendered client boundaries carry it and the browser refuses to
   * hydrate a boundary from a different build. Give every release one value and
   * never reuse it for different code (a release number, or the Git SHA plus a
   * hash of the build configuration). Public, 1 to 64 characters of
   * `A-Za-z0-9._:+-`: never a secret. Omitted: nothing is stamped or enforced.
   */
  readonly buildId?: string;
  /**
   * What a production build does when its SSR graph contains Server Components and no module in
   * it imports `@strata-sc/server-components/ssr`, the opt-in SSR failure contract. `"warn"` (the
   * default) prints one build warning; `"ignore"` prints nothing, for an application that keeps
   * its host framework's behaviour on purpose or handles render failures another way. The check
   * reads imports only: it never fails a build and never claims the contract is wired correctly.
   */
  readonly ssrFailureContract?: "warn" | "ignore";
}

const SOURCE_EXTENSION = ".ts";
const SOURCE_FILE = /\.(ts|html)$/;
/** How long a reload waits for the dev watcher to report the surrogates just written. */
const SURROGATE_EVENT_TIMEOUT_MS = 2_000;
const PLUGIN_NAME = "strata:server-components";
/**
 * Queries Vite adds to an ordinary module load (a version hash, a timestamp, the
 * import marker). Such a load is parsed, so the module's own assertion runs.
 */
const PLAIN_LOAD_QUERY = /^\?(?:(?:[vt]=[^&]*|import)(?:&|$))+$/;

const nodeGeneratedFiles: GeneratedFiles = {
  list: (dir) => (existsSync(dir) ? listFiles(dir) : []),
  read: (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined),
  write(path, text) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  },
  remove: (path) => rmSync(path, { force: true }),
  pruneEmpty(dir, stop) {
    for (let current = dir; current !== stop && current.startsWith(stop + sep);) {
      if (readdirSync(current).length > 0) return;

      rmdirSync(current);
      current = dirname(current);
    }
  },
};

/** One source edit as the dev server reports it, shared by the environments it visits. */
type Pass =
  | { readonly kind: "ignored" }
  | {
      readonly kind: "refreshed";
      readonly decision: ReloadDecision;
      readonly sync: GeneratedSync;
      readonly diff: GraphDiff;
      readonly milliseconds: number;
    }
  | { readonly kind: "failed"; readonly message: string };

/** A reload held back until the watcher has reported the surrogates written for it. */
interface PendingReload {
  readonly awaiting: Set<string>;
  readonly reasons: Set<string>;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/** Walks up from the app root like a bundler does; `NODE_PATH` (set by pnpm) must not count. */
function hasAngularRouter(root: string): boolean {
  for (let dir = root; ; dir = dirname(dir)) {
    if (existsSync(join(dir, "node_modules", "@angular", "router", "package.json"))) return true;
    if (dirname(dir) === dir) return false;
  }
}

export function strataServerComponents(options: ServerComponentsOptions): Plugin {
  const clientComponents = validateExternalClientComponents(
    (options as { readonly clientComponents?: unknown }).clientComponents,
  );
  const enabled = options.enabled ?? true;
  const buildId = (options as { readonly buildId?: unknown }).buildId;
  if (buildId !== undefined && !isValidBuildId(buildId)) {
    throw new Error(
      "[strata] buildId must be a string of 1 to 64 characters from A-Z a-z 0-9 . _ : + - " +
        "starting with a letter or digit. It is public: do not use a secret.",
    );
  }
  const ssrFailureContract = (options as { readonly ssrFailureContract?: unknown })
    .ssrFailureContract;
  if (
    ssrFailureContract !== undefined &&
    ssrFailureContract !== "warn" &&
    ssrFailureContract !== "ignore"
  ) {
    throw new Error('[strata] ssrFailureContract must be "warn" or "ignore".');
  }
  /** Set when a module of this build's `ssr` environment imports the SSR failure contract entry. */
  let ssrContractImported = false;
  /**
   * The contract halves the `ssr` environment's modules name in their imports of the entry, or
   * `undefined` once one of them imports it in a way that names nothing (no claim is made then).
   */
  let ssrHalves: { wrapper: boolean; provider: boolean } | undefined = {
    wrapper: false,
    provider: false,
  };
  const root = resolve(options.root);
  const sourceDir = join(root, options.sourceDir);
  const generatedDir = join(root, options.generatedDir);
  /** The last graph that analyzed completely. Replaced as a unit, never edited. */
  let graph: ServerComponentGraph = EMPTY_GRAPH;
  /**
   * Set while the sources cannot be analyzed into a graph (dev only). The
   * committed `graph` is then stale as safety metadata, so the client
   * environment refuses every app module until a refresh succeeds.
   */
  let failure: string | undefined;
  let devServer: ViteDevServer | undefined;
  /** The client environment's `resolve.alias`; known once the config is resolved. */
  let aliases: readonly ViteAlias[] = [];
  const tsconfigPath = options.tsconfig ? resolve(root, options.tsconfig) : findTsconfig(root);
  let pending: PendingReload | undefined;
  const passes = new Map<string, Pass>();
  /**
   * Production builds only: every importer of each module in the `client`
   * environment and how it imports it, recorded as modules are parsed, because
   * the bundler does not report a module's importers until its graph is linked,
   * which is after the diagnostic is needed. One build's worth of edges,
   * dropped at the next `buildStart`; the dev server uses its own module graph.
   */
  const parents = new Map<string, Map<string, ImportEdge>>();
  /** Vite's resolver for the graph checks, without the dev server's rewrite to optimized chunks. */
  let resolveModule: ReturnType<typeof createIdResolver> | undefined;
  /** Optimized chunks live here: bundler output, not a package module. */
  let cacheDir: string | undefined;
  const installedFacts = createInstalledFacts();
  /** One build reads one file system, so an entry is walked once. The dev server walks every time. */
  const walks = new Map<string, Promise<readonly string[] | undefined>>();
  /** True for `vite build`: the compilation contract and the build barrier apply to builds only. */
  let building = false;
  /**
   * Environments of this build that have started and not yet finished
   * transforming, with the callers waiting for the last one to leave.
   * See {@link leaveBuild}.
   */
  const activeBuilds = new Set<string>();
  let drainWaiters: Array<() => void> = [];

  const context: BrowserGraphContext = {
    root,
    get serverOnly() {
      return graph.serverOnly;
    },
    surrogateOf: (id) => graph.bySurrogate.get(stripQuery(id))?.file,
  };

  /**
   * Derives the graph from the sources as they are right now and swaps it in:
   * analyze everything first (a throw leaves `graph` and the generated files
   * exactly as they were), then synchronize the surrogates, then replace the
   * graph. Throws the analysis error.
   */
  const refresh = (): { next: ServerComponentGraph; sync: GeneratedSync } => {
    // One read per file per refresh, so every analysis step sees the same sources.
    const reads = new Map<string, string>();
    const readFile = (path: string): string => {
      let text = reads.get(path);

      if (text === undefined) {
        text = readFileSync(path, "utf8");
        reads.set(path, text);
      }

      return text;
    };
    const next = buildServerComponentGraph({
      root,
      sourceDir,
      generatedDir,
      clientComponents,
      // A package island's slots are verified from the package as installed for the importer.
      resolvePackageEntry: (specifier, importer) =>
        resolvePackageEntry(specifier, importer, (path) =>
          existsSync(path) ? readFileSync(path, "utf8") : undefined,
        ),
      files: listSourceFiles(sourceDir, generatedDir),
      readFile,
      // A resolver per generation: its TypeScript resolution cache is dropped
      // with the graph, so a changed tsconfig or file layout is never stale.
      resolver: (modules) =>
        createModuleResolver({ root, modules, aliases, tsconfig: tsconfigPath }),
    });
    const sync = syncGeneratedFiles(generatedDir, next.generated, nodeGeneratedFiles);

    graph = next;
    failure = undefined;

    return { next, sync };
  };

  /** The module behind `id` if the client environment must never load it. */
  const forbiddenIn = (id: string): BrowserForbidden | undefined => {
    const file = stripQuery(id);
    const component = graph.bySource.get(file);

    if (component) return { kind: "server-component", file };

    const module = graph.serverOnly.get(file);

    return module ? { kind: "server-only", module } : undefined;
  };

  const failClosedMessage = (): string =>
    `[strata] The Server Component graph could not be refreshed, so the browser graph is closed until it can: ${failure}`;

  const inApp = (id: string): boolean => {
    const file = stripQuery(id);

    return isInside(sourceDir, file) || isInside(generatedDir, file);
  };

  /** The module file `specifier` names for `environment`, as Vite resolves it, without a query. */
  const moduleFile = async (
    environment: Parameters<NonNullable<typeof resolveModule>>[0],
    specifier: string,
    importer: string,
  ): Promise<string | undefined> => {
    const id = await resolveModule?.(environment, specifier, importer).catch(() => undefined);
    const file = id === undefined ? undefined : stripQuery(id);

    return file !== undefined &&
      isAbsolute(file) &&
      !(cacheDir !== undefined && isInside(cacheDir, file))
      ? file
      : undefined;
  };

  /**
   * The re-export chain from `file`, a module outside the scanned sources, to a
   * server-only assertion. App modules are the graph's: only the rest is walked.
   */
  const packageChain = (
    plugin: PluginContext,
    file: string,
  ): Promise<readonly string[] | undefined> => {
    if (inApp(file)) return Promise.resolve(undefined);

    const known = building ? walks.get(file) : undefined;

    if (known) return known;

    const walk = findServerOnlyChain(file, installedFacts, (specifier, importer) =>
      moduleFile(plugin.environment, specifier, importer),
    ).then(({ chain, truncated }) => {
      if (truncated) {
        plugin.warn(
          `[strata] Stopped following the re-exports of ${displayPath(file, root)} at the analysis limit. Modules beyond it are still refused when the bundler loads them.`,
        );
      }

      return chain;
    });

    if (building) walks.set(file, walk);

    return walk;
  };

  /**
   * The checks every browser graph runs: the `client` environment's and, through
   * `worker.plugins`, the bundle of each worker it spawns. Vite builds those in
   * a separate bundler pass, without the app's plugins, under the name `client`.
   */
  const browserGraph: Pick<Plugin, "resolveId" | "load" | "generateBundle"> = {
    async resolveId(source, importer, resolveOptions) {
      if (!enabled || this.environment.name !== "client" || !importer) return null;

      // Only a marked module imports the assertion, and a marked module inside
      // sourceDir is stopped at its own import site below. Reaching this means
      // one the pre-scan never saw (outside sourceDir) is being loaded.
      if (source === SERVER_ONLY_SPECIFIER) {
        // The importer is the refused module: it is the one that asserts.
        const chain = chainTo(this, importer, parents);
        const above: ImportChain = { ...chain, steps: chain.steps.slice(0, -1) };

        this.error(
          browserGraphError(
            { kind: "server-only-specifier" },
            importer,
            above.steps.at(-1)?.id,
            context,
            above,
            { edge: chain.steps.at(-1)?.edge },
          ),
        );
      }

      // A package entry is refused here, before the bundler or the optimizer
      // loads it. This is the only check a query import of one meets: `?raw`,
      // `?url` and `?worker` never parse the module, so its assertion never runs.
      // The dependency scan only discovers (it sees imports a compiler would
      // drop as type-only), and what it finds is checked when it is really used.
      // Vite passes `scan` at runtime without typing it on this hook; without
      // it this check would merely run during the scan too, which fails closed.
      if (!(resolveOptions as { scan?: boolean }).scan && !source.startsWith("\0")) {
        const file = await moduleFile(this.environment, source, importer);
        const chain = file === undefined ? undefined : await packageChain(this, file);

        if (chain) {
          this.error(
            browserGraphError(
              {
                kind: "server-only-package",
                entry: source.startsWith(".") || source.startsWith("/") ? undefined : source,
                chain,
              },
              `${file}${source.slice(stripQuery(source).length)}`,
              importer,
              context,
              chainTo(this, importer, parents),
              { specifier: source, edge: edgeOfKind(resolveOptions.kind) },
            ),
          );
        }
      }

      // A path is always resolved and checked. A bare specifier is resolved
      // here only when the generation's resolver (Vite aliases, tsconfig
      // `paths`) says it names an app module, so ordinary package imports pay
      // nothing more; whatever else Vite resolves is stopped by `load` below.
      if (
        !source.startsWith(".") &&
        !source.startsWith("/") &&
        graph.resolve(source, stripQuery(importer)) === undefined
      ) {
        return null;
      }

      const resolved = await this.resolve(source, importer, { ...resolveOptions, skipSelf: true });

      if (!resolved) return null;

      if (failure !== undefined && inApp(resolved.id)) this.error(failClosedMessage());

      const forbidden = forbiddenIn(resolved.id);

      if (!forbidden) return null;

      // A Server Component imported as a module is replaced by its surrogate.
      // A query import of one (`?raw`, `?url`) would ship its source or its
      // file instead, so that fails like any other server-only module.
      if (forbidden.kind === "server-component" && resolved.id === forbidden.file) {
        return graph.bySource.get(forbidden.file)?.surrogate ?? null;
      }

      this.error(
        browserGraphError(
          forbidden,
          resolved.id,
          importer,
          context,
          chainTo(this, importer, parents),
          {
            specifier: source,
            edge: edgeOfKind(resolveOptions.kind),
            aliased: !source.startsWith(".") && !source.startsWith("/"),
          },
        ),
      );
    },

    // A forbidden module reaching the browser graph by any other path (e.g. a
    // glob import or an alias that bypasses the check above) fails the build
    // instead of leaking.
    load(id) {
      if (!enabled || this.environment.name !== "client") return null;

      if (failure !== undefined && inApp(id)) this.error(failClosedMessage());

      const forbidden = forbiddenIn(id);

      if (forbidden) {
        const into = importersOf(this, id, parents)[0];

        this.error(
          browserGraphError(
            forbidden,
            id,
            into?.id,
            context,
            into ? chainTo(this, into.id, parents) : NO_CHAIN,
            { edge: into?.edge },
          ),
        );
      }

      const file = stripQuery(id);
      const query = id.slice(file.length);

      // Normally refused at `resolveId`. This covers a query id that reached `load`
      // without it, because a plugin ahead of this one resolved the import: text or
      // a URL is about to be made of the file, and nothing will parse it.
      if (query === "" || PLAIN_LOAD_QUERY.test(query)) return null;

      return packageChain(this, file).then((chain) => {
        if (chain) {
          this.error(
            browserGraphError({ kind: "server-only-package", chain }, id, undefined, context),
          );
        }

        return null;
      });
    },

    generateBundle(_options, bundle) {
      if (!enabled || this.environment.name !== "client") return;

      for (const output of Object.values(bundle)) {
        const emitted = emittedServerOnly(output);

        if (emitted !== undefined) {
          this.error(
            browserGraphError({ kind: "server-only-emitted" }, emitted, undefined, context),
          );
        }
      }
    },
  };

  /** What a source edit means for the graph; computed once per watcher event. */
  const passFor = (type: string, file: string, timestamp: number, server: ViteDevServer): Pass => {
    const key = `${type}\0${file}\0${timestamp}`;
    const known = passes.get(key);

    if (known) return known;

    const relevant =
      failure !== undefined ||
      file === tsconfigPath ||
      graph.serverOwnedFiles.has(file) ||
      graph.serverOnly.has(file) ||
      (isInside(sourceDir, file) && SOURCE_FILE.test(file));
    let pass: Pass = { kind: "ignored" };

    if (relevant) {
      const started = performance.now();
      const previous = graph;
      const wasFailed = failure !== undefined;

      try {
        const { next, sync } = refresh();
        const diff = diffGraphs(previous, next);

        // Whatever Vite cached for a surrogate or for a module whose forbidden
        // status flipped was decided under the old graph: drop it now, so the
        // reloaded document cannot be served from it.
        invalidateClient(server, [...sync.written, ...sync.removed, ...diff.forbiddenFlipped]);

        const decision = decideReload(file, previous, next, diff, wasFailed);

        pass = {
          kind: "refreshed",
          decision,
          sync,
          diff,
          milliseconds: performance.now() - started,
        };
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
        pass = { kind: "failed", message: failure };
        // Vite answers a request for an already transformed module from its
        // cache, without asking the plugin. Forget them all, so every app
        // module is loaded again, and refused, until the graph can be derived.
        server.environments["client"]?.moduleGraph.invalidateAll();
      }
    }

    passes.set(key, pass);
    // The map only deduplicates the environments of one event; keep it small.
    if (passes.size > 32) passes.delete(passes.keys().next().value as string);

    return pass;
  };

  const sendReload = (server: ViteDevServer, reasons: Iterable<string>): void => {
    server.config.logger.info(
      `[strata] ${[...reasons].join("; ")}: reloading the document for a new server render`,
      { timestamp: true },
    );
    server.environments["client"]?.hot.send({ type: "full-reload", path: "*" });
  };

  const flushPending = (server: ViteDevServer): void => {
    if (!pending) return;

    clearTimeout(pending.timer);
    sendReload(server, pending.reasons);
    pending = undefined;
  };

  /**
   * Reloads once the surrogates written for this edit have been reported by
   * the watcher. Angular recompiles a surrogate when its change event passes
   * through the plugin pipeline; a reload sent earlier could fetch the old
   * compilation.
   */
  const scheduleReload = (server: ViteDevServer, reason: string, written: readonly string[]) => {
    if (written.length === 0 && !pending) {
      sendReload(server, [reason]);

      return;
    }

    pending ??= { awaiting: new Set(), reasons: new Set(), timer: undefined };
    pending.reasons.add(reason);
    for (const path of written) pending.awaiting.add(path);
    clearTimeout(pending.timer);
    pending.timer = setTimeout(() => flushPending(server), SURROGATE_EVENT_TIMEOUT_MS);
    pending.timer.unref();
  };

  /**
   * An environment leaves the build. With `wait`, resolves only once every
   * environment that started has left, so no environment's `buildEnd`
   * (and Analog's release of the shared compilation) runs while another is
   * still transforming. Each environment leaves before it waits, so the
   * environments cannot wait on each other forever.
   */
  const leaveBuild = async (environment: string | undefined, wait = true): Promise<void> => {
    if (!building || environment === undefined) return;

    activeBuilds.delete(environment);

    if (activeBuilds.size === 0) {
      const waiters = drainWaiters;

      drainWaiters = [];
      for (const resolveWaiter of waiters) resolveWaiter();

      return;
    }

    if (wait) await new Promise<void>((_resolve) => drainWaiters.push(_resolve));
  };

  /**
   * A build-time warning the developer must see. Rollup's `onwarn` is not a
   * reliable channel: Analog 2.9.8 installs a `build.rollupOptions.onwarn`
   * that never forwards to the default handler, so every plugin `this.warn`
   * of an Analog production build is dropped. Vite's own logger is not
   * filtered by it, and honours `logLevel` and `customLogger`.
   */
  const warnBuild = (
    context: {
      readonly environment?: { readonly logger?: { warn(message: string): void } };
      warn(message: string): void;
    },
    message: string,
  ): void => {
    const logger = context.environment?.logger;

    if (logger) logger.warn(message);
    else context.warn(message);
  };

  /**
   * The production compilation contract, over the code a module enters the
   * bundle with: a source-owned module whose Angular decorator is still
   * applied, or a bundled library still holding partial declarations, never
   * compiled. Failing here names the module at build time, instead of the first
   * request of a deployed server answering HTTP 200 with a missing component.
   *
   * It runs from `moduleParsed`, which the bundler calls when every transform of
   * a module has finished. A `transform` hook cannot promise that, whatever its
   * `order`: hooks of one order run in plugin order, and Analog 3 links
   * libraries in an `order: "post"` transform of a plugin placed after this one
   * (Analog 2 does it earlier), so the check read every library unlinked.
   */
  const assertCompiled = (
    plugin: PluginContext,
    id: string,
    code: string | null | undefined,
  ): void => {
    if (!code || id.startsWith("\0")) return;

    const file = stripQuery(id);

    if (!/\.[cm]?[jt]sx?$/.test(file) || file.endsWith(".d.ts")) return;

    // A dependency is checked for unlinked partial declarations only; a
    // source-owned module for both. Dependency decorators are not ours.
    const owned = isInside(root, file) && !file.includes(`${sep}node_modules${sep}`);
    const finding = inspectCompiledModule(code, file);

    if (!finding || (finding.kind === "uncompiled" && !owned)) return;

    plugin.error(
      aotIntegrityMessage(
        displayPath(file, root),
        plugin.environment?.name ?? "unknown",
        finding,
        isInside(generatedDir, file) ? `${displayPath(generatedDir, root)}/**/*.ts` : undefined,
      ),
    );
  };

  return {
    name: PLUGIN_NAME,
    enforce: "pre",

    // Runs before Analog reads its tsconfig, so the surrogates are in the
    // Angular program from the start. Hot regeneration is additional.
    config(_config, env) {
      building = env.command === "build";
      refresh();

      // The runtime is Angular partial-compiled. A linked workspace package is
      // not pre-bundled by default, and the dev server links Angular libraries
      // only while pre-bundling; unlinked, they fall back to the JIT compiler,
      // which the browser does not load. Production builds link in the build
      // optimizer instead, so this only affects `vite` dev.
      //
      // The same holds for SSR once the package is installed from a registry or
      // a tarball instead of linked: Vite externalizes `node_modules` for Node
      // SSR, so Nitro would load the partial declarations unlinked and fall back
      // to the JIT compiler. Bundling the runtime through the SSR graph lets
      // Analog's linker process it, as it does for a linked workspace package.
      //
      // The optional `/navigation` entry is Angular partial-compiled too (its
      // injectable and directive), so it is pre-bundled when the app has
      // `@angular/router`, the peer it needs. Apps without a router never load it.
      const linked = [
        RUNTIME_PACKAGE,
        ...(hasAngularRouter(root) ? [`${RUNTIME_PACKAGE}/navigation`] : []),
        ...clientComponents.map((entry) => entry.module),
      ];

      return {
        // One compile-time constant for every environment of this build, so the
        // server and browser artifacts cannot be given different identities.
        ...(buildId === undefined
          ? {}
          : { define: { [BUILD_ID_DEFINE]: JSON.stringify(buildId) } }),
        // The optimizer resolves a dependency's internal imports itself, so the
        // server-only assertion inside a pre-bundled package is enforced by a
        // plugin in the optimizer's own (public) plugin list.
        optimizeDeps: {
          include: linked,
          ...(enabled
            ? { rolldownOptions: { plugins: [serverOnlyOptimizerPlugin(context)] } }
            : {}),
        },
        // Vite concatenates this with the app's own `worker.plugins`.
        ...(enabled
          ? {
              worker: {
                plugins: () => [
                  { name: `${PLUGIN_NAME}:worker`, enforce: "pre" as const, ...browserGraph },
                ],
              },
            }
          : {}),
        ssr: { noExternal: [RUNTIME_PACKAGE, ...clientComponents.map((entry) => entry.module)] },
      };
    },

    // Vite's resolved aliases are the supported source of truth for
    // `resolve.alias` (other plugins' `config()` hooks may add to them), so the
    // graph is derived once more with them. The surrogates do not depend on
    // aliases; the server-only taint of aliased re-exports does.
    configResolved(resolved) {
      if (!enabled) return;

      // `resolve.alias` is shared by every environment.
      aliases = resolved.resolve.alias;
      // `scan` keeps the dev server from answering with an optimized chunk, which
      // says nothing about the package module behind it.
      resolveModule = createIdResolver(resolved, { scan: true });
      cacheDir = resolved.cacheDir;
      refresh();
    },

    configureServer(server) {
      devServer = server;

      // Said at startup: the failure itself is a bare `SyntaxError` on the first request.
      const incomplete =
        enabled && graph.bySource.size > 0 ? tsconfigMissingDecorators(tsconfigPath) : undefined;

      if (incomplete) {
        server.config.logger.error(missingDecoratorsMessage(displayPath(incomplete, root)));
      }

      // Registered after Vite's own middlewares, ahead of its error handler.
      return () => {
        const sanitize: Connect.ErrorHandleFunction = (error, _request, _response, next) => {
          next(redactedStrataError(error));
        };

        server.middlewares.use(sanitize);
      };
    },

    buildStart() {
      if (this.environment?.name === "client") {
        parents.clear();
        walks.clear();
      }
      if (this.environment?.name === "ssr") {
        ssrContractImported = false;
        ssrHalves = { wrapper: false, provider: false };
      }
      if (building && this.environment) activeBuilds.add(this.environment.name);
    },

    /**
     * Analog builds `client` and `ssr` concurrently, with one shared Angular
     * plugin instance, and that plugin discards its compilation output when
     * the first environment ends (`buildEnd`). An environment still transforming
     * then finds no output for its files, and Analog only skips them, which
     * leaves their decorators for the JIT compiler at runtime. This plugin runs
     * ahead of Analog's, so its `buildEnd` holds each environment at the
     * boundary until every environment of the build has finished transforming.
     * Plain Rollup hooks; no Analog or Angular internals.
     */
    async buildEnd(error) {
      if (
        !error &&
        enabled &&
        building &&
        this.environment?.name === "ssr" &&
        ssrFailureContract !== "ignore" &&
        graph.bySource.size > 0 &&
        !ssrContractImported
      ) {
        warnBuild(this, ssrContractWarning(graph.bySource.size));
      } else if (
        !error &&
        enabled &&
        building &&
        this.environment?.name === "ssr" &&
        ssrFailureContract !== "ignore" &&
        ssrContractImported &&
        ssrHalves !== undefined &&
        ssrHalves.wrapper !== ssrHalves.provider
      ) {
        warnBuild(this, ssrContractHalfWarning(ssrHalves.wrapper ? "provider" : "wrapper"));
      }
      await leaveBuild(this.environment?.name);
    },

    // `buildEnd` is skipped when a build fails before it; never strand a waiter.
    closeBundle() {
      void leaveBuild(this.environment?.name, false);
    },

    moduleParsed(info) {
      if (building) assertCompiled(this, info.id, info.code);
      if (
        this.environment?.name === "ssr" &&
        [...info.importedIds, ...info.dynamicallyImportedIds].some(isSsrContractEntry)
      ) {
        ssrContractImported = true;

        const halves = contractHalvesIn(info.code);

        ssrHalves =
          halves && ssrHalves
            ? {
                wrapper: ssrHalves.wrapper || halves.wrapper,
                provider: ssrHalves.provider || halves.provider,
              }
            : undefined;
      }
      if (!enabled || this.environment?.name !== "client") return;

      const record = (child: string, edge: ImportEdge): void => {
        let importers = parents.get(child);

        if (!importers) parents.set(child, (importers = new Map<string, ImportEdge>()));
        // A module imported both ways is reported as the static import, which loads it first.
        if (!importers.has(info.id) || edge === "import") importers.set(info.id, edge);
      };

      for (const child of info.dynamicallyImportedIds) record(child, "dynamic import");
      for (const child of info.importedIds) record(child, "import");
    },

    /**
     * Public, environment-aware seam of Vite 8 (`handleHotUpdate` is its
     * deprecated predecessor and only sees updates, not creations or
     * deletions). Vite calls it once per environment for every watcher event,
     * the `client` environment first; the pass is computed once and shared.
     *
     * The decision is made after the graph has been derived and committed
     * again, never before, and the reload is sent from the last environment,
     * once.
     */
    hotUpdate(update) {
      const server = devServer ?? update.server;

      if (!enabled) return;

      const file = resolve(update.file);
      const environment = this.environment;
      const isClient = environment.name === "client";
      const last = lastEnvironmentName(server);

      // The plugin's own writes. Never regenerate from them (that would loop);
      // only note that the surrogate reached the pipeline.
      if (isInside(generatedDir, file)) {
        const awaited = pending?.awaiting.has(file) ?? false;

        if (environment.name === last && pending) {
          pending.awaiting.delete(file);
          if (pending.awaiting.size === 0) flushPending(server);
        }

        // Its reload is ours: Vite's own propagation for a changed surrogate
        // would end in a second one.
        return isClient && awaited ? [] : undefined;
      }

      const pass = passFor(update.type, file, update.timestamp, server);

      if (pass.kind === "ignored") return;

      if (pass.kind === "failed") {
        if (environment.name === last) {
          server.config.logger.error(failClosedMessage(), { timestamp: true });
          server.environments["client"]?.hot.send({
            type: "error",
            err: { message: failClosedMessage(), stack: "", plugin: PLUGIN_NAME },
          });
        }

        return isClient ? [] : undefined;
      }

      if (environment.name === last) {
        server.config.logger.info(
          `[strata] graph refreshed in ${pass.milliseconds.toFixed(0)} ms (${update.type} ${file.slice(root.length + 1)})`,
          { timestamp: true },
        );

        if (pass.decision.reload) {
          scheduleReload(server, pass.decision.reason, [
            ...pass.sync.written,
            ...pass.sync.removed,
          ]);
        }
      }

      // A reload makes any module update for this edit moot (and for a
      // server-owned file there is no browser module to update).
      return isClient && pass.decision.reload ? ([] satisfies EnvironmentModuleNode[]) : undefined;
    },

    ...browserGraph,
  };
}

/** Steps a diagnostic's chain may have above the refused module. */
const MAX_CHAIN = 12;
/** Modules the upward search visits before it settles for what it has. */
const MAX_CHAIN_VISITS = 2_048;

interface Importer {
  readonly id: string;
  readonly edge?: ImportEdge | undefined;
}

/**
 * The known importers of `id`, sorted by id so a diagnostic does not depend on
 * the order a concurrent bundler parsed them in. A build asks Rolldown and the
 * edges recorded while parsing; the dev server throws on `getModuleInfo`
 * importers, so it asks its own module graph, which does not say how.
 */
function importersOf(
  plugin: PluginContext,
  id: string,
  parents: ReadonlyMap<string, ReadonlyMap<string, ImportEdge>>,
): readonly Importer[] {
  const found = new Map<string, ImportEdge | undefined>();

  try {
    const info = plugin.getModuleInfo(id);

    for (const [parent, edge] of parents.get(id) ?? []) found.set(parent, edge);
    for (const parent of info?.importers ?? []) if (!found.has(parent)) found.set(parent, "import");
    for (const parent of info?.dynamicImporters ?? []) {
      if (!found.has(parent)) found.set(parent, "dynamic import");
    }
  } catch {
    const graph = (plugin.environment as Partial<DevEnvironment>).moduleGraph;

    for (const node of graph?.getModuleById(id)?.importers ?? []) {
      if (node.id) found.set(node.id, undefined);
    }
  }

  return [...found]
    .map(([parent, edge]) => ({ id: parent, edge }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function isEntryModule(plugin: PluginContext, id: string): boolean {
  try {
    return plugin.getModuleInfo(id)?.isEntry === true;
  } catch {
    return false;
  }
}

/**
 * The chain from the browser build down to `id`, ending at `id`: breadth-first
 * upward over the importers the bundler reported, so it is a shortest chain to
 * the nearest entry, with ties broken by module id. Without an entry in reach
 * it ends at the nearest module with no reported importer, and failing that at
 * the search limit; {@link ImportChain.start} says which. Every step is an edge
 * the bundler reported. Under the dev server's optimized dependencies a
 * package's internal modules are collapsed into one chunk and are not here.
 */
function chainTo(
  plugin: PluginContext,
  id: string,
  parents: ReadonlyMap<string, ReadonlyMap<string, ImportEdge>>,
): ImportChain {
  /** Module → the step below it on the way to `id`, and how it imports that step. */
  const below = new Map<
    string,
    { readonly child?: string; readonly edge?: ImportEdge | undefined }
  >([[id, {}]]);
  const depth = new Map([[id, 0]]);
  const queue = [id];
  let root: string | undefined;
  let deepest = id;

  const stepsFrom = (top: string, start: ImportChain["start"]): ImportChain => {
    const steps: ChainStep[] = [{ id: top }];

    for (let at = below.get(top); at?.child !== undefined; at = below.get(at.child)) {
      steps.push({ id: at.child, edge: at.edge });
    }

    return { steps, start };
  };

  for (const current of queue) {
    if (isEntryModule(plugin, current)) return stepsFrom(current, "entry");

    const importers = importersOf(plugin, current, parents);
    const level = depth.get(current) ?? 0;

    if (importers.length === 0) {
      root ??= current;
      continue;
    }
    if (level >= MAX_CHAIN) continue;

    for (const importer of importers) {
      if (below.has(importer.id) || below.size >= MAX_CHAIN_VISITS) continue;

      below.set(importer.id, { child: current, edge: importer.edge });
      depth.set(importer.id, level + 1);
      queue.push(importer.id);
      if (level + 1 > (depth.get(deepest) ?? 0)) deepest = importer.id;
    }
  }

  return root !== undefined ? stepsFrom(root, "root") : stepsFrom(deepest, "limit");
}

/**
 * Vite's dev error payload (the HTTP 500 page and the overlay message) carries
 * the failing module's code frame and complete source. When the failing module
 * is a server-only package module, that is the forbidden source, delivered to
 * the browser. A `[strata]` diagnostic therefore reaches the payload as its
 * message alone: no frame, location, plugin code or stack.
 */
function redactedStrataError(error: unknown): unknown {
  if (!(error instanceof Error) || !error.message.startsWith("[strata]")) return error;

  const carrier = error as Error & Record<string, unknown>;

  for (const key of ["frame", "pluginCode", "loc", "id"]) delete carrier[key];
  carrier.stack = error.message;

  return error;
}

function isInside(dir: string, path: string): boolean {
  return path.startsWith(dir + sep);
}

/** The environment whose `hotUpdate` call ends one watcher event: Vite visits `client` first, then the rest. */
function lastEnvironmentName(server: ViteDevServer): string {
  return (
    Object.keys(server.environments)
      .filter((name) => name !== "client")
      .at(-1) ?? "client"
  );
}

/** Drops the `client` environment's cached transform of each file, through the public module graph. */
function invalidateClient(server: ViteDevServer, files: readonly string[]): void {
  const graph = server.environments["client"]?.moduleGraph;

  if (!graph) return;

  const seen = new Set<EnvironmentModuleNode>();

  for (const file of files) {
    for (const module of graph.getModulesByFile(file) ?? []) {
      graph.invalidateModule(module, seen);
    }
  }
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);

    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

function listSourceFiles(dir: string, exclude: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      if (path !== exclude) files.push(...listSourceFiles(path, exclude));
    } else if (entry.name.endsWith(SOURCE_EXTENSION) && !entry.name.endsWith(".d.ts")) {
      files.push(path);
    }
  }

  return files.sort();
}
