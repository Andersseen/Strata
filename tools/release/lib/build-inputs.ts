import { createHash } from "node:crypto";

/**
 * The inputs that can change what a registry package contains (docs/archive/specs/006-stable-artifact-equivalence.md):
 * package sources and manifest, compiler and build configuration, the build scripts, the resolved build
 * dependency graph with its integrities, and the pinned runtime and package manager. Computed from a
 * commit with git plumbing only, so the credential-free GA job can run it without installing anything.
 */

export interface InputReader {
  /** Tracked files under `paths` at `ref` with their blob ids, or null when the commit is unknown. */
  list(ref: string, paths: readonly string[]): readonly { path: string; blob: string }[] | null;
  read(ref: string, path: string): string | null;
}

export interface BuildInputs {
  /** sha256 of the sorted entries. */
  readonly digest: string;
  /** `kind:name` to content digest. */
  readonly entries: Readonly<Record<string, string>>;
}

/** Root files every package build reads. Missing ones are recorded as absent, so adding one counts. */
export const ROOT_BUILD_FILES = [
  ".npmrc",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "turbo.json",
] as const;
/** Root devDependencies the package builds execute or import. */
export const ROOT_BUILD_TOOLS = [
  "@types/node",
  "turbo",
  "typescript",
  "vite",
  "vite-plugin-dts",
  "vitest",
] as const;
export const RELEASE_WORKFLOW = ".github/workflows/release.yml";

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const unquote = (text: string): string => text.replace(/^'(.*)'$/, "$1");
const stripPeers = (id: string): string => id.split("(")[0]!;

export interface LockGraph {
  /** importer path -> dependency name -> resolved version string. */
  readonly importers: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** `name@version(peers)` -> its dependencies as snapshot keys. */
  readonly snapshots: ReadonlyMap<string, readonly string[]>;
  /** `name@version` -> resolution line. */
  readonly resolutions: ReadonlyMap<string, string>;
}

