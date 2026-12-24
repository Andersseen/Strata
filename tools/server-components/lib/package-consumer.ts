import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { builtinModules } from "node:module";
import { createConnection } from "node:net";
import { dirname, join, relative, sep } from "node:path";
import { stripVTControlCharacters } from "node:util";

import { chromium } from "playwright";
import type { Page } from "playwright";

import { findFreePort, spawnManaged, waitForHttp } from "../../analog/lib/process.ts";
import type { ManagedProcess } from "../../analog/lib/process.ts";
import { listFiles } from "../../analog/lib/scan.ts";
import { run } from "../../consumer/lib/exec.ts";

import { COMPATIBILITY_DATE, startPagesDev } from "./wrangler.ts";

/**
 * Helpers of `pnpm test:server-component-package-consumer`
 * (docs/archive/research/server-component-package-consumer.md): a layout-aware tarball
 * inspector for the private package, an isolated environment for the external
 * consumer, and small process/browser helpers. Private to the repo.
 */

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export async function until<T>(
  probe: () => T | Promise<T>,
  timeoutMs = 30_000,
  intervalMs = 100,
): Promise<Exclude<T, false | 0 | "" | null | undefined> | undefined> {
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const value = await probe();

    if (value) return value as Exclude<T, false | 0 | "" | null | undefined>;
    if (Date.now() >= deadline) return undefined;

    await sleep(intervalMs);
  }
}

// ---------------------------------------------------------------------------
// Isolated environment

/**
 * The environment of every consumer command: no pnpm/npm script variables, no
 * NODE_PATH/NODE_OPTIONS, and an EMPTY npm user config, so nothing from the
 * developer's machine (tokens, registries, workspace settings) leaks in.
 */
export function isolatedEnv(
  userConfig: string,
  globalConfig: string,
  extra: NodeJS.ProcessEnv = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};

  for (const [key, value] of Object.entries(process.env)) {
    if (/^(npm_|pnpm_|NODE_PATH$|NODE_OPTIONS$|INIT_CWD$|NPM_TOKEN$)/i.test(key)) continue;
    env[key] = value;
  }

  env["NPM_CONFIG_USERCONFIG"] = userConfig;
  env["NPM_CONFIG_GLOBALCONFIG"] = globalConfig;

  return { ...env, ...extra };
}

// ---------------------------------------------------------------------------
// Tarball

export interface PackedManifest {
  name: string;
  version: string;
  private?: boolean;
  license?: string;
  exports?: Record<string, string | Record<string, string>>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface Tarball {
  readonly path: string;
  readonly sizeBytes: number;
  /** Paths relative to the package root (`package/` stripped). */
  readonly files: readonly string[];
  readonly manifest: PackedManifest;
  /** Where the tarball was extracted for text scans. */
  readonly extractedDir: string;
}

export function readTarball(path: string, extractedDir: string): Tarball {
  const listing = run("tar", ["-tzf", path]);

  if (listing.status !== 0) throw new Error(`tar -t failed: ${listing.stderr}`);

  const files = listing.stdout
    .split("\n")
    .filter((entry) => entry && !entry.endsWith("/"))
    .map((entry) => entry.replace(/^package\//, ""))
    .sort();

  mkdirSync(extractedDir, { recursive: true });
  run("tar", ["-xzf", path, "-C", extractedDir, "--strip-components=1"]);

  return {
    path,
    sizeBytes: readFileSync(path).byteLength,
    files,
    manifest: JSON.parse(
      readFileSync(join(extractedDir, "package.json"), "utf8"),
    ) as PackedManifest,
    extractedDir,
  };
}

/** `[subpath, condition, target]` for every export condition except `./package.json`. */
export function exportTargets(
  manifest: PackedManifest,
): { subpath: string; condition: string; target: string }[] {
  const targets: { subpath: string; condition: string; target: string }[] = [];

  for (const [subpath, entry] of Object.entries(manifest.exports ?? {})) {
    if (subpath === "./package.json") continue;

    for (const [condition, target] of Object.entries(
      typeof entry === "string" ? { default: entry } : entry,
    )) {
      targets.push({ subpath, condition, target });
    }
  }

  return targets;
}

export const FORBIDDEN_TARBALL_PATH =
  /(^|\/)(src|tools|apps|node_modules|\.git)\/|\.test\.|(^|\/)vite\.config\.|(^|\/)tsconfig[^/]*\.json$/;

export const NODE_BUILTINS: ReadonlySet<string> = new Set(builtinModules);

/** The package name of a bare specifier (`@scope/name/sub` → `@scope/name`). */
export function packageNameOf(specifier: string): string {
  const parts = specifier.split("/");

  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
}

export interface BareImport {
  readonly file: string;
  readonly specifier: string;
}

const STATIC_IMPORT =
  /(?:^|[;}\n])\s*(?:import|export)\s*(?:[\w$*{}\s,]+?\s*)?from\s*["']([^"'\n]+)["']/g;
const SIDE_EFFECT_IMPORT = /(?:^|[;}\n])\s*import\s*["']([^"'\n]+)["']/g;
const DYNAMIC_IMPORT = /\bimport\(\s*["']([^"'\n]+)["']\s*\)/g;

/**
 * Bare imports of the emitted JavaScript under `dir`. Specifiers inside template
 * literals (`${…}`, the generated surrogate source) and the documented
 * `@strata-sc/server-components/server-only` text emitted INTO consumer files
 * are not imports of the package itself and are reported by the caller.
 */
export function bareImports(dir: string, files: readonly string[]): BareImport[] {
  const found: BareImport[] = [];

  for (const file of files) {
    if (!file.endsWith(".js")) continue;

    const source = readFileSync(join(dir, file), "utf8");

    for (const pattern of [STATIC_IMPORT, SIDE_EFFECT_IMPORT, DYNAMIC_IMPORT]) {
      for (const match of source.matchAll(pattern)) {
        const specifier = match[1]!;

        if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.includes("${")) {
          continue;
        }

        found.push({ file, specifier });
      }
    }
  }

