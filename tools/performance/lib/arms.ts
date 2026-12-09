import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { ControllerCount } from "./api-scale.ts";

/**
 * The four comparison arms are two independent switches over ONE application:
 *
 *   page  — an ordinary Angular component, or a Strata `@ServerComponent()` + hydrated island
 *   api   — a native Nitro route, or a Strata `@Controller()` registered on Nitro's router
 *
 * `common/` is shared by all arms; `variants/page-*` and `variants/api-*` hold the
 * only files that differ. Tarballs are installed only for the arms that use them.
 */

export type ArmId = "A" | "B" | "C" | "D";
export type PageVariant = "plain" | "server-component";
export type ApiVariant = "native" | "controller";

export interface ArmSpec {
  readonly id: ArmId;
  readonly label: string;
  readonly page: PageVariant;
  readonly api: ApiVariant;
}

export const ARMS: readonly ArmSpec[] = [
  { id: "A", label: "native baseline", page: "plain", api: "native" },
  { id: "B", label: "controllers only", page: "plain", api: "controller" },
  { id: "C", label: "server components only", page: "server-component", api: "native" },
  { id: "D", label: "full Strata", page: "server-component", api: "controller" },
];

/**
 * The only supported island profiles. One interactive island is the PR #86 baseline and the
 * default; three is the bounded scaling profile; 8 and 32 are the representative grid profiles and
 * 128 is the bounded stress profile: exactly `MAX_CLIENT_BOUNDARIES_PER_HOST` (128) boundaries on
 * the one Server Component host, the protocol's own limit, which this benchmark never changes.
 * Counts are never open-ended.
 */
export const ISLAND_COUNTS = [1, 3, 8, 32, 128] as const;
export type IslandCount = (typeof ISLAND_COUNTS)[number];
export const DEFAULT_ISLAND_COUNT: IslandCount = 1;
/** The profiles built from `islands-3/` plus the data-driven `islands-grid/` overlay. */
export const GRID_ISLAND_COUNTS: readonly IslandCount[] = [8, 32, 128];
export const isGridProfile = (count: IslandCount): boolean => GRID_ISLAND_COUNTS.includes(count);

/** The npm package of the installed-library islands, packed from tests/full-stack-performance/perf-widgets. */
export const PERF_WIDGETS = "@strata-perf/widgets";

/**
 * The grid beyond the three distinct islands: repeated local tiles and repeated installed-library
 * counters, tiles first when the remainder is odd. `8` is 3 + 3 + 2; `128` is 3 + 63 + 62.
 */
export function gridShape(count: IslandCount): {
  readonly tiles: number;
  readonly counters: number;
} {
  if (!isGridProfile(count)) return { tiles: 0, counters: 0 };

  const extra = count - 3;

  return { tiles: Math.ceil(extra / 2), counters: Math.floor(extra / 2) };
}

/** Parses `STRATA_PERF_ISLANDS`: unset or empty is the one-island default, anything else must be listed. */
export function parseIslandCount(value: string | undefined): IslandCount {
  if (value === undefined || value === "") return DEFAULT_ISLAND_COUNT;

  const found = ISLAND_COUNTS.find((count) => String(count) === value.trim());

  if (found === undefined)
    throw new Error(
      `STRATA_PERF_ISLANDS must be one of ${ISLAND_COUNTS.join(", ")} (got "${value}")`,
    );

  return found;
}

export const CORE = "@strata-sc/core";
export const ANALOG = "@strata-sc/analog";
export const SERVER_COMPONENTS = "@strata-sc/server-components";

/** The Strata packages an arm installs (and therefore may import). */
export function strataPackagesOf(arm: ArmSpec): readonly string[] {
  return [
    ...(arm.api === "controller" ? [CORE, ANALOG] : []),
    ...(arm.page === "server-component" ? [SERVER_COMPONENTS] : []),
  ];
}

export const usesStrata = (arm: ArmSpec): boolean => strataPackagesOf(arm).length > 0;

export const SERVER_ONLY_IMPORT = 'import "@strata-sc/server-components/server-only";';
export const VARIANT_TOKEN = "//@variant:server-only-import";

/** Every file path under `dir`, relative, sorted, skipping nothing. */
function listAll(dir: string, base = dir): string[] {
  return readdirSync(dir)
    .flatMap((name) => {
      const full = join(dir, name);

      return statSync(full).isDirectory() ? listAll(full, base) : [full.slice(base.length + 1)];
    })
    .sort();
}

export interface AssembleOptions {
  readonly template: string;
  readonly destination: string;
  readonly arm: ArmSpec;
  /** Absolute tarball path per Strata package name; only this arm's packages are read. */
  readonly tarballs: Readonly<Record<string, string>>;
  /**
   * How the native Nitro route answers: `response` builds a web `Response` like the controller
   * (the like-for-like default), `object` returns a plain object through h3's own serializer.
   */
  readonly nativeStyle?: "response" | "object";
  /** Interactive islands in the app; default one. Profile files live in `islands-<n>/`. */
  readonly islands?: IslandCount;
  /**
   * Controllers in the API; default one. `8` adds `controllers-8/`: the same eight-resource API
   * as eight Strata controllers (controller arms) or as equivalent native routes (native arms).
   */
  readonly controllers?: ControllerCount;
  /** Grid profiles only: absolute path of the packed `@strata-perf/widgets` tarball. */
  readonly widgetsTarball?: string;
}

