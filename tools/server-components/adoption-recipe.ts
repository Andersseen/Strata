import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { chromium } from "playwright";

import { listFiles } from "../analog/lib/scan.ts";
import { run } from "../consumer/lib/exec.ts";

import { check, dirGraph, finish, repoRoot, section } from "./lib/harness.ts";
import {
  captureResponse,
  expectGraphAbsent,
  expectGraphPresent,
  expectPresent,
  expectResponseAbsent,
  headerBlock,
  scannerSelfTest,
} from "./lib/leak-scan.ts";
import type { Canary, CapturedResponse } from "./lib/leak-scan.ts";
import { isolatedEnv, startNodeServer, startWrangler } from "./lib/package-consumer.ts";
import type { RunningServer } from "./lib/package-consumer.ts";

/**
 * `pnpm test:adoption-recipe`: the application documented in docs/GETTING-STARTED.md
 * (`examples/full-stack-recipe`), copied outside the workspace, installed from the npm
 * registry with its exact versions and verified as written: types (TypeScript 6.0 and 5.9,
 * `skipLibCheck: false`), Node production, local workerd, a real browser, the SSR failure
 * contract behind a caching reverse proxy, and confidentiality of the server-only module.
 *
 * Failures and leaks are induced by overlays written into the temporary copy only; the
 * recipe itself carries no test hook. Nothing is published or deployed.
 */

const SECRET: Canary = {
  label: "RECIPE_SECRET",
  value: "STRATA_RECIPE_SECRET_CANARY_7D1A9C44E2B0",
  family: "STRATA_RECIPE_SECRET_CANARY",
};
const PRIVATE_ERROR = "RECIPE_PRIVATE_ERROR_5c1e";
const recipeDir = join(repoRoot, "examples", "full-stack-recipe");

const tmpRoot = mkdtempSync(join(tmpdir(), "strata-recipe-"));
const appDir = join(tmpRoot, "app");
writeFileSync(join(tmpRoot, "empty.npmrc"), "");
writeFileSync(join(tmpRoot, "empty-global.npmrc"), "");
const env = isolatedEnv(join(tmpRoot, "empty.npmrc"), join(tmpRoot, "empty-global.npmrc"));
const servers: RunningServer[] = [];

class Abort extends Error {}

function step(label: string, command: string, args: readonly string[], extra = {}): string {
  const result = run(command, args, { cwd: appDir, env: { ...env, ...extra } });
  const output = `${result.stdout}\n${result.stderr}`;

  if (!check(label, result.status === 0, output.slice(-3_000))) throw new Abort(label);

  return output;
}

const vite = (...args: string[]): readonly string[] => [
  join(appDir, "node_modules", "vite", "bin", "vite.js"),
  "build",
  ...args,
];

function build(label: string, extra: NodeJS.ProcessEnv = {}): void {
  rmSync(join(appDir, "dist"), { recursive: true, force: true });
  step(label, process.execPath, vite("--sourcemap", "hidden"), extra);
}

function write(path: string, content: string): void {
  mkdirSync(dirname(join(appDir, path)), { recursive: true });
  writeFileSync(join(appDir, path), content);
}

function replace(path: string, from: string, to: string): void {
  const before = readFileSync(join(appDir, path), "utf8");

  if (!before.includes(from)) throw new Abort(`overlay anchor missing in ${path}: ${from}`);
  writeFileSync(join(appDir, path), before.replace(from, to));
}

function resetSources(): void {
  for (const dir of ["src", "public"]) {
    rmSync(join(appDir, dir), { recursive: true, force: true });
    cpSync(join(recipeDir, dir), join(appDir, dir), { recursive: true });
  }
}

/** A Server Component that writes unsafe headers and then fails, behind `/boom`. */
function addFailingRoute(): void {
  write(
    "src/app/products/boom.server-component.ts",
    `import { RESPONSE } from "@analogjs/router/tokens";
import { Component, inject } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

@ServerComponent()
@Component({ selector: "boom-details", template: "<p>never rendered</p>" })
export class BoomServerComponent {
  constructor() {
    const response = inject(RESPONSE, { optional: true });
    response?.setHeader("cache-control", "public, max-age=3600");
    response?.setHeader("set-cookie", "tenant=${PRIVATE_ERROR}");
    response?.setHeader("x-tenant", "${PRIVATE_ERROR}");
    throw new TypeError("${PRIVATE_ERROR}");
  }
}
`,
  );
  write(
    "src/app/pages/boom.page.ts",
    `import { Component } from "@angular/core";

import { BoomServerComponent } from "../products/boom.server-component";

@Component({
  selector: "app-boom-page",
  imports: [BoomServerComponent],
  template: "<h1>PARTIAL_DOCUMENT_MARKER</h1><boom-details />",
})
export default class BoomPage {}
`,
  );
}