/** `dep: 1.0.0` is `dep@1.0.0`; an alias (`dep: real@1.0.0`) already names its target. */
const snapshotKey = (name: string, version: string): string =>
  /^@?[^@(]+@/.test(version) ? version : `${name}@${version}`;

/** The parts of a pnpm v9 lockfile the closure needs. An unrecognized lockfile throws. */
export function parseLock(source: string): LockGraph {
  if (!/^lockfileVersion: '9\./m.test(source)) throw new Error("not a pnpm lockfile version 9");

  const importers = new Map<string, Map<string, string>>();
  const snapshots = new Map<string, string[]>();
  const resolutions = new Map<string, string>();
  let section = "";
  let item = "";
  let dependency = "";
  let group = "";

  for (const line of source.split("\n")) {
    if (line.trim() === "") continue;
    const indent = line.length - line.trimStart().length;
    const text = line.trim();

    if (indent === 0) {
      section = text.replace(/:.*$/, "");
      continue;
    }
    if (indent === 2) {
      item = unquote(text.replace(/:( \{\})?$/, ""));
      group = "";
      if (section === "importers") importers.set(item, new Map());
      if (section === "snapshots") snapshots.set(item, []);
      continue;
    }
    if (section === "packages") {
      if (indent === 4 && text.startsWith("resolution:")) resolutions.set(item, text);
    } else if (section === "importers") {
      if (indent === 4) group = text;
      else if (indent === 6) dependency = unquote(text.replace(/:$/, ""));
      else if (indent === 8 && text.startsWith("version:") && group.endsWith("ependencies:")) {
        importers.get(item)!.set(dependency, unquote(text.slice("version:".length).trim()));
      }
    } else if (section === "snapshots") {
      if (indent === 4) group = text;
      else if (indent === 6 && /^(optionalD|d)ependencies:$/.test(group)) {
        const match = /^('[^']+'|[^:]+):\s*(.+)$/.exec(text);

        if (match) {
          snapshots.get(item)!.push(snapshotKey(unquote(match[1]!), unquote(match[2]!)));
        }
      }
    }
  }
  if (importers.size === 0 || snapshots.size === 0) throw new Error("the lockfile has no graph");

  return { importers, snapshots, resolutions };
}

/** Every `name@version` reachable from the roots, with its registry resolution. */
export function lockClosure(
  graph: LockGraph,
  roots: readonly { readonly importer: string; readonly only?: readonly string[] }[],
): Map<string, string> {
  const queue: string[] = [];

  for (const { importer, only } of roots) {
    const dependencies = graph.importers.get(importer);

    if (!dependencies) throw new Error(`the lockfile has no importer ${importer}`);
    for (const [name, version] of dependencies) {
      // Workspace links are inputs through their own files, not through the lockfile.
      if ((!only || only.includes(name)) && !version.startsWith("link:")) {
        queue.push(snapshotKey(name, version));
      }
    }
  }

  const seen = new Set<string>();
  const closure = new Map<string, string>();

  while (queue.length > 0) {
    const key = queue.pop()!;

    if (seen.has(key)) continue;
    seen.add(key);
    const dependencies = graph.snapshots.get(key);

    if (!dependencies) {
      if (key.includes("@link:")) continue;
      throw new Error(`the lockfile has no snapshot ${key}`);
    }
    closure.set(stripPeers(key), graph.resolutions.get(stripPeers(key)) ?? "unresolved");
    queue.push(...dependencies);
  }

  return closure;
}

/** A manifest without what versioning writes: its version and internal pins. */
export function versionlessPackageManifest(source: string): string {
  const manifest = JSON.parse(source) as Record<string, unknown>;

  delete manifest["version"];
  for (const field of ["dependencies", "devDependencies", "peerDependencies"]) {
    const dependencies = manifest[field];

    if (!isRecord(dependencies)) continue;
    for (const name of Object.keys(dependencies)) {
      if (name.startsWith("@strata-sc/")) delete dependencies[name];
    }
  }

  return JSON.stringify(manifest);
}

function rootManifestInputs(source: string): string {
  const manifest = JSON.parse(source) as Record<string, unknown>;
  const dev = isRecord(manifest["devDependencies"]) ? manifest["devDependencies"] : {};
  const scripts = isRecord(manifest["scripts"]) ? manifest["scripts"] : {};

  return JSON.stringify({
    type: manifest["type"],
    engines: manifest["engines"],
    packageManager: manifest["packageManager"],
    pnpm: manifest["pnpm"],
    build: scripts["build"],
    tools: ROOT_BUILD_TOOLS.map((name) => [name, dev[name]]),
  });
}

/** The Node versions the publishing workflow asks for: an input to what gets packed. */
export const workflowNodeVersions = (workflow: string): string[] => [
  ...new Set([...workflow.matchAll(/node-version:\s*"?([^"\s#]+)"?/g)].map((match) => match[1]!)),
];

export function buildInputs(
  ref: string,
  packageDirs: readonly string[],
  reader: InputReader,
): BuildInputs {
  const need = (path: string): string => {
    const content = reader.read(ref, path);

    if (content === null) throw new Error(`${path} does not exist at ${ref}`);

    return content;
  };
  const entries: Record<string, string> = {};
  const listed = reader.list(ref, packageDirs);

  if (listed === null) throw new Error(`commit ${ref} cannot be listed`);
  for (const { path, blob } of listed) {
    if (/\/(CHANGELOG\.md|package\.json)$|\.test\.ts$/.test(path)) continue;
    entries[`source:${path}`] = blob;
  }
  for (const dir of packageDirs) {
    entries[`manifest:${dir}`] = sha256(versionlessPackageManifest(need(`${dir}/package.json`)));
  }
  for (const path of ROOT_BUILD_FILES) {
    const content = reader.read(ref, path);

    entries[`config:${path}`] = content === null ? "absent" : sha256(content);
  }
  entries["config:package.json"] = sha256(rootManifestInputs(need("package.json")));
  entries["toolchain:packageManager"] = String(
    (JSON.parse(need("package.json")) as { packageManager?: string }).packageManager,
  );
  entries["toolchain:node"] = workflowNodeVersions(need(RELEASE_WORKFLOW)).sort().join(",");

  const graph = parseLock(need("pnpm-lock.yaml"));
  const closure = lockClosure(graph, [
    { importer: ".", only: ROOT_BUILD_TOOLS },
    ...packageDirs.map((importer) => ({ importer })),
  ]);

  for (const [id, resolution] of closure) entries[`dependency:${id}`] = sha256(resolution);

  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)));

  return { digest: sha256(JSON.stringify(sorted)), entries: sorted };
}

/** Human-readable differences, empty exactly when the digests agree. */
export function inputDrift(qualified: BuildInputs, proposed: BuildInputs): string[] {
  const keys = new Set([...Object.keys(qualified.entries), ...Object.keys(proposed.entries)]);

  return [...keys].sort().flatMap((key) => {
    const before = qualified.entries[key];
    const after = proposed.entries[key];

    if (before === after) return [];

    return [
      `${before === undefined ? "added" : after === undefined ? "removed" : "changed"} ${key}`,
    ];
  });
}