export interface Assembled {
  readonly files: readonly string[];
  readonly dependencies: Readonly<Record<string, string>>;
}

/**
 * Copies `common/` plus the arm's two variant overlays into `destination`, resolves the
 * one `server-only` token and writes the arm's Strata tarball dependencies. A variant
 * file may not silently replace a common file: overlap is an error.
 */
export function assembleArm({
  template,
  destination,
  arm,
  tarballs,
  nativeStyle = "response",
  islands = DEFAULT_ISLAND_COUNT,
  controllers = 1,
  widgetsTarball,
}: AssembleOptions): Assembled {
  const grid = isGridProfile(islands);

  if (grid && widgetsTarball === undefined)
    throw new Error(`the ${islands}-island profile needs the ${PERF_WIDGETS} tarball`);
  if (islands !== 1 && nativeStyle === "object")
    throw new Error("the object-return native diagnostic only exists for the one-island profile");
  if (controllers !== 1 && nativeStyle === "object")
    throw new Error(
      "the object-return native diagnostic only exists for the one-controller profile",
    );

  const common = join(template, "common");
  const overlays = [
    join(template, "variants", `page-${arm.page}`),
    join(
      template,
      "variants",
      arm.api === "native" && nativeStyle === "object" ? "api-native-object" : `api-${arm.api}`,
    ),
  ];
  // A profile adds files. Its page/api overlays may replace the variants' own page and controller
  // files (the profile's version of the same component); nothing may ever replace a common file.
  const profileDirs =
    islands === 1 ? [] : grid ? ["islands-3", "islands-grid"] : [`islands-${islands}`];
  const profile = profileDirs.flatMap((dir) =>
    ["common", `page-${arm.page}`, `api-${arm.api}`].map((name) => join(template, dir, name)),
  );
  const profileCommons = profileDirs.map((dir) => join(template, dir, "common"));
  const profileOverlays = profile.filter((root) => !profileCommons.includes(root));
  const scale =
    controllers === 1
      ? []
      : ["common", `api-${arm.api}`].map((name) =>
          join(template, `controllers-${controllers}`, name),
        );
  // A profile's `common/` only adds files and is protected like `common/`; its page/api overlays
  // may replace a variant's file of the same name, never a common or profile-common file.
  const sharedRoots = new Set([common, ...profileCommons, scale[0]].filter(Boolean));
  const replacingRoots = new Set([...profileOverlays, ...scale.slice(1)]);
  const placed = new Set<string>();
  const protectedFiles = new Set<string>();

  for (const root of [common, ...overlays, ...profile, ...scale]) {
    if (!existsSync(root)) throw new Error(`Missing fixture directory: ${root}`);

    const mayReplaceVariant = replacingRoots.has(root);

    for (const file of listAll(root)) {
      if (placed.has(file) && !(mayReplaceVariant && !protectedFiles.has(file)))
        throw new Error(`Variant file overrides another file: ${file}`);
      placed.add(file);
      if (sharedRoots.has(root)) protectedFiles.add(file);
    }

    cpSync(root, destination, { recursive: true });
  }

  if (grid) {
    const { tiles, counters } = gridShape(islands);
    const generated = "src/app/products/grid.generated.ts";

    if (placed.has(generated)) throw new Error(`Variant file overrides another file: ${generated}`);
    writeFileSync(
      join(destination, generated),
      `// Written by tools/performance/lib/arms.ts for the ${islands}-island profile.\nexport const GRID_TILES = ${tiles};\nexport const GRID_COUNTERS = ${counters};\n`,
    );
    placed.add(generated);
  }

  const serverOnly = arm.page === "server-component";

  for (const file of placed) {
    if (!file.endsWith(".ts")) continue;

    const path = join(destination, file);
    const source = readFileSync(path, "utf8");

    if (!source.includes(VARIANT_TOKEN)) continue;
    writeFileSync(
      path,
      source.replace(VARIANT_TOKEN, serverOnly ? SERVER_ONLY_IMPORT : "").replace(/^\n/, ""),
    );
  }

  const manifestPath = join(destination, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    dependencies: Record<string, string>;
  };

  for (const name of strataPackagesOf(arm)) {
    const tarball = tarballs[name];

    if (tarball === undefined) throw new Error(`No tarball for ${name}`);
    manifest.dependencies[name] = `file:${tarball}`;
  }
  // The library is not Strata: every arm installs it, so the four arms stay comparable.
  if (grid) manifest.dependencies[PERF_WIDGETS] = `file:${widgetsTarball}`;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  return { files: [...placed].sort(), dependencies: manifest.dependencies };
}
