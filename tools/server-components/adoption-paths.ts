import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

import { run } from "../consumer/lib/exec.ts";

import { check, finish, repoRoot, section } from "./lib/harness.ts";
import { isolatedEnv, startNodeServer } from "./lib/package-consumer.ts";
import type { RunningServer } from "./lib/package-consumer.ts";

/**
 * `pnpm test:adoption-paths`: the three ways to adopt Strata that
 * `examples/full-stack-recipe/paths/` documents (Controllers only, Server Components only, both),
 * each assembled outside the workspace from the recipe plus its overlay and installed from the
 * packed candidate tarballs, with the framework versions the external fixtures are qualified on.
 *
 * Per path: only the packages it names are installed; types; the Node production build; server
 * rendering; the HTTP surface; one real browser interaction. Nothing is published or deployed.
 * `pnpm test:adoption-recipe` remains the check of the recipe as documented, from the registry.
 */

interface PathDefinition {
  readonly packages: readonly string[];
  readonly dropDependencies: readonly string[];
  readonly remove: readonly string[];
  readonly typecheck: readonly string[];
  readonly serverOwnedMarkup: boolean;
  readonly controllers: boolean;
}

interface Manifest {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  [key: string]: unknown;
}

const STRATA = ["core", "analog", "server-components"] as const;
const recipeDir = join(repoRoot, "examples", "full-stack-recipe");
const pathsDir = join(recipeDir, "paths");
const definitions = JSON.parse(readFileSync(join(pathsDir, "paths.json"), "utf8")) as Record<
  string,
  PathDefinition
>;
/** The framework versions under qualification: the same manifest the full-stack consumer installs. */
const tuple = JSON.parse(
  readFileSync(
    join(repoRoot, "tests", "full-stack-package-consumer", "fixture", "package.json"),
    "utf8",
  ),
) as Manifest;
const tupleVersions = { ...tuple.dependencies, ...tuple.devDependencies };

const tmpRoot = mkdtempSync(join(tmpdir(), "strata-paths-"));
const tarballDir = join(tmpRoot, "tarballs");
writeFileSync(join(tmpRoot, "empty.npmrc"), "");
writeFileSync(join(tmpRoot, "empty-global.npmrc"), "");
const env = isolatedEnv(join(tmpRoot, "empty.npmrc"), join(tmpRoot, "empty-global.npmrc"));
const servers: RunningServer[] = [];

class Abort extends Error {}

function must(label: string, cwd: string, command: string, args: readonly string[]): string {
  const result = run(command, args, { cwd, env });
  const output = `${result.stdout}\n${result.stderr}`;

  if (!check(label, result.status === 0, output.slice(-3_000))) throw new Abort(label);

  return output;
}

function packCandidate(): Record<string, string> {
  const tarballs: Record<string, string> = {};

  mkdirSync(tarballDir, { recursive: true });
  for (const name of STRATA) {
    const packageDir = join(repoRoot, "packages", name);

    if (!existsSync(join(packageDir, "dist"))) {
      throw new Abort(`build the packages first (pnpm build): ${name} has no dist`);
    }
    const before = new Set(readdirSync(tarballDir));

    must(`pack @strata-sc/${name}`, packageDir, "pnpm", ["pack", "--pack-destination", tarballDir]);
    const packed = readdirSync(tarballDir).find((file) => !before.has(file));

    if (!packed) throw new Abort(`no tarball for ${name}`);
    tarballs[`@strata-sc/${name}`] = join(tarballDir, packed);
  }

  return tarballs;
}

function assemble(name: string, definition: PathDefinition, tarballs: Record<string, string>) {
  const appDir = join(tmpRoot, name);
  const overlay = join(pathsDir, name);

  cpSync(recipeDir, appDir, {
    recursive: true,
    filter: (path) => !/\/(node_modules|dist|\.nitro|\.output|generated|paths)$/.test(path),
  });
  for (const file of definition.remove) rmSync(join(appDir, file));
  if (existsSync(overlay)) cpSync(overlay, appDir, { recursive: true });

  const manifest = JSON.parse(readFileSync(join(appDir, "package.json"), "utf8")) as Manifest;

  for (const group of [manifest.dependencies, manifest.devDependencies]) {
    for (const dependency of Object.keys(group)) {
      if (definition.dropDependencies.includes(dependency)) delete group[dependency];
      else if (tarballs[dependency]) group[dependency] = `file:${tarballs[dependency]}`;
      // The recipe runs on Analog 3 and that fixture on Analog 2, with a different Vite configuration.
      else if (tupleVersions[dependency] && !dependency.startsWith("@analogjs/"))
        group[dependency] = tupleVersions[dependency];
    }
  }
  // A tarball of @strata-sc/analog depends on the exact candidate core; npm must take the
  // packed one, never a registry copy.
  manifest["overrides"] = Object.fromEntries(
    Object.entries(tarballs)
      .filter(([dependency]) => definition.packages.includes(dependency))
      .map(([dependency, tarball]) => [dependency, `file:${tarball}`]),
  );
  writeFileSync(join(appDir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  return appDir;
}

async function fetchText(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });

  return {
    status: response.status,
    type: response.headers.get("content-type") ?? "",
    body: await response.text(),
  };
}

