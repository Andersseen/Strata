import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * The release layout of a persistent Node deployment (docs/DEPLOYMENT-NODE.md).
 *
 *   <root>/releases/<buildId>/server/index.mjs   one immutable Nitro node-server build
 *   <root>/releases/<buildId>/public/            its browser files
 *   <root>/releases/<buildId>/release.json       identity and digests, written once
 *   <root>/assets/                               every release's hashed /assets files, retained
 *   <root>/current  -> releases/<buildId>        what the process manager starts
 *   <root>/previous -> releases/<buildId>        the retained rollback target
 *
 * Nitro's node-server answers only the assets of its own build, so a tab opened before a deployment
 * loses its lazy chunks afterwards (ForgeCMS finding R-1). The reverse proxy serves `/assets/` from
 * the retained directory instead: hashed names never change meaning, and a name that would is refused.
 *
 * Nothing here is Strata API. It is the deployment recipe the persistent Node qualification runs,
 * and the one the documentation tells an application to adapt.
 */

/** Same grammar as the build id the qualification fixtures use: a label, never a path. */
export const isDeployableBuildId = (value: string): boolean =>
  /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/.test(value) && !value.includes("..");

export interface ReleaseRecord {
  readonly schema: 1;
  readonly buildId: string;
  readonly installedAt: string;
  /** sha256 of `server/index.mjs`: the entry the process manager runs. */
  readonly serverEntrySha256: string;
  /** sha256 over the sorted relative paths and bytes of the whole release (excluding this file). */
  readonly treeSha256: string;
  /** Free-form, application-supplied facts (package tuple, source revision); never secrets. */
  readonly meta: Readonly<Record<string, string>>;
}

export interface DeploymentStatus {
  readonly current: string | undefined;
  readonly previous: string | undefined;
  readonly releases: readonly string[];
}

const RELEASE_FILE = "release.json";

function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function listFiles(directory: string, base = directory): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);

      if (entry.isSymbolicLink()) throw new Error(`a release may not contain a link: ${path}`);
      return entry.isDirectory() ? listFiles(path, base) : [relative(base, path)];
    })
    .sort();
}

/** One digest over a directory tree: every relative path and its bytes, in sorted order. */
export function treeSha256(
  directory: string,
  skip: (file: string) => boolean = () => false,
): string {
  const hash = createHash("sha256");

  for (const file of listFiles(directory).filter((path) => !skip(path))) {
    hash
      .update(file.split(sep).join("/"))
      .update("\0")
      .update(readFileSync(join(directory, file)));
    hash.update("\0");
  }

  return hash.digest("hex");
}

const releaseDir = (root: string, buildId: string): string => join(root, "releases", buildId);

function linkTarget(root: string, name: "current" | "previous"): string | undefined {
  const path = join(root, name);

  if (!existsSync(path) && !isLink(path)) return undefined;

  const target = readlinkSync(path);
  const prefix = `releases${sep}`;

  return target.startsWith(prefix) ? target.slice(prefix.length) : undefined;
}

function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Points `name` at a release in one rename, so a reader never sees a missing or half-written link. */
function pointAt(root: string, name: "current" | "previous", buildId: string): void {
  const staged = join(root, `.${name}.${process.pid}.${Date.now()}`);

  symlinkSync(join("releases", buildId), staged);
  renameSync(staged, join(root, name));
}

/**
 * Copies a Nitro `dist/analog` output into a new immutable release and adds its hashed assets to the
 * retained set. Refuses an existing build id (a release is never rewritten), a build without the
 * node-server entry, and an asset whose name is already retained with different bytes.
 */
