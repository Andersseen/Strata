import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * What Node would load for a bare import of a package Nitro traced into the server output. A file name
 * such as `tslib.es6.mjs` is an upstream layout detail; this follows the package's own `exports` with
 * Node's `import` conditions.
 */

const CONDITIONS = new Set(["import", "node", "default"]);

function target(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (Array.isArray(entry)) return entry.map(target).find((value) => value !== null) ?? null;
  if (typeof entry !== "object" || entry === null) return null;
  for (const [condition, value] of Object.entries(entry)) {
    if (!CONDITIONS.has(condition)) continue;
    const found = target(value);

    if (found !== null) return found;
  }

  return null;
}

/** The relative file Node's ESM resolver would pick for the package root, or null. */
export function nodeImportTarget(manifest: unknown): string | null {
  const { exports, main } = (manifest ?? {}) as { exports?: unknown; main?: unknown };

  if (exports === undefined) return typeof main === "string" ? main : "index.js";
  const root =
    typeof exports === "object" && exports !== null && "." in exports
      ? (exports as Record<string, unknown>)["."]
      : exports;

  return target(root);
}

export interface TracedEntry {
  readonly target: string | null;
  readonly present: boolean;
}

export function tracedNodeEntry(packageDir: string): TracedEntry {
  const manifest = join(packageDir, "package.json");

  if (!existsSync(manifest)) return { target: null, present: false };
  const file = nodeImportTarget(JSON.parse(readFileSync(manifest, "utf8")));

  return { target: file, present: file !== null && existsSync(join(packageDir, file)) };
}

/**
 * The `nitropack/meta` version constant each nitropack release is known to carry when it differs from
 * its package.json (upstream release slip). Anything else must agree exactly.
 */
export const NITRO_META_MISLABELS: Readonly<Record<string, string>> = {
  "2.13.6": "2.13.5",
  "2.14.0": "2.13.6",
};

export function nitroVersionProblem(
  recorded: string,
  resolved: string,
  meta: string | undefined,
): string | null {
  return recorded === meta && (meta === resolved || NITRO_META_MISLABELS[resolved] === meta)
    ? null
    : `nitro.json ${recorded}, resolved ${resolved}, nitropack/meta ${String(meta)}`;
}

/**
 * G2's recorded classification (production SSR of an Angular-compiled controller graph) per resolved
 * nitropack: C is the measured trace defect, A is fixed upstream (observed in hosted run 46431236509).
 * An unrecorded version fails: a new Nitro needs its own measurement.
 */
export const G2_PRODUCTION_BY_NITRO: Readonly<Record<string, "A" | "C">> = {
  "2.13.6": "C",
  "2.14.0": "A",
};