async function verify(name: string, definition: PathDefinition, appDir: string): Promise<void> {
  const candidateVersion = (
    JSON.parse(readFileSync(join(repoRoot, "packages", "core", "package.json"), "utf8")) as {
      version: string;
    }
  ).version;

  must(`${name}: npm install`, appDir, "npm", ["install", "--no-audit", "--no-fund"]);
  for (const short of STRATA) {
    const dependency = `@strata-sc/${short}`;
    const dir = join(appDir, "node_modules", "@strata-sc", short);

    if (definition.packages.includes(dependency)) {
      const installed = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
        version: string;
      };

      check(
        `${name}: ${dependency} is the packed candidate (${candidateVersion}), not a source link`,
        installed.version === candidateVersion && !existsSync(join(dir, "src")),
        installed.version,
      );
    } else {
      check(`${name}: ${dependency} is not installed`, !existsSync(dir));
    }
  }
  check(
    `${name}: Angular is the tuple under qualification (${tupleVersions["@angular/core"] ?? "?"})`,
    (
      JSON.parse(
        readFileSync(join(appDir, "node_modules", "@angular", "core", "package.json"), "utf8"),
      ) as { version: string }
    ).version === tupleVersions["@angular/core"],
  );

  for (const project of definition.typecheck) {
    must(`${name}: tsc -p ${project}`, appDir, process.execPath, [
      join(appDir, "node_modules", "typescript", "bin", "tsc"),
      "-p",
      project,
    ]);
  }

  const built = must(`${name}: vite build (node-server)`, appDir, process.execPath, [
    join(appDir, "node_modules", "vite", "bin", "vite.js"),
    "build",
  ]);

  check(
    `${name}: the build prints no Strata warning`,
    !/\[strata[^\]]*\].*warn|SSR failure contract/i.test(built),
    built.slice(-1_500),
  );

  const server = await startNodeServer(appDir, env);

  servers.push(server);

  const page = await fetchText(`${server.baseUrl}/products/42`);

  check(`${name}: the product page is server-rendered`, page.status === 200, `${page.status}`);
  check(
    definition.serverOwnedMarkup
      ? `${name}: the document carries the Server Component's markup`
      : `${name}: the document is an ordinary Angular page, with no Server Component markup`,
    page.body.includes("Tier: premium") === definition.serverOwnedMarkup &&
      page.body.includes("Check availability"),
    page.body.slice(0, 600),
  );

  const product = await fetchText(`${server.baseUrl}/api/products/42`);

  check(
    `${name}: GET /api/products/42 answers JSON`,
    product.status === 200 && product.body.includes('"available":true'),
    `${product.status} ${product.body}`,
  );
  const health = await fetchText(`${server.baseUrl}/api/health`);

  check(`${name}: the native Nitro route answers`, health.body.includes('"status":"ok"'));

  const reservation = await fetchText(`${server.baseUrl}/api/products/42/reservations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"quantity":0}',
  });

  check(
    definition.controllers
      ? `${name}: the controller validates its input (400)`
      : // Without Strata's API boundary the answer is Analog's own (a 500 on the tuple under
        // qualification), so only "not accepted, and not a controller's answer" is asserted.
        `${name}: no controller route exists (the POST is refused by Analog itself)`,
    definition.controllers
      ? reservation.status === 400
      : reservation.status >= 404 && !reservation.body.includes("quantity"),
    `${reservation.status} ${reservation.body.slice(0, 200)}`,
  );

  const browser = await chromium.launch();

  try {
    const tab = await browser.newPage();
    const errors: string[] = [];

    tab.on("pageerror", (error) => errors.push(error.message));
    tab.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await tab.goto(`${server.baseUrl}/products/42`);
    await tab.waitForLoadState("networkidle");
    await tab.getByRole("button", { name: "Check availability" }).click();
    await tab.getByText("Available", { exact: true }).waitFor({ timeout: 10_000 });
    check(
      `${name}: the browser interaction works, with no page or console error`,
      errors.length === 0,
      errors.join("\n"),
    );
  } finally {
    await browser.close();
  }
  await server.stop();
}

try {
  section("pack the candidate");
  const tarballs = packCandidate();

  for (const [name, definition] of Object.entries(definitions)) {
    section(`path: ${name} (${definition.packages.join(", ")})`);
    try {
      await verify(name, definition, assemble(name, definition, tarballs));
    } catch (error) {
      if (!(error instanceof Abort)) throw error;
    }
  }
} catch (error) {
  if (!(error instanceof Abort)) throw error;
  check("setup", false, error.message);
} finally {
  await Promise.all(servers.map((server) => server.stop()));
  rmSync(tmpRoot, { recursive: true, force: true });
}

finish("adoption paths");