  return found;
}

/** Textual tarball files that mention any of `needles` (absolute local paths). */
export function filesMentioning(
  dir: string,
  files: readonly string[],
  needles: readonly string[],
): string[] {
  return files.filter((file) => {
    if (!/\.(js|ts|map|json|md)$/.test(file)) return false;

    const text = readFileSync(join(dir, file), "utf8");

    return needles.some((needle) => needle.length > 3 && text.includes(needle));
  });
}

// ---------------------------------------------------------------------------
// Installed tree

export function installedManifest(consumerDir: string, name: string): PackedManifest | undefined {
  const path = join(consumerDir, "node_modules", name, "package.json");

  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as PackedManifest) : undefined;
}

export function installedVersion(consumerDir: string, name: string): string {
  return installedManifest(consumerDir, name)?.version ?? "(not installed)";
}

/** Every directory in `node_modules` (at any depth) that holds package `name`. */
export function findInstalledCopies(consumerDir: string, name: string): string[] {
  const copies: string[] = [];
  const walk = (modules: string): void => {
    if (!existsSync(modules)) return;

    const target = join(modules, name);

    if (existsSync(join(target, "package.json"))) copies.push(relative(consumerDir, target));

    for (const entry of readdirSync(modules, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || !entry.isDirectory()) continue;

      if (entry.name.startsWith("@")) {
        for (const scoped of readdirSync(join(modules, entry.name), { withFileTypes: true })) {
          walk(join(modules, entry.name, scoped.name, "node_modules"));
        }
      } else {
        walk(join(modules, entry.name, "node_modules"));
      }
    }
  };

  walk(join(consumerDir, "node_modules"));

  return copies;
}

export function isSymlinkAnywhere(path: string): boolean {
  let current = path;

  while (current !== dirname(current)) {
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) return true;
    if (current.endsWith(`${sep}node_modules`)) break;
    current = dirname(current);
  }

  return false;
}

/** Whether `path` resolves under `parent` once symlinks (macOS `/tmp`) are resolved. */
export function isUnder(path: string, parent: string): boolean {
  const real = realpathSync(path.startsWith("file:") ? new URL(path) : path);
  const root = realpathSync(parent);

  return real === root || real.startsWith(root + sep);
}

/** Resolves `specifier` from the consumer, with Node's ESM resolver, in a fresh process. */
export function resolveFromConsumer(
  consumerDir: string,
  specifiers: readonly string[],
  env: NodeJS.ProcessEnv,
): Record<string, string> {
  const script = join(consumerDir, ".resolve-check.mjs");

  writeFileSync(
    script,
    `const out = {};
for (const s of ${JSON.stringify(specifiers)}) out[s] = import.meta.resolve(s);
console.log(JSON.stringify(out));
`,
  );

  try {
    const result = run(process.execPath, [script], { cwd: consumerDir, env });

    if (result.status !== 0) throw new Error(`resolve check failed: ${result.stderr}`);

    return JSON.parse(result.stdout) as Record<string, string>;
  } finally {
    rmSync(script, { force: true });
  }
}

// ---------------------------------------------------------------------------
// Source snapshot (mutation scenarios)

export type Snapshot = ReadonlyMap<string, Buffer>;

