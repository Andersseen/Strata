import { browserGraphError } from "./diagnostics.js";
import type { BrowserGraphContext, ImportChain } from "./diagnostics.js";
import { SERVER_ONLY_SPECIFIER } from "./server-only.js";

/** Upward steps of the importer chain the optimizer firewall follows before it stops. */
const MAX_CHAIN = 12;

/** The slice of Rolldown's plugin context the firewall uses; both members are public API. */
interface OptimizerPluginContext {
  error(message: string): never;
  getModuleInfo(
    id: string,
  ): { readonly importers?: readonly string[]; readonly isEntry?: boolean } | null;
}

/**
 * A Rolldown plugin for `optimizeDeps.rolldownOptions.plugins`.
 *
 * Vite pre-bundles a dependency for the browser before the module graph sees
 * it: the dependency's internal imports, including a package's own
 * `import "<SERVER_ONLY_SPECIFIER>"`, are resolved by the optimizer and not by
 * the Vite plugin's `resolveId`. Without this plugin a package module that
 * asserts server-only (directly, through a package barrel, or through a
 * dynamic import) is bundled into a chunk the dev server then serves.
 *
 * Every module the optimizer or its dependency scan loads is bound for the
 * browser, so reaching the assertion from any of them fails that run. A
 * failed run produces no chunk, so there is nothing forbidden to serve.
 *
 * The failure is raised when the module graph is complete (`buildEnd`), not at
 * the import, because only then does the optimizer report who imports the
 * asserting module. The state lives in the returned plugin, per run.
 */
export function serverOnlyOptimizerPlugin(context: BrowserGraphContext) {
  const asserting = new Set<string>();

  return {
    name: "strata:server-only-optimizer",
    buildStart() {
      asserting.clear();
    },
    resolveId(source: string, importer: string | undefined) {
      if (source === SERVER_ONLY_SPECIFIER && importer) asserting.add(importer);

      return null;
    },
    buildEnd(this: OptimizerPluginContext) {
      // The smallest id, so the report does not depend on the order modules were parsed in.
      const [id] = [...asserting].sort();

      if (id === undefined) return;

      const above = importersAbove(this, id);

      this.error(
        browserGraphError(
          { kind: "server-only-optimized" },
          id,
          above.steps.at(-1)?.id,
          context,
          above,
        ),
      );
    },
  };
}

/**
 * The importers the optimizer knows above `id`, outermost first, `id` excluded,
 * following the smallest importer id at each step. The optimizer does not say
 * how a module was imported, so the steps carry no edge.
 */
function importersAbove(plugin: OptimizerPluginContext, id: string): ImportChain {
  const chain: string[] = [];
  let current = id;

  for (; chain.length < MAX_CHAIN;) {
    const next = [...(plugin.getModuleInfo(current)?.importers ?? [])].sort()[0];

    if (next === undefined || next === id || chain.includes(next)) break;

    chain.unshift(next);
    current = next;
  }

  const top = chain[0];
  const start =
    top !== undefined && plugin.getModuleInfo(top)?.isEntry === true
      ? "entry"
      : chain.length >= MAX_CHAIN
        ? "limit"
        : "root";

  return { steps: chain.map((file) => ({ id: file })), start };
}