const browserGraph = (label: string) =>
  dirGraph(label, ["analog/public"], () => false, join(appDir, "dist"));

function expectFailure(label: string, response: CapturedResponse): void {
  const headers = headerBlock(response);

  check(`${label}: HTTP 500`, response.status === 500, `got ${response.status}`);
  check(`${label}: cache-control no-store`, /cache-control: no-store/i.test(headers), headers);
  check(
    `${label}: no header written by the failed render`,
    !/set-cookie|x-tenant|max-age=3600/i.test(headers),
    headers,
  );
  check(
    `${label}: no partial document, hydration state or private error`,
    !/PARTIAL_DOCUMENT_MARKER|ng-state|ngh=/.test(response.body) &&
      !`${headers}\n${response.body}`.includes(PRIVATE_ERROR),
    response.body.slice(0, 400),
  );
}

function expectHealthy(label: string, response: CapturedResponse): void {
  check(
    `${label}: HTTP 200 with the server-rendered product and island props`,
    response.status === 200 &&
      response.body.includes("Tier: premium") &&
      response.body.includes("Check availability"),
    `${response.status} ${response.body.slice(0, 400)}`,
  );
}

async function httpContract(base: string): Promise<CapturedResponse[]> {
  const api = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${base}${path}`, {
      ...init,
      signal: AbortSignal.timeout(30_000),
    });

    return {
      url: path,
      status: response.status,
      statusText: response.statusText,
      contentType: response.headers.get("content-type"),
      headers: [...response.headers.entries()],
      body: await response.text(),
    };
  };
  const post = (body: string, type = "application/json") =>
    api("/api/products/42/reservations", {
      method: "POST",
      headers: { "content-type": type },
      body,
    });

  const found = await api("/api/products/42");
  check("controller: GET answers the public product", found.body.includes('"available":true'));
  const created = await post('{"quantity":2}');
  check("validation success: 201", created.status === 201, `${created.status} ${created.body}`);
  const invalid = await post('{"quantity":0}');
  check("validation rejection: 400", invalid.status === 400, `${invalid.status} ${invalid.body}`);
  const malformed = await post("{");
  check("malformed JSON: 400", malformed.status === 400, `${malformed.status}`);
  const wrongType = await post('{"quantity":2}', "text/plain");
  check("wrong content type: 415", wrongType.status === 415, `${wrongType.status}`);
  const missing = await api("/api/products/nope");
  check("unknown product: JSON 404", missing.status === 404, `${missing.status}`);
  const health = await api("/api/health");
  check("native Nitro route is served", health.body.includes('"status":"ok"'), health.body);
  const unknown = await api("/api/unknown");
  check(
    "unknown /api path: JSON 404, not the HTML shell",
    unknown.status === 404 && (unknown.contentType ?? "").startsWith("application/json"),
    `${unknown.status} ${unknown.contentType}`,
  );
  const wrongMethod = await api("/api/health", { method: "DELETE" });
  check("native route, wrong method: 405", wrongMethod.status === 405, `${wrongMethod.status}`);

  return [found, created, invalid, malformed, wrongType, missing, health, unknown, wrongMethod];
}

/** A shared cache in front of the app: stores every response that does not say `no-store`. */
async function cachingProxy(upstream: string) {
  const cache = new Map<string, { status: number; body: string }>();
  let upstreamHits = 0;
  const server = createServer((incoming, outgoing) => {
    const key = incoming.url ?? "/";
    const stored = cache.get(key);

    if (stored) {
      outgoing.writeHead(stored.status, { "x-cache": "HIT" }).end(stored.body);
      return;
    }
    upstreamHits++;
    httpRequest(`${upstream}${key}`, { headers: { "x-forwarded-for": "10.0.0.1" } }, (response) => {
      let body = "";

      response.setEncoding("utf8");
      response.on("data", (chunk: string) => (body += chunk));
      response.on("end", () => {
        const status = response.statusCode ?? 502;

        if (!String(response.headers["cache-control"] ?? "").includes("no-store")) {
          cache.set(key, { status, body });
        }
        outgoing.writeHead(status, response.headers).end(body);
      });
    }).end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    hits: () => upstreamHits,
    close: () => server.close(),
  };
}

async function ssrFailureContract(server: RunningServer, runtime: string): Promise<void> {
  const mark = server.mark();

  expectFailure(`${runtime} failed render`, await captureResponse(`${server.baseUrl}/boom`));
  expectHealthy(
    `${runtime} request after a failure`,
    await captureResponse(`${server.baseUrl}/products/42`),
  );
  const mixed = await Promise.all(
    Array.from({ length: 24 }, (_, index) =>
      captureResponse(`${server.baseUrl}${index % 2 ? "/boom" : "/products/42"}`),
    ),
  );
  check(
    `${runtime}: 24 concurrent mixed requests stay isolated`,
    mixed.every((response, index) => response.status === (index % 2 ? 500 : 200)),
    mixed.map((response) => response.status).join(","),
  );
  const logs = server.since(mark);
  check(`${runtime}: the failure is reported`, logs.includes("[ssr] render failed"), logs);
  // Angular's own console output is not part of the contract's report line.
  check(
    `${runtime}: the report line names error classes only`,
    logs
      .split("\n")
      .filter((line) => line.includes("[ssr] render failed"))
      .every((line) => !line.includes(PRIVATE_ERROR)),
  );
}

async function browser(base: string): Promise<void> {
  const instance = await chromium.launch();

  try {
    const page = await instance.newPage();
    const apiCalls: string[] = [];
    const errors: string[] = [];

    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (request.url().includes("/api/")) apiCalls.push(request.url());
    });
    await page.goto(`${base}/`);
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === `${base}/products/42`),
      page.click("#to-product"),
    ]);
    check("browser: the product route is a document request", response.status() === 200);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Check availability" }).click();
    await page.getByText("Available", { exact: true }).waitFor({ timeout: 10_000 });
    check("browser: one interaction, one API request", apiCalls.length === 1, apiCalls.join(" "));
    await page.goBack();
    await page.getByRole("heading", { name: "Strata recipe" }).waitFor();
    await page.goForward();
    await page.getByText("Tier: premium").waitFor();
    check("browser: back and forward restore both documents, no page error", errors.length === 0);
  } finally {
    await instance.close();
  }
}

try {
  section("install the documented application from the registry");
  scannerSelfTest(SECRET);
  cpSync(recipeDir, appDir, {
    recursive: true,
    filter: (path) => !/\/(node_modules|dist|\.nitro|\.output|generated)$/.test(path),
  });
  const manifest = JSON.parse(readFileSync(join(appDir, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  check(
    "every dependency is an exact version",
    Object.values({ ...manifest.dependencies, ...manifest.devDependencies }).every((range) =>
      /^\d+\.\d+\.\d+(-rc\.\d+)?$/.test(range),
    ),
  );
  step("npm install", "npm", ["install", "--no-audit", "--no-fund"]);
  step("auxiliary tools (TypeScript 5.9.2, Wrangler)", "npm", [
    "install",
    "--no-save",
    "--no-audit",
    "--no-fund",
    "typescript59@npm:typescript@5.9.2",
    "wrangler@4.161.0",
  ]);
  for (const name of ["core", "analog", "server-components"]) {
    const dir = join(appDir, "node_modules", "@strata-sc", name);
    const installed = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
      version: string;
    };
    check(
      `@strata-sc/${name} is the published 1.0.0-rc.0`,
      installed.version === "1.0.0-rc.0" && !existsSync(join(dir, "src")),
    );
  }

  section("types: standard decorators, strict, skipLibCheck: false");
  for (const [label, compiler] of [
    ["TypeScript 6.0.3", "typescript"],
    ["TypeScript 5.9.2", "typescript59"],
  ] as const) {
    // Controllers: skipLibCheck false. Nitro plugins and routes: nitropack's own declarations
    // need skipLibCheck true (tsconfig.nitro.json).
    for (const project of ["tsconfig.server.json", "tsconfig.nitro.json"]) {
      step(`${label}, ${project}`, process.execPath, [
        join(appDir, "node_modules", compiler, "bin", "tsc"),
        "-p",
        project,
      ]);
    }
  }

  section("Node production build, as documented");
  build("vite build (node-server)");
  const clientFiles = listFiles(join(appDir, "dist", "analog", "public"));
  check(
    "browser output has JavaScript, source maps and the copied static file",
    clientFiles.some((f) => f.endsWith(".js")) &&
      clientFiles.some((f) => f.endsWith(".map")) &&
      clientFiles.includes("robots.txt"),
    clientFiles.join(" "),
  );
  expectGraphPresent(
    SECRET,
    dirGraph("the server bundle (control)", ["analog/server"], () => false, join(appDir, "dist")),
  );
  expectGraphAbsent(SECRET, browserGraph("browser JS, assets, source maps and static files"));

  const node = await startNodeServer(appDir, env);
  servers.push(node);
  const ssr = await captureResponse(`${node.baseUrl}/products/42`);
  expectHealthy("Node SSR", ssr);
  expectResponseAbsent("SSR HTML and serialized island props", SECRET, ssr);
  for (const response of await httpContract(node.baseUrl)) {
    expectResponseAbsent(`API ${response.url} ${response.status}`, SECRET, response);
  }
  await browser(node.baseUrl);
  await node.stop();

  section("SSR failure contract: Node, then behind a caching reverse proxy");
  addFailingRoute();
  build("vite build with the failing route overlay");
  const failing = await startNodeServer(appDir, env);
  servers.push(failing);
  await ssrFailureContract(failing, "Node");
  const proxy = await cachingProxy(failing.baseUrl);
  try {
    expectFailure("proxy, first failure", await captureResponse(`${proxy.url}/boom`));
    expectFailure("proxy, second failure", await captureResponse(`${proxy.url}/boom`));
    check("proxy: a failed render is never cached", proxy.hits() === 2, `${proxy.hits()} hits`);
    await captureResponse(`${proxy.url}/robots.txt`);
    await captureResponse(`${proxy.url}/robots.txt`);
    check("proxy control: a cacheable response is cached", proxy.hits() === 3, `${proxy.hits()}`);
  } finally {
    proxy.close();
  }
  await failing.stop();

  section("local workerd (Cloudflare Pages)");
  build("vite build (cloudflare-pages), with the failing route", {
    BUILD_PRESET: "cloudflare-pages",
  });
  expectGraphAbsent(
    SECRET,
    dirGraph(
      "the Pages static files",
      ["analog/public"],
      (file) => file.includes("_worker.js"),
      join(appDir, "dist"),
    ),
  );
  const worker = await startWrangler(appDir, env, "/products/42");
  servers.push(worker);
  const workerHtml = await captureResponse(`${worker.baseUrl}/products/42`);
  expectHealthy("workerd SSR", workerHtml);
  expectResponseAbsent("workerd SSR", SECRET, workerHtml);
  await httpContract(worker.baseUrl);
  await ssrFailureContract(worker, "workerd");
  await worker.stop();

  section("positive controls: deliberate synthetic leaks are detected");
  resetSources();
  replace("src/app/products/product.repository.ts", 'name: "Product 42"', "name: contract");
  replace(
    "src/app/products/product-availability.component.ts",
    'signal("Not checked")',
    `signal("${SECRET.value}")`,
  );
  replace(
    "src/server/products/products.controller.ts",
    "available: true }",
    `available: true, note: "${SECRET.value}" } as { id: string; available: boolean }`,
  );
  write("public/leak.txt", SECRET.value);
  build("vite build of the leaking copy");
  expectGraphPresent(
    SECRET,
    dirGraph(
      "browser JavaScript",
      ["analog/public"],
      (f) => !f.endsWith(".js"),
      join(appDir, "dist"),
    ),
  );
  expectGraphPresent(
    SECRET,
    dirGraph("source maps", ["analog/public"], (f) => !f.endsWith(".map"), join(appDir, "dist")),
  );
  expectGraphPresent(
    SECRET,
    dirGraph(
      "static files",
      ["analog/public"],
      (f) => f !== "analog/public/leak.txt",
      join(appDir, "dist"),
    ),
  );
  const leaking = await startNodeServer(appDir, env);
  servers.push(leaking);
  expectPresent("SSR HTML", SECRET, (await captureResponse(`${leaking.baseUrl}/products/42`)).body);
  expectPresent(
    "API response",
    SECRET,
    (await captureResponse(`${leaking.baseUrl}/api/products/42`)).body,
  );
  await leaking.stop();

  section("positive control: an island importing the server-only module fails the build");
  resetSources();
  replace(
    "src/app/products/product-availability.component.ts",
    "// The interactive island",
    'import { ProductRepository } from "./product.repository";\nexport const leaked = ProductRepository;\n\n// The interactive island',
  );
  const refused = run(process.execPath, vite(), { cwd: appDir, env });
  check(
    "the build refuses it with a [strata] diagnostic",
    refused.status !== 0 && `${refused.stdout}${refused.stderr}`.includes("[strata]"),
    `${refused.stdout}${refused.stderr}`.slice(-2_000),
  );
} catch (error) {
  if (!(error instanceof Abort)) check("run completes", false, String(error));
} finally {
  await Promise.all(servers.map((server) => server.stop()));
  rmSync(tmpRoot, { recursive: true, force: true });
}

finish("full-stack adoption recipe");