export function snapshotDir(dir: string, skip: (relativePath: string) => boolean): Snapshot {
  const files = new Map<string, Buffer>();

  for (const file of listFiles(dir)) {
    if (!skip(file)) files.set(file, readFileSync(join(dir, file)));
  }

  return files;
}

/** Puts `dir` back to exactly `snapshot`: rewrites changed files, removes extra ones. */
export function restoreDir(
  dir: string,
  snapshot: Snapshot,
  skip: (relativePath: string) => boolean,
): void {
  for (const file of listFiles(dir)) {
    if (!skip(file) && !snapshot.has(file)) rmSync(join(dir, file), { force: true });
  }

  for (const [file, bytes] of snapshot) {
    const path = join(dir, file);

    mkdirSync(dirname(path), { recursive: true });
    if (!existsSync(path) || !readFileSync(path).equals(bytes)) writeFileSync(path, bytes);
  }
}

export function snapshotDiffers(
  dir: string,
  snapshot: Snapshot,
  skip: (relativePath: string) => boolean,
): string[] {
  const now = snapshotDir(dir, skip);
  const problems: string[] = [];

  for (const [file, bytes] of snapshot) {
    if (!now.get(file)?.equals(bytes)) problems.push(file);
  }
  for (const file of now.keys()) if (!snapshot.has(file)) problems.push(`${file} (extra)`);

  return problems;
}

// ---------------------------------------------------------------------------
// Servers

export interface RunningServer {
  readonly baseUrl: string;
  output(): string;
  since(mark: number): string;
  mark(): number;
  stop(): Promise<void>;
  readonly process: ManagedProcess;
}

export async function startServer(
  command: string,
  args: readonly string[],
  options: {
    cwd: string;
    env: NodeJS.ProcessEnv;
    port: number;
    readyPath: string;
    timeoutMs?: number;
  },
): Promise<RunningServer> {
  const server = spawnManaged(command, args, { cwd: options.cwd, env: options.env });
  const baseUrl = `http://127.0.0.1:${options.port}`;

  try {
    await waitForHttp(`${baseUrl}${options.readyPath}`, server, options.timeoutMs ?? 90_000);
  } catch (error) {
    await server.stop();
    throw error;
  }

  return runningServer(server, baseUrl);
}

function runningServer(server: ManagedProcess, baseUrl: string): RunningServer {
  const output = (): string => stripVTControlCharacters(server.output());

  return {
    baseUrl,
    output,
    mark: () => output().length,
    since: (mark) => output().slice(mark),
    stop: () => server.stop(),
    process: server,
  };
}

/** `node dist/analog/server/index.mjs` of the consumer's own production build. */
export async function startNodeServer(
  consumerDir: string,
  env: NodeJS.ProcessEnv,
): Promise<RunningServer> {
  const port = await findFreePort();

  return startServer(process.execPath, ["dist/analog/server/index.mjs"], {
    cwd: consumerDir,
    env: { ...env, PORT: String(port), NITRO_PORT: String(port) },
    port,
    readyPath: "/",
    timeoutMs: 30_000,
  });
}

/** Resolves once something accepts a TCP connection on `port`; never sends a byte. */
async function waitForTcp(port: number, server: ManagedProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (server.hasExited()) throw new Error(`Server exited before listening:\n${server.output()}`);

    const accepted = await new Promise<boolean>((resolve) => {
      const socket = createConnection({ host: "127.0.0.1", port });

      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });

    if (accepted) return;

    await sleep(50);
  }

  throw new Error(`Timed out waiting for port ${port}:\n${server.output()}`);
}

/**
 * `node dist/analog/server/index.mjs`, ready when it accepts a connection. Unlike
 * {@link startNodeServer} it sends no request, so the caller's first request is the
 * process's first request: the cold-start path (initial Angular bootstrap and
 * first render) is what is under test.
 */
export async function startNodeServerCold(
  consumerDir: string,
  env: NodeJS.ProcessEnv,
): Promise<RunningServer> {
  const port = await findFreePort();
  const server = spawnManaged(process.execPath, ["dist/analog/server/index.mjs"], {
    cwd: consumerDir,
    env: { ...env, PORT: String(port), NITRO_PORT: String(port) },
  });
  const output = (): string => stripVTControlCharacters(server.output());

  try {
    await waitForTcp(port, server, 30_000);
  } catch (error) {
    await server.stop();
    throw error;
  }

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    output,
    mark: () => output().length,
    since: (mark) => output().slice(mark),
    stop: () => server.stop(),
    process: server,
  };
}