export function installRelease(
  root: string,
  analogDist: string,
  buildId: string,
  meta: Readonly<Record<string, string>> = {},
): ReleaseRecord {
  if (!isDeployableBuildId(buildId)) throw new Error(`not a deployable build id: "${buildId}"`);

  const entry = join(analogDist, "server", "index.mjs");

  if (!existsSync(entry)) throw new Error(`no Nitro node-server entry at ${entry}`);
  if (!existsSync(join(analogDist, "public"))) {
    throw new Error(`no browser output at ${join(analogDist, "public")}`);
  }

  const target = releaseDir(root, buildId);

  if (existsSync(target))
    throw new Error(`release ${buildId} already exists; releases are immutable`);

  const assets = join(analogDist, "public", "assets");
  const retained = join(root, "assets");
  const conflicts = existsSync(assets)
    ? listFiles(assets).filter((file) => {
        const kept = join(retained, file);

        return (
          existsSync(kept) &&
          sha256(readFileSync(kept)) !== sha256(readFileSync(join(assets, file)))
        );
      })
    : [];

  if (conflicts.length > 0) {
    throw new Error(
      `release ${buildId} would change retained assets: ${conflicts.join(", ")} (hashed names must not change meaning)`,
    );
  }

  mkdirSync(join(root, "releases"), { recursive: true });

  const staging = join(root, "releases", `.staging-${buildId}`);

  rmSync(staging, { recursive: true, force: true });
  cpSync(join(analogDist, "server"), join(staging, "server"), { recursive: true });
  cpSync(join(analogDist, "public"), join(staging, "public"), { recursive: true });

  const record: ReleaseRecord = {
    schema: 1,
    buildId,
    installedAt: new Date().toISOString(),
    serverEntrySha256: sha256(readFileSync(join(staging, "server", "index.mjs"))),
    treeSha256: treeSha256(staging),
    meta: { ...meta },
  };

  writeFileSync(join(staging, RELEASE_FILE), `${JSON.stringify(record, null, 2)}\n`);
  renameSync(staging, target);

  if (existsSync(assets)) {
    mkdirSync(retained, { recursive: true });
    for (const file of listFiles(assets)) {
      const kept = join(retained, file);

      if (!existsSync(kept)) cpSync(join(assets, file), kept, { recursive: false });
    }
  }

  return record;
}

/** The recorded identity of a release, after checking its files still match it. */
export function verifyRelease(root: string, buildId: string): ReleaseRecord {
  const directory = releaseDir(root, buildId);
  const path = join(directory, RELEASE_FILE);

  if (!existsSync(path)) throw new Error(`release ${buildId} is not installed`);

  const record = JSON.parse(readFileSync(path, "utf8")) as ReleaseRecord;
  const actual = treeSha256(directory, (file) => file === RELEASE_FILE);

  if (record.buildId !== buildId) throw new Error(`release ${buildId} records ${record.buildId}`);
  if (actual !== record.treeSha256) {
    throw new Error(`release ${buildId} was modified after installation (tree ${actual})`);
  }

  return record;
}

/**
 * Makes `buildId` current and the release it replaces the rollback target. The process manager
 * must restart the server afterwards: a running process keeps the code it started with.
 */
export function activateRelease(root: string, buildId: string): DeploymentStatus {
  verifyRelease(root, buildId);

  const current = linkTarget(root, "current");

  if (current === buildId) return deploymentStatus(root);
  if (current !== undefined) pointAt(root, "previous", current);
  pointAt(root, "current", buildId);

  return deploymentStatus(root);
}

/** Swaps `current` and `previous`: the retained artifact becomes current again. */
export function rollbackRelease(root: string): DeploymentStatus {
  const previous = linkTarget(root, "previous");

  if (previous === undefined) throw new Error("no previous release is retained");

  return activateRelease(root, previous);
}

export function deploymentStatus(root: string): DeploymentStatus {
  const releases = existsSync(join(root, "releases"))
    ? readdirSync(join(root, "releases"))
        .filter((name) => !name.startsWith("."))
        .sort()
    : [];

  return {
    current: linkTarget(root, "current"),
    previous: linkTarget(root, "previous"),
    releases,
  };
}

/**
 * Resolves `/assets/<file>` inside the retained directory, or `undefined` for anything that is not
 * a plain file below it (traversal, encoded separators, directories).
 */
export function retainedAssetPath(root: string, pathname: string): string | undefined {
  if (!pathname.startsWith("/assets/")) return undefined;

  let name: string;

  try {
    name = decodeURIComponent(pathname.slice("/assets/".length));
  } catch {
    return undefined;
  }
  if (name === "" || name.includes("\0") || name.includes("\\")) return undefined;
  if (name.split("/").some((part) => part === "" || part === "." || part === ".."))
    return undefined;

  const base = join(root, "assets");
  const path = join(base, name);

  if (!path.startsWith(`${base}${sep}`)) return undefined;
  try {
    return lstatSync(path).isFile() ? path : undefined;
  } catch {
    return undefined;
  }
}
