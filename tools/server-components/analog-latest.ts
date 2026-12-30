import {
  cpSync,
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
import { REGISTRY_PACKAGES } from "../release/lib/packages.ts";

import { failingRoute } from "./lib/failing-route.ts";
import { check, dirGraph, finish, repoRoot, section } from "./lib/harness.ts";
import {
  captureResponse,
  expectGraphAbsent,
  expectGraphPresent,
  expectResponseAbsent,
  scannerSelfTest,
} from "./lib/leak-scan.ts";
import type { Canary } from "./lib/leak-scan.ts";
import {
  installedVersion,
  isolatedEnv,
  startDevServer,
  startNodeServer,
} from "./lib/package-consumer.ts";
import type { RunningServer } from "./lib/package-consumer.ts";

/**
 * `pnpm test:analog-latest`: the application `create-analog@latest` generates today (Analog 3),
 * with the packed Strata packages and the sources of `examples/full-stack-recipe` added to it.
 *
 * The other consumers pin Analog 2; this one follows the current template on purpose, so its
 * `vite.config.ts` (`analog()`, `angular()` and `nitro()`), TypeScript options and dependency ranges
 * are the ones a new user gets. An upstream release can therefore fail it without a change here.
 */

const SECRET: Canary = {
  label: "RECIPE_SECRET",
  value: "STRATA_RECIPE_SECRET_CANARY_7D1A9C44E2B0",
  family: "STRATA_RECIPE_SECRET_CANARY",
};
const PRIVATE_ERROR = "RECIPE_PRIVATE_ERROR_5c1e";
/**
 * What the recipe adds to a generated application, except its not-found page: here the router reports
 * an unknown URL for real, and the SSR failure contract must recognise it.
 */
const RECIPE_SOURCES = [
  "src/app/products",
  "src/app/pages/products.[id].page.ts",
  "src/app/app.config.server.ts",
  "src/main.server.ts",
  "src/server/products",
  "src/server/plugins",
  "src/server/routes/api/health.get.ts",
] as const;

const tmpRoot = mkdtempSync(join(tmpdir(), "strata-analog-latest-"));
const appDir = join(tmpRoot, "app");
const recipeDir = join(repoRoot, "examples", "full-stack-recipe");
writeFileSync(join(tmpRoot, "empty.npmrc"), "");
writeFileSync(join(tmpRoot, "empty-global.npmrc"), "");
const env = isolatedEnv(join(tmpRoot, "empty.npmrc"), join(tmpRoot, "empty-global.npmrc"));
const servers: RunningServer[] = [];

class Abort extends Error {}

function step(label: string, command: string, args: readonly string[], cwd = appDir): void {
  const result = run(command, args, { cwd, env });

  if (!check(label, result.status === 0, `${result.stdout}\n${result.stderr}`.slice(-3_000)))
    throw new Abort(label);
}

function edit(path: string, from: string, to: string): void {
  const before = readFileSync(join(appDir, path), "utf8");

  if (!before.includes(from)) throw new Abort(`the generated ${path} no longer contains: ${from}`);
  writeFileSync(
    join(appDir, path),
    before.replace(from, () => to),
  );
}

function build(config = "vite.config.ts") {
  rmSync(join(appDir, "dist"), { recursive: true, force: true });
  const vite = join(appDir, "node_modules", "vite", "bin", "vite.js");
  const result = run(process.execPath, [vite, "build", "--sourcemap", "hidden", "-c", config], {
    cwd: appDir,
    env,
  });
  const output = `${result.stdout}\n${result.stderr}`;

  return {
    ok: result.status === 0,
    output,
    integrity: output.match(/\[strata\] AOT integrity:[^\n]*/)?.[0] ?? "",
  };
}

async function browser(base: string): Promise<void> {
  const instance = await chromium.launch();

  try {
    const page = await instance.newPage();
    const errors: string[] = [];

    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/products/42`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Check availability" }).click();
    await page.getByText("Available", { exact: true }).waitFor({ timeout: 10_000 });
    check("browser: the island hydrates and calls the controller", true);
    check("browser: no page error", errors.length === 0, errors.join("\n"));
  } finally {
    await instance.close();
  }
}

try {
  section("create-analog@latest, plus the packed Strata packages");
  scannerSelfTest(SECRET);
  const tarballs = join(tmpRoot, "tarballs");
  mkdirSync(tarballs);
  for (const { name, dir } of REGISTRY_PACKAGES) {
    const packed = run("pnpm", ["pack", "--pack-destination", tarballs], {
      cwd: join(repoRoot, dir),
    });
    if (!check(`${name} is packed`, packed.status === 0, packed.stderr)) throw new Abort(name);
  }
  step(
    "create-analog generates the application",
    "npx",
    ["--yes", "create-analog@latest", "app", "--template", "latest", "--skipTailwind", "--skipGit"],
    tmpRoot,
  );
  step("npm install", "npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "zod@4.6.7",
    ...readdirSync(tarballs).map((file) => join(tarballs, file)),
  ]);

  const analog = installedVersion(appDir, "@analogjs/platform");
  console.log(
    ["@analogjs/platform", "@angular/core", "vite", "nitropack", "h3", "typescript"]
      .map((name) => `${name} ${installedVersion(appDir, name)}`)
      .join(", "),
  );
  check("the generated application is on Analog 3 or later", Number(analog.split(".")[0]) >= 3);

  for (const source of RECIPE_SOURCES)
    cpSync(join(recipeDir, source), join(appDir, source), { recursive: true });
  for (const [path, content] of Object.entries(failingRoute(PRIVATE_ERROR)))
    writeFileSync(join(appDir, path), content);
  const guide = readFileSync(join(repoRoot, "docs", "GETTING-STARTED.md"), "utf8");
  const documented = /^```ts\n(\/\/ vite\.config\.ts\n[\s\S]*?)^```$/m.exec(guide)?.[1];
  if (!check("the guide shows a vite.config.ts", documented !== undefined) || !documented)
    throw new Abort("guide");
  writeFileSync(join(appDir, "vite.config.ts"), documented);
  edit(
    "tsconfig.app.json",
    '"include": [',
    '"include": [\n    "src/generated/server-components/**/*.ts",',
  );

  section("development server without experimentalDecorators, as create-analog leaves it");
  const incomplete = await startDevServer(appDir, env);
  servers.push(incomplete);
  check(
    "the dev server names the line to add and the file it goes in when it starts",
    /\[strata\] tsconfig\.json [\s\S]*"experimentalDecorators": true,/.test(incomplete.output()),
    incomplete.output().slice(-1_500),
  );
  await incomplete.stop();
  // `@ServerComponent()` is an ordinary decorator that Angular leaves in its output. The dev server
  // runs that output on Node, which has no decorator syntax, so TypeScript has to compile it away.
  edit("tsconfig.json", '"strict": true,', '"strict": true,\n    "experimentalDecorators": true,');

  section("production build");
  const built = build();
  if (!check("vite build", built.ok, built.output.slice(-3_000))) throw new Abort("build");
  const dist = join(appDir, "dist");
  expectGraphPresent(
    SECRET,
    dirGraph("the server bundle (control)", ["analog/server"], () => false, dist),
  );
  expectGraphAbsent(
    SECRET,
    dirGraph("browser JS, assets and source maps", ["analog/public"], () => false, dist),
  );

  section("SSR, controllers and hydration on the production server");
  const node = await startNodeServer(appDir, env);
  servers.push(node);
  const html = await captureResponse(`${node.baseUrl}/products/42`);
  check(
    "SSR renders the Server Component and its island",
    html.status === 200 &&
      html.body.includes("Tier: premium") &&
      html.body.includes("Check availability"),
    `${html.status} ${html.body.slice(0, 400)}`,
  );
  expectResponseAbsent("SSR HTML and island props", SECRET, html);
  const product = await captureResponse(`${node.baseUrl}/api/products/42`);
  check(
    "a controller answers beside a native route",
    product.body.includes('"available":true') &&
      (await captureResponse(`${node.baseUrl}/api/health`)).body.includes('"ok"'),
    `${product.status} ${product.body}`,
  );
  const reserve = await fetch(`${node.baseUrl}/api/products/42/reservations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"quantity":0}',
  });
  check("a controller validates its body", reserve.status === 400, String(reserve.status));
  const unknown = await captureResponse(`${node.baseUrl}/products/99`);
  check(
    "a Server Component answers 404 for a product that does not exist",
    unknown.status === 404 && unknown.body.includes("Product not found"),
    `${unknown.status} ${unknown.body.slice(0, 400)}`,
  );
  const missing = await captureResponse(`${node.baseUrl}/noexiste`);
  check(
    "an unknown URL answers the failure contract's 404 when the application has no page for it",
    missing.status === 404 && missing.body.includes('id="not-found"'),
    `${missing.status} ${missing.body.slice(0, 400)}`,
  );
  const failed = await captureResponse(`${node.baseUrl}/boom`);
  check(
    "a failed render still answers a generic 500",
    failed.status === 500 && !JSON.stringify(failed).includes(PRIVATE_ERROR),
    `${failed.status} ${failed.body.slice(0, 400)}`,
  );
  await browser(node.baseUrl);
  await node.stop();

  section("development server");
  const dev = await startDevServer(appDir, env);
  servers.push(dev);
  const devHtml = await captureResponse(`${dev.baseUrl}/products/42`);
  check(
    "vite dev renders the Server Component, without that message",
    devHtml.status === 200 &&
      devHtml.body.includes("Tier: premium") &&
      !dev.output().includes("[strata] tsconfig"),
    `${devHtml.status} ${devHtml.body.slice(0, 400)}\n${dev.output().slice(-1_500)}`,
  );
  await dev.stop();

  section("the AOT integrity check still refuses what Angular did not compile");
  // A partial declaration left after the linker, which in Analog 3 is an `order: "post"` transform.
  const config = readFileSync(join(appDir, "vite.config.ts"), "utf8");
  writeFileSync(
    join(appDir, "vite.unlinked.config.ts"),
    config.replace(
      "  plugins: [",
      `  plugins: [
    {
      name: 'control-unlinked-package',
      enforce: 'post' as const,
      transform: {
        order: 'post' as const,
        handler(code: string, id: string) {
          return id.includes('/@strata-sc/server-components/dist/fesm2022/index.js')
            ? { code: code + '\\nglobalThis.__control = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "22.0.0", type: null });\\n', map: null }
            : null;
        },
      },
    },`,
    ),
  );
  const unlinked = build("vite.unlinked.config.ts");
  check(
    "an unlinked package fails the build, by name",
    !unlinked.ok &&
      unlinked.integrity.includes("node_modules/@strata-sc/server-components/") &&
      unlinked.integrity.includes("Angular linker did not process this package"),
    unlinked.integrity || unlinked.output.slice(-1_500),
  );
  edit(
    "tsconfig.app.json",
    '"include": [',
    '"exclude": ["src/app/pages/products.[[]id].page.ts", "src/app/pages/products.*.page.ts"],\n  "include": [',
  );
  const uncompiled = build();
  check(
    "a page outside Angular's program fails the build, by name",
    !uncompiled.ok &&
      uncompiled.integrity.includes("src/app/pages/products.[id].page.ts") &&
      uncompiled.integrity.includes("@Component ProductPage"),
    uncompiled.integrity || uncompiled.output.slice(-1_500),
  );
} catch (error) {
  if (!(error instanceof Abort)) check("run completes", false, String(error));
} finally {
  await Promise.all(servers.map((server) => server.stop()));
  rmSync(tmpRoot, { recursive: true, force: true });
}

finish("create-analog@latest consumer");