/** The consumer's own `vite` binary in dev mode. */
export async function startDevServer(
  consumerDir: string,
  env: NodeJS.ProcessEnv,
): Promise<RunningServer> {
  const port = await findFreePort();

  return startServer(
    process.execPath,
    [
      join(consumerDir, "node_modules", "vite", "bin", "vite.js"),
      "--port",
      String(port),
      "--strictPort",
      "--host",
      "127.0.0.1",
    ],
    { cwd: consumerDir, env, port, readyPath: "/" },
  );
}

/** `wrangler pages dev` (the CONSUMER's own wrangler) on the consumer's Cloudflare build. */
export async function startWrangler(
  consumerDir: string,
  env: NodeJS.ProcessEnv,
  readyPath = "/product",
): Promise<RunningServer> {
  const pages = await startPagesDev({
    bin: join(consumerDir, "node_modules", "wrangler", "bin", "wrangler.js"),
    cwd: consumerDir,
    env,
    readyPath,
    compatibilityDate: COMPATIBILITY_DATE,
  });

  return runningServer(pages.process, pages.baseUrl);
}

// ---------------------------------------------------------------------------
// Browser

export interface RequestRecord {
  readonly type: string;
  readonly url: string;
  readonly navigation: boolean;
  /** Main-frame request (a navigation of the page itself, not of an iframe). */
  readonly mainFrame?: boolean;
  /** The URL this request is a redirect hop of: the same navigation, not a new one (F9). */
  readonly redirectedFrom?: string;
}

export interface Tracked {
  readonly page: Page;
  readonly errors: string[];
  readonly requests: RequestRecord[];
  /**
   * `requestfailed` events as `type url: error`, except a request that Chromium aborted because
   * a main-frame navigation replaced its document (see `abortedByNavigation`).
   */
  readonly failedRequests: string[];
  /**
   * `net::ERR_ABORTED` requests of a document a later main-frame navigation replaced, e.g. a
   * lazy chunk still loading when the test called `page.goto`. Reported, never a failure.
   */
  readonly abortedByNavigation: string[];
  close(): Promise<void>;
}

/**
 * Records failed requests, separating those Chromium aborted because a main-frame navigation
 * replaced the document they were issued for (`net::ERR_ABORTED` of a non-navigation request
 * issued before a later main-frame navigation request). Everything else, an abort within the same document included,
 * stays a failure.
 */
export function trackFailedRequests(page: Page): {
  readonly failedRequests: string[];
  readonly abortedByNavigation: string[];
} {
  const failedRequests: string[] = [];
  const abortedByNavigation: string[] = [];
  // A document can issue requests only after it commits (`framenavigated`), so a request belongs
  // to the document committed when it was issued, even when the next navigation has already been
  // requested. Chromium aborts that document's pending loads when the next one replaces it, and
  // may report the aborts before `framenavigated`; the main-frame navigation request is earlier.
  // Navigation requests are counted at each commit, so redirect hops and navigations that never
  // commit cannot make a later document's own failures look replaced.
  let committed = 0;
  let requested = 0;
  const requestedAtCommit: number[] = [0];
  const issuedFor = new WeakMap<object, number>();

  page.on("framenavigated", (frame) => {
    if (frame !== page.mainFrame()) return;
    committed++;
    requestedAtCommit[committed] = requested;
  });
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) requested++;
    else issuedFor.set(request, committed);
  });
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText ?? "failed";
    const entry = `${request.resourceType()} ${request.url()}: ${error}`;
    const replaced =
      !request.isNavigationRequest() &&
      error === "net::ERR_ABORTED" &&
      requested > (requestedAtCommit[issuedFor.get(request) ?? committed] ?? requested);

    (replaced ? abortedByNavigation : failedRequests).push(entry);
  });

  return { failedRequests, abortedByNavigation };
}

export async function openTracked(): Promise<Tracked> {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  const requests: RequestRecord[] = [];
  const { failedRequests, abortedByNavigation } = trackFailedRequests(page);
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      errors.push(`console.${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("request", (request) => {
    const redirectedFrom = request.redirectedFrom()?.url();
    requests.push({
      type: request.resourceType(),
      url: request.url(),
      navigation: request.isNavigationRequest(),
      mainFrame: request.frame() === page.mainFrame(),
      ...(redirectedFrom ? { redirectedFrom } : {}),
    });
  });

  return {
    page,
    errors,
    requests,
    failedRequests,
    abortedByNavigation,
    close: () => browser.close(),
  };
}

/** `evaluate` of a source string: the tools' tsconfig has no DOM lib. */
export function evaluate<T>(page: Page, expression: string): Promise<T> {
  return page.evaluate(expression);
}
