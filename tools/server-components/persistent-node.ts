import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { Agent, request as httpsRequest } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { chromium } from "playwright";
import type { Browser, Page } from "playwright";

import { run } from "../consumer/lib/exec.ts";
import { summarizeLatency } from "../performance/lib/metrics.ts";
import type { LatencySummary, Sample } from "../performance/lib/metrics.ts";

import { servesBuild } from "./lib/deployed-upgrade.ts";
import { entryScript } from "./lib/deployment-skew.ts";
import { PRIVATE_CANARIES, SERVER_ONLY_MARKERS } from "./lib/full-stack-fixture.ts";
import { Abort, installFullStackConsumer, must } from "./lib/full-stack-install.ts";
import {
  NotAvailable,
  activeCandidate,
  frozenMode,
  installCandidate,
  registryMode,
} from "./lib/full-stack-registry-install.ts";
import {
  HYDRATED,
  READ_OBSERVATION_HEADER,
  READ_RECEIPT_HEADER,
  parseReadReceipt,
} from "./lib/full-stack-verify.ts";
import { check, failureCount, finish, repoRoot, section } from "./lib/harness.ts";
import {
  activateRelease,
  deploymentStatus,
  installRelease,
  rollbackRelease,
} from "./lib/node-deployment.ts";
import {
  Supervisor,
  TlsEdge,
  processUsage,
  rawRequest,
  selfSignedCertificate,
} from "./lib/node-operations.ts";
import type { RawResponse } from "./lib/node-operations.ts";
import { installedVersion, isolatedEnv } from "./lib/package-consumer.ts";

/**
 * `pnpm test:persistent-node` (frozen RC) / `pnpm test:persistent-node -- --external=https://host`
 *
 * The persistent Node deployment recipe of docs/DEPLOYMENT-NODE.md, exercised end to end:
 * immutable releases, retained hashed assets, a supervised long-lived process, a TLS-terminating
 * reverse proxy in front, the request-URL trust boundary behind that proxy, authorization before data
 * access, crash recovery, an upgrade and a retained-artifact rollback with browser tabs open across
 * both, and a declared workload with process measurements.
 *
 * EVIDENCE LEVEL. Locally this is a REHEARSAL on one machine: the supervisor stands in for systemd and
 * the TLS edge for Caddy/nginx (lib/node-operations.ts mirrors the shipped templates). It is not a
 * persistent deployed service and not a production reverse-proxy product, and it never supports a
 * "deployed Node" claim. `--external` runs the HTTP probes against an operator-deployed instance of
 * the same qualification fixture; that is the level a persistent deployment needs, and only on an
 * explicitly authorized target.
 *
 *   STRATA_PERSISTENT_NODE_OUT          write the JSON evidence here
 *   STRATA_PERSISTENT_NODE_ROUNDS       workload rounds (default 4)
 *   STRATA_PERSISTENT_NODE_REQUESTS     requests per round (default 600)
 *   STRATA_PERSISTENT_NODE_CONCURRENCY  in-flight requests (default 12)
 *   STRATA_PERSISTENT_NODE_OBSERVE_MINUTES / _INTERVAL_SECONDS   --external only: repeated light probes
 */

const ROUNDS = Number(process.env["STRATA_PERSISTENT_NODE_ROUNDS"] ?? 4);
const REQUESTS = Number(process.env["STRATA_PERSISTENT_NODE_REQUESTS"] ?? 600);
const CONCURRENCY = Number(process.env["STRATA_PERSISTENT_NODE_CONCURRENCY"] ?? 12);
const OUT = process.env["STRATA_PERSISTENT_NODE_OUT"];
const OBSERVE_MINUTES = Number(process.env["STRATA_PERSISTENT_NODE_OBSERVE_MINUTES"] ?? 0);
const INTERVAL_SECONDS = Number(process.env["STRATA_PERSISTENT_NODE_INTERVAL_SECONDS"] ?? 60);
/** Same bound as the Node production process: identical late rounds must not grow RSS by 25 %. */
const MAX_LATE_RSS_GROWTH_RATIO = 1.25;

/** The fixture's `publicOrigin` (tests/full-stack-package-consumer/fixture, request-origin.controller.ts). */
const PUBLIC_NAME = "consumer.strata-qualification.example";
const PUBLIC_ORIGIN = `https://${PUBLIC_NAME}`;
const HEALTH = "/api/health";
const ALPHA = "strata-test-credential=opaque-test-alpha";
const BUILD = { a: "persistent-a-2026.11.30", b: "persistent-b-2026.11.30" } as const;

const external = process.argv
  .find((arg) => arg.startsWith("--external="))
  ?.slice("--external=".length);

interface Reply {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly ms: number;
}

/** HTTPS through the edge (or an external target), keep-alive, with the edge's certificate trusted. */
function makeClient(base: string, ca: Buffer | undefined) {
  const url = new URL(base);
  const agent = new Agent({ keepAlive: true, maxSockets: CONCURRENCY * 2, ...(ca ? { ca } : {}) });
  const host = ca ? PUBLIC_NAME : url.host;

  return (
    path: string,
    options: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ): Promise<Reply> =>
    new Promise((resolve) => {
      const started = performance.now();
      const request = httpsRequest(
        {
          host: url.hostname,
          port: url.port || 443,
          path,
          method: options.method ?? "GET",
          agent,
          servername: ca ? PUBLIC_NAME : url.hostname,
          headers: { host, ...options.headers },
          timeout: 30_000,
        },
        (response) => {
          const chunks: Buffer[] = [];

          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () =>
            resolve({
              status: response.statusCode ?? 0,
              headers: Object.fromEntries(
                Object.entries(response.headers).map(([k, v]) => [k, String(v)]),
              ),
              body: Buffer.concat(chunks).toString("utf8"),
              ms: performance.now() - started,
            }),
          );
        },
      );

      request.on("error", (error) =>
        resolve({ status: 0, headers: {}, body: String(error), ms: performance.now() - started }),
      );
      request.on("timeout", () => request.destroy(new Error("timeout")));
      request.end(options.body);
    });
}

type Client = ReturnType<typeof makeClient>;

const json = (body: string): Record<string, unknown> => {
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
};

/** Request-URL trust boundary (S-1) as seen through the proxy: positive and negative controls. */
async function proxyBoundary(client: Client, label: string): Promise<boolean[]> {
  const ok: boolean[] = [];
  const pinned = (headers: Record<string, string> = {}, query = "") =>
    client(`/api/request-origin/pinned/echo${query}`, { headers });
  const base = await pinned({}, "?q=a%20b&x=1&x=2");
  const echo = json(base.body);

  ok.push(
    check(
      `${label}: publicOrigin is request.url's origin behind the proxy, path and exact query kept`,
      base.status === 200 &&
        echo["origin"] === PUBLIC_ORIGIN &&
        echo["pathname"] === "/api/request-origin/pinned/echo" &&
        echo["search"] === "?q=a%20b&x=1&x=2",
      base.body.slice(0, 200),
    ),
  );

  const spoofs: Record<string, Record<string, string>> = {
    "X-Forwarded-Host": { "x-forwarded-host": "evil.example" },
    "X-Forwarded-Proto": { "x-forwarded-proto": "http" },
    Forwarded: { forwarded: "for=203.0.113.9;host=evil.example;proto=http" },
    "X-Forwarded-Port": { "x-forwarded-port": "8443" },
    "every forwarding header at once": {
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "http",
      forwarded: "host=evil.example;proto=http",
    },
  };

  for (const [name, headers] of Object.entries(spoofs)) {
    const reply = await pinned(headers);

    ok.push(
      check(
        `${label}: a client-sent ${name} cannot choose the deployment identity`,
        reply.status === 200 && json(reply.body)["origin"] === PUBLIC_ORIGIN,
        String(json(reply.body)["origin"]),
      ),
    );
  }

  const transport = json((await client("/api/request-origin/transport/echo")).body);

  ok.push(
    check(
      `${label}: without publicOrigin the origin is the proxy's plain-HTTP hop, not the public https origin (why publicOrigin is required behind a proxy)`,
      transport["origin"] === `http://${PUBLIC_NAME}`,
      String(transport["origin"]),
    ),
  );

  const spoofedTransport = json(
    (
      await client("/api/request-origin/transport/echo", {
        headers: { "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" },
      })
    ).body,
  );

  ok.push(
    check(
      `${label}: forwarding headers never reach the transport origin either`,
      spoofedTransport["origin"] === `http://${PUBLIC_NAME}`,
      String(spoofedTransport["origin"]),
    ),
  );

  const mutate = (headers: Record<string, string>) =>
    client("/api/request-origin/pinned/mutate", { method: "POST", headers, body: "" });
  const sameOrigin = await mutate({ origin: PUBLIC_ORIGIN });
  const missing = await mutate({});
  const proxyAddress = await mutate({ origin: "https://127.0.0.1" });
  const crossSite = await mutate({
    origin: "https://evil.example",
    "x-forwarded-host": PUBLIC_NAME,
  });
  const opaque = await mutate({ origin: "null" });
  const plainHttp = await mutate({ origin: `http://${PUBLIC_NAME}` });

  ok.push(
    check(
      `${label}: positive control: a same-origin mutation from the public origin is allowed (204)`,
      sameOrigin.status === 204,
      String(sameOrigin.status),
    ),
    check(
      `${label}: missing Origin, the proxy's own address, a cross-site Origin with a spoofed X-Forwarded-Host, "null" and the plain-http origin are refused (403)`,
      [missing, proxyAddress, crossSite, opaque, plainHttp].every((r) => r.status === 403),
      [missing, proxyAddress, crossSite, opaque, plainHttp].map((r) => r.status).join(","),
    ),
  );

  return ok;
}

/** Authorization before protected data access, observed through the fixture's read receipts. */
async function authorization(client: Client, label: string): Promise<boolean[]> {
  const probe = async (path: string, cookie?: string) => {
    const id = randomUUID();
    const reply = await client(path, {
      headers: { [READ_OBSERVATION_HEADER]: id, ...(cookie ? { cookie } : {}) },
    });

    return { reply, receipt: parseReadReceipt(reply.headers[READ_RECEIPT_HEADER] ?? null, id) };
  };
  const api = "/api/protected/alpha/products/alpha-product";
  const allowed = await probe(api, ALPHA);
  const unauthenticated = await probe(api);
  const crossTenant = await probe("/api/protected/beta/products/beta-product", ALPHA);
  const forged = await probe(api, "strata-test-credential=invalid");
  const ssrAllowed = await probe("/protected/alpha", ALPHA);
  const ssrDenied = await probe("/protected/alpha");
  const ssrCross = await probe("/protected/beta?tenant=alpha", ALPHA);
  const denied = [unauthenticated, crossTenant, forged, ssrDenied, ssrCross];

  return [
    check(
      `${label}: unauthenticated (401), cross-tenant (403) and forged-credential requests are refused`,
      unauthenticated.reply.status === 401 &&
        crossTenant.reply.status === 403 &&
        [401, 403].includes(forged.reply.status) &&
        ssrDenied.reply.status === 401 &&
        ssrCross.reply.status === 403,
      denied.map((d) => d.reply.status).join(","),
    ),
    check(
      `${label}: every refusal happened before any protected read (receipt: 0 reads)`,
      denied.every((d) => d.receipt !== undefined && d.receipt.resources.length === 0),
      denied.map((d) => d.reply.headers[READ_RECEIPT_HEADER] ?? "no receipt").join(" | "),
    ),
    check(
      `${label}: the authorized tenant reads only its own resource`,
      allowed.reply.status === 200 &&
        ssrAllowed.reply.status === 200 &&
        !allowed.reply.body.includes("beta") &&
        (allowed.receipt?.resources.length ?? 0) > 0 &&
        allowed.receipt!.resources.every((r) => r.startsWith("alpha")),
      allowed.reply.headers[READ_RECEIPT_HEADER] ?? "no receipt",
    ),
    check(
      `${label}: protected responses cannot be stored by a shared cache (no-store / private)`,
      [allowed, ssrAllowed, ...denied].every((d) =>
        /no-store|private/.test(d.reply.headers["cache-control"] ?? ""),
      ),
      [allowed, ssrAllowed, ...denied].map((d) => d.reply.headers["cache-control"]).join(" | "),
    ),
  ];
}

async function ssrFailure(client: Client, label: string): Promise<boolean> {
  const reply = await client("/render-failure/template");

  return check(
    `${label}: an SSR render failure answers the /ssr contract's generic 500, with no partial render`,
    reply.status === 500 &&
      reply.body.includes('id="render-failure"') &&
      !reply.body.includes("partial-before") &&
      /no-store/.test(reply.headers["cache-control"] ?? ""),
    `${reply.status} ${reply.headers["cache-control"] ?? ""}`,
  );
}

interface Traffic {
  readonly name: string;
  readonly path: string;
  readonly cookie?: string;
  readonly valid: (reply: Reply) => boolean;
}

/** The declared workload: one of each request class, interleaved. Controlled load, not real use. */
const WORKLOAD: readonly Traffic[] = [
  {
    name: "ssr",
    path: "/products/42",
    valid: (r) => r.status === 200 && r.body.includes("data-strata-"),
  },
  {
    name: "controller",
    path: "/api/products/42",
    valid: (r) => r.status === 200 && r.body.includes('"id"'),
  },
  {
    name: "protected",
    path: "/api/protected/alpha/products/alpha-product",
    cookie: ALPHA,
    valid: (r) => r.status === 200 && !r.body.includes("beta"),
  },
  {
    name: "cross-tenant",
    path: "/api/protected/beta/products/beta-product",
    cookie: ALPHA,
    valid: (r) => r.status === 403,
  },
  {
    name: "unauthenticated",
    path: "/api/protected/alpha/products/alpha-product",
    valid: (r) => r.status === 401,
  },
  { name: "ssr-failure", path: "/render-failure/template", valid: (r) => r.status === 500 },
  { name: "asset-miss", path: "/assets/no-such-file.js", valid: (r) => r.status === 404 },
];

interface Round {
  readonly round: number;
  readonly wallMs: number;
  readonly requests: number;
  readonly statuses: Readonly<Record<string, number>>;
  readonly invalid: readonly string[];
  readonly rssKiB: number | null;
  readonly cpu: number | null;
  readonly latency: Readonly<Record<string, LatencySummary>>;
}

async function workload(
  client: Client,
  round: number,
  requests: number,
  pid: () => number | undefined,
): Promise<Round> {
  const samples = new Map<string, Sample[]>(WORKLOAD.map(({ name }) => [name, []]));
  const statuses: Record<string, number> = {};
  const invalid = new Set<string>();
  const started = performance.now();
  let next = 0;

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < requests) {
        const traffic = WORKLOAD[next++ % WORKLOAD.length]!;
        const reply = await client(traffic.path, {
          headers: traffic.cookie ? { cookie: traffic.cookie } : {},
        });
        const valid = traffic.valid(reply);

        statuses[reply.status] = (statuses[reply.status] ?? 0) + 1;
        samples.get(traffic.name)!.push({ ms: reply.ms, status: reply.status, valid });
        if (!valid) invalid.add(`${traffic.name}: HTTP ${reply.status}`);
      }
    }),
  );

  const usage = processUsage(pid());

  return {
    round,
    wallMs: performance.now() - started,
    requests,
    statuses,
    invalid: [...invalid],
    ...usage,
    latency: Object.fromEntries(
      [...samples].map(([name, values]) => [name, summarizeLatency(values)]),
    ),
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();

    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;

      server.close(() => resolve(port));
    });
  });
}

function writeEvidence(evidence: unknown): void {
  console.log(`\nevidence: ${JSON.stringify(evidence).slice(0, 2_000)}`);
  if (OUT) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, `${JSON.stringify(evidence, null, 2)}\n`);
    console.log(`evidence written to ${OUT}`);
  }
}

// ---------------------------------------------------------------------------------------------------
// --external: probes against an operator-deployed instance of the qualification fixture
// ---------------------------------------------------------------------------------------------------

async function externalRun(target: string): Promise<void> {
  const url = new URL(target);

  if (url.protocol !== "https:" || url.pathname !== "/" || url.search !== "") {
    console.error("--external needs an https origin such as https://node.example.com");
    process.exit(2);
  }

  const client = makeClient(url.origin, undefined);
  const expectedBuild = process.env["STRATA_PERSISTENT_NODE_BUILD_ID"];

  section(`EXTERNAL TARGET ${url.origin}: operator-deployed qualification fixture`);
  console.log(
    `The fixture's publicOrigin is ${PUBLIC_ORIGIN}; the target must be deployed with that origin configured, or the request-URL checks below fail by design.`,
  );

  const health = await client(HEALTH);
  const page = await client("/products/42");

  check("the application health check answers 200", health.status === 200, String(health.status));
  if (expectedBuild) {
    check(`the target serves build ${expectedBuild}`, servesBuild(page.body, expectedBuild));
  }
  await proxyBoundary(client, "external");
  await authorization(client, "external");
  await ssrFailure(client, "external");

  const rounds = [await workload(client, 1, Math.min(REQUESTS, 200), () => undefined)];

  check(
    "the sampled workload answered correctly",
    rounds[0]!.invalid.length === 0,
    rounds[0]!.invalid.join("; "),
  );

  const observations: { at: string; status: number; ms: number; build: string | null }[] = [];
  const until = Date.now() + OBSERVE_MINUTES * 60_000;

  if (OBSERVE_MINUTES > 0)
    section(`Observation: ${OBSERVE_MINUTES} min, one probe every ${INTERVAL_SECONDS} s`);
  while (OBSERVE_MINUTES > 0 && Date.now() < until) {
    const reply = await client("/products/42");

    observations.push({
      at: new Date().toISOString(),
      status: reply.status,
      ms: reply.ms,
      build: /data-strata-build="([^"]*)"/.exec(reply.body)?.[1] ?? null,
    });
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_SECONDS * 1_000));
  }
  if (observations.length > 0) {
    check(
      `every observation in the interval answered 200 (${observations.length} probes)`,
      observations.every((o) => o.status === 200),
    );
  }

  writeEvidence({
    kind: "EXTERNAL TARGET (operator-deployed; persistence and proxy are the operator's)",
    target: url.origin,
    source: run("git", ["rev-parse", "HEAD"], { cwd: repoRoot }).stdout.trim(),
    expectedBuild: expectedBuild ?? null,
    rounds,
    observations,
    failures: failureCount(),
  });
  finish(`Persistent Node: external target ${url.origin}`);
}

// ---------------------------------------------------------------------------------------------------
// Local rehearsal
// ---------------------------------------------------------------------------------------------------

async function openTab(browser: Browser, base: string) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const state = { navigations: 0, errors: [] as string[], failedAssets: [] as string[] };

  // Document loads only: \`framenavigated\` also fires for the router's same-document replaceState.
  page.on("load", () => state.navigations++);
  page.on("pageerror", (error) => state.errors.push(String(error)));
  page.on("response", (response) => {
    if (response.url().includes("/assets/") && response.status() >= 400) {
      state.failedAssets.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.goto(`${base}/products/42`, { waitUntil: "load" });
  await page.waitForSelector(HYDRATED, { timeout: 15_000 });

  return { page, state };
}

/** One click on the island = one controller request answered by whatever server is live now. */
async function islandRoundTrip(page: Page): Promise<{ status: number; text: string }> {
  const response = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/products/42", {
    timeout: 15_000,
  });

  await page.click("product-availability button[data-product-id]");

  const answered = await response;

  await page.waitForFunction(
    `document.querySelector("product-availability output")?.textContent !== "Availability: not checked"`,
    undefined,
    { timeout: 15_000 },
  );

  return {
    status: answered.status(),
    text: (await page.textContent("product-availability output")) ?? "",
  };
}

const buildStamp = (page: Page): Promise<string | null> =>
  page.evaluate<string | null>(
    `document.querySelector("[data-strata-build]")?.getAttribute("data-strata-build") ?? null`,
  );

async function localRun(): Promise<void> {
  const tmpRoot = mkdtempSync(join(tmpdir(), "strata-persistent-node-"));
  const consumerDir = join(tmpRoot, "consumer");
  const deployRoot = join(tmpRoot, "srv", "app");
  const emptyNpmrc = join(tmpRoot, "empty.npmrc");
  const emptyGlobalNpmrc = join(tmpRoot, "empty-global.npmrc");
  const env = isolatedEnv(emptyNpmrc, emptyGlobalNpmrc);
  const time = <T>(_label: string, work: () => T): T => work();
  const candidateKind = frozenMode() ? "frozen" : registryMode() ? "registry" : "source-packed";
  let supervisor: Supervisor | undefined;
  const edges: TlsEdge[] = [];
  let browser: Browser | undefined;
  let notAvailable = false;

  try {
    writeFileSync(emptyNpmrc, "");
    writeFileSync(emptyGlobalNpmrc, "");

    const fixtureOrigin = readFileSync(
      join(
        repoRoot,
        "tests/full-stack-package-consumer/fixture/src/server/strata/request-origin.controller.ts",
      ),
      "utf8",
    );

    check(
      `the qualification fixture's publicOrigin is ${PUBLIC_ORIGIN}`,
      fixtureOrigin.includes(`PINNED_ORIGIN = "${PUBLIC_ORIGIN}"`),
    );

    const tool = installCandidate({ tmpRoot, consumerDir, env, time }, installFullStackConsumer);
    const versions = Object.fromEntries(
      ["@strata-sc/core", "@strata-sc/analog", "@strata-sc/server-components"].map((name) => [
        name,
        installedVersion(consumerDir, name),
      ]),
    );
    const tuple = Object.entries(versions)
      .map(([name, version]) => `${name}@${version}`)
      .join(" ");

    section(`Immutable releases of the ${candidateKind} candidate (${tuple})`);

    const release = (buildId: string) => {
      rmSync(join(consumerDir, "dist"), { recursive: true, force: true });
      must(
        run(
          process.execPath,
          [join(consumerDir, "node_modules", "vite", "bin", "vite.js"), "build"],
          {
            cwd: consumerDir,
            env: { ...env, STRATA_BUILD_ID: buildId },
          },
        ),
        `vite build (${buildId})`,
      );
      return installRelease(deployRoot, join(consumerDir, "dist", "analog"), buildId, {
        tuple,
        candidate: activeCandidate()?.record.id ?? candidateKind,
      });
    };
    const recordA = release(BUILD.a);
    const recordB = release(BUILD.b);
    const assetsOf = (id: string) =>
      readdirSync(join(deployRoot, "releases", id, "public", "assets"));
    const onlyA = assetsOf(BUILD.a).filter((file) => !assetsOf(BUILD.b).includes(file));

    check(
      "two releases of one source have distinct identities and distinct entry assets",
      recordA.treeSha256 !== recordB.treeSha256 && onlyA.length > 0,
      `${onlyA.length} asset(s) only in ${BUILD.a}`,
    );
    check(
      "the retained asset directory holds every hashed asset of both releases",
      [...assetsOf(BUILD.a), ...assetsOf(BUILD.b)].every((file) =>
        existsSync(join(deployRoot, "assets", file)),
      ),
    );

    section("Supervised process behind a TLS-terminating proxy");

    activateRelease(deployRoot, BUILD.a);

    const port = await freePort();

    supervisor = new Supervisor({ root: deployRoot, port, env: {} });

    const coldStartMs = await supervisor.start(HEALTH);
    const certificate = selfSignedCertificate(join(tmpRoot, "tls"), PUBLIC_NAME);
    const edge = new TlsEdge({
      root: deployRoot,
      upstream: () => supervisor!.baseUrl,
      certificate,
      forwarding: "overwrite",
    });

    await edge.start();
    edges.push(edge);

    const client = makeClient(edge.baseUrl, certificate.cert);
    const firstPage = await client("/products/42");
    const health = await client(HEALTH);
    const startUsage = processUsage(supervisor.pid);

    console.log(
      `cold start to healthy: ${coldStartMs.toFixed(0)} ms; first SSR through TLS: ${firstPage.ms.toFixed(0)} ms; RSS ${startUsage.rssKiB} KiB`,
    );
    check("the application health check answers 200 through TLS", health.status === 200);
    check(
      `the proxy serves deployment identity ${BUILD.a}`,
      firstPage.status === 200 && servesBuild(firstPage.body, BUILD.a),
    );

    section(
      "Reverse proxy: request URL trust boundary (overwriting proxy, as the templates configure)",
    );
    await proxyBoundary(client, "proxy");

    section("Reverse proxy: a misconfigured proxy that passes the client's X-Forwarded-* through");

    const passthrough = new TlsEdge({
      root: deployRoot,
      upstream: () => supervisor!.baseUrl,
      certificate,
      forwarding: "passthrough",
    });

    await passthrough.start();
    edges.push(passthrough);
    await proxyBoundary(makeClient(passthrough.baseUrl, certificate.cert), "passthrough proxy");

    section("Request targets and Host that a proxy would normalize, sent straight to the process");

    const direct = (requestLine: string, host: string): Promise<RawResponse> =>
      rawRequest({ port, requestLine, headers: [["host", host]] });
    const absolutePinned = await direct(
      "GET http://evil.example/api/request-origin/pinned/echo?x=1 HTTP/1.1",
      PUBLIC_NAME,
    );
    const absoluteTransport = await direct(
      "GET https://evil.example/api/request-origin/transport/echo?x=1 HTTP/1.1",
      "app.internal:8080",
    );
    const malformedHost = await direct(
      "GET /api/request-origin/transport/echo HTTP/1.1",
      "evil.example/@x",
    );
    const malformedPinned = await direct(
      "GET /api/request-origin/pinned/echo HTTP/1.1",
      "evil.example/@x",
    );
    const viaTls = await rawRequest({
      port: edge.port,
      requestLine: "GET http://evil.example/api/request-origin/pinned/echo?y=2 HTTP/1.1",
      headers: [["host", PUBLIC_NAME]],
      tls: { ca: certificate.cert, servername: PUBLIC_NAME },
    });

    // Nitro/H3's router matches the raw target, so an absolute-form request is refused (404) before
    // any handler, Strata's included. A proxy reduces it to origin-form (checked below, through TLS).
    const refusedOrOrigin = (reply: RawResponse, origin: string): boolean =>
      reply.status === 404 ||
      (json(reply.body)["origin"] === origin &&
        json(reply.body)["pathname"] !== undefined &&
        json(reply.body)["search"] === "?x=1");

    check(
      "absolute-form target straight to the process: refused by the router before any handler, or answered with publicOrigin and the exact path/query",
      refusedOrOrigin(absolutePinned, PUBLIC_ORIGIN),
      `${absolutePinned.status}`,
    );
    check(
      "absolute-form target without publicOrigin: refused before any handler, or the origin is the Host header's, never the target's",
      refusedOrOrigin(absoluteTransport, "http://app.internal:8080"),
      `${absoluteTransport.status}`,
    );
    check(
      "malformed Host: refused by Node, or answered with the reserved http://strata.invalid origin",
      malformedHost.status === 400 ||
        json(malformedHost.body)["origin"] === "http://strata.invalid",
      `${malformedHost.status} ${malformedHost.body.slice(0, 120)}`,
    );
    check(
      "malformed Host never displaces publicOrigin",
      malformedPinned.status === 400 || json(malformedPinned.body)["origin"] === PUBLIC_ORIGIN,
      `${malformedPinned.status}`,
    );
    check(
      "absolute-form target through TLS: reduced to origin-form, identity unchanged",
      json(viaTls.body)["origin"] === PUBLIC_ORIGIN && json(viaTls.body)["search"] === "?y=2",
      viaTls.body.slice(0, 200),
    );

    section("Authorization, cache isolation and SSR failure through the proxy");
    await authorization(client, "proxy");
    await ssrFailure(client, "proxy");

    section("Browser assets as served by the proxy");

    const servedAssets = await Promise.all(
      readdirSync(join(deployRoot, "assets")).map(async (file) => ({
        file,
        reply: await client(`/assets/${file}`),
      })),
    );
    const leaking = servedAssets.filter(({ reply }) =>
      PRIVATE_CANARIES.some((canary) => reply.body.includes(canary)),
    );

    check(
      `every retained asset (${servedAssets.length}) is served immutable and carries no server-only marker or private canary`,
      servedAssets.every(
        ({ reply }) =>
          reply.status === 200 && /immutable/.test(reply.headers["cache-control"] ?? ""),
      ) && leaking.length === 0,
      leaking.map(({ file }) => file).join(", "),
    );
    check(
      "positive control: the server release does contain the server-only markers the scan looks for",
      SERVER_ONLY_MARKERS.some((marker) =>
        readdirSync(join(deployRoot, "releases", BUILD.a, "server"), { recursive: true })
          .map(String)
          .filter((file) => file.endsWith(".mjs"))
          .some((file) =>
            readFileSync(join(deployRoot, "releases", BUILD.a, "server", file), "utf8").includes(
              marker,
            ),
          ),
      ),
    );

    section("Crash and recovery (supervisor restarts the process, as systemd Restart=on-failure)");

    const crashedPid = supervisor.crash();
    const crashStarted = performance.now();

    await new Promise((resolve) => setTimeout(resolve, 50));
    await supervisor.ready(HEALTH, 20_000);

    const recoveryMs = performance.now() - crashStarted;
    const afterCrash = await client("/products/42");

    check(
      `a killed process is restarted and healthy again (${recoveryMs.toFixed(0)} ms), with a new pid and the same release`,
      supervisor.pid !== undefined &&
        supervisor.pid !== crashedPid &&
        servesBuild(afterCrash.body, BUILD.a) &&
        supervisor.events.some((e) => e.event === "exit" && e.signal === "SIGKILL") &&
        supervisor.events.some((e) => e.event === "restart"),
    );
    await authorization(client, "after restart");

    section(`Upgrade ${BUILD.a} → ${BUILD.b} with a browser tab open`);
    browser = await chromium.launch();

    const tabA = await openTab(browser, edge.baseUrl);
    const stampA = await buildStamp(tabA.page);
    const entryA = entryScript(firstPage.body);

    check(`the open tab hydrated release ${BUILD.a}`, stampA === BUILD.a, String(stampA));
    activateRelease(deployRoot, BUILD.b);

    const upgradeMs = await supervisor.restart(HEALTH);
    const pageB = await client("/products/42");

    check(
      `after the switch and a graceful restart (${upgradeMs.toFixed(0)} ms) new documents are ${BUILD.b}`,
      servesBuild(pageB.body, BUILD.b),
    );

    const oldClient = await islandRoundTrip(tabA.page);

    check(
      "old client / new server: the open tab's island request is answered by the new release",
      oldClient.status === 200 && oldClient.text !== "Availability: not checked",
      `${oldClient.status} ${oldClient.text}`,
    );

    const historical = await Promise.all(
      onlyA.map(async (file) => ({
        edge: (await client(`/assets/${file}`)).status,
        app: (await fetch(`${supervisor!.baseUrl}/assets/${file}`)).status,
      })),
    );

    check(
      `historical assets: all ${onlyA.length} assets that exist only in ${BUILD.a} are still served by the proxy`,
      historical.every((h) => h.edge === 200),
    );
    check(
      "positive control (finding R-1): the new process itself no longer serves them; the retained directory does",
      historical.every((h) => h.app === 404),
      historical.map((h) => h.app).join(","),
    );
    check(
      `the old entry script ${entryA ?? "?"} still loads through the proxy`,
      !!entryA && (await client(entryA)).status === 200,
    );

    const tabB = await openTab(browser, edge.baseUrl);

    check(`a new tab hydrates release ${BUILD.b}`, (await buildStamp(tabB.page)) === BUILD.b);

    section(`Rollback to the retained ${BUILD.a} with the ${BUILD.b} tab open`);

    const rolled = rollbackRelease(deployRoot);
    const rollbackMs = await supervisor.restart(HEALTH);
    const pageRolled = await client("/products/42");

    check(
      `rollback makes ${BUILD.a} current again and keeps ${BUILD.b} as the retained target (${rollbackMs.toFixed(0)} ms)`,
      rolled.current === BUILD.a &&
        rolled.previous === BUILD.b &&
        servesBuild(pageRolled.body, BUILD.a),
      JSON.stringify(rolled),
    );

    const newClient = await islandRoundTrip(tabB.page);

    check(
      "new client / old server: the newer tab's island request is answered by the rolled-back release",
      newClient.status === 200 && newClient.text !== "Availability: not checked",
      `${newClient.status} ${newClient.text}`,
    );
    await authorization(client, "after rollback");
    check(
      "no reload loop and no unexpected reload: each tab loaded its document exactly once across both deployments",
      tabA.state.navigations === 1 && tabB.state.navigations === 1,
      `a=${tabA.state.navigations} b=${tabB.state.navigations}`,
    );
    check(
      "no page error and no failed asset in either tab across both deployments",
      [
        ...tabA.state.errors,
        ...tabB.state.errors,
        ...tabA.state.failedAssets,
        ...tabB.state.failedAssets,
      ].length === 0,
      [
        ...tabA.state.errors,
        ...tabA.state.failedAssets,
        ...tabB.state.errors,
        ...tabB.state.failedAssets,
      ].join("; "),
    );
    const control = await openTab(browser, edge.baseUrl);

    await control.page.reload({ waitUntil: "load" });
    check(
      "positive control: the same detector counts a real reload",
      control.state.navigations === 2,
      String(control.state.navigations),
    );
    await browser.close();
    browser = undefined;

    section(
      `Declared workload through TLS: ${ROUNDS} rounds × ${REQUESTS} requests, ${CONCURRENCY} in flight (controlled load, not real use)`,
    );

    const rounds: Round[] = [];

    for (let round = 1; round <= ROUNDS; round++) {
      const result = await workload(client, round, REQUESTS, () => supervisor?.pid);

      rounds.push(result);
      console.log(
        `round ${round}: ${result.wallMs.toFixed(0)} ms, ${((REQUESTS / result.wallMs) * 1000).toFixed(0)} req/s, RSS ${result.rssKiB} KiB, CPU ${result.cpu} %, ssr p95 ${result.latency["ssr"]!.p95?.toFixed(1)} ms, api p95 ${result.latency["controller"]!.p95?.toFixed(1)} ms`,
      );
      check(
        `round ${round}: every response was correct for its own request`,
        result.invalid.length === 0,
        result.invalid.join("; "),
      );
    }

    const rss = rounds.map((r) => r.rssKiB);
    const [middle, last] = [rss[Math.floor(rss.length / 2)], rss.at(-1)];

    if (middle && last) {
      check(
        `RSS growth is bounded across identical late rounds (${middle} → ${last} KiB)`,
        last / middle < MAX_LATE_RSS_GROWTH_RATIO,
      );
    }

    section("Logs and graceful stop");

    const log = supervisor.output();

    check(
      "the process log carries no credential, private canary or stack of a private error",
      !/opaque-test-(alpha|beta)/.test(log) &&
        !PRIVATE_CANARIES.some((canary) => log.includes(canary)),
    );
    check(
      "the supervisor's diagnostics are structured JSON lines",
      log
        .split("\n")
        .filter((line) => line.startsWith('{"supervisor"'))
        .every((line) => {
          try {
            return typeof JSON.parse(line) === "object";
          } catch {
            return false;
          }
        }),
    );

    const stopped = await supervisor.stop();

    check(
      `SIGTERM stops the process cleanly (${stopped.ms.toFixed(0)} ms, code ${stopped.code})`,
      stopped.code === 0 || stopped.signal === "SIGTERM",
      JSON.stringify(stopped),
    );
    check(
      "a requested stop is not restarted",
      await new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(supervisor!.events.at(-1)?.event === "stop"), 1_000),
      ),
    );
    supervisor = undefined;

    writeEvidence({
      kind: "LOCAL PERSISTENT-NODE REHEARSAL (supervisor and TLS edge stand in for systemd and Caddy/nginx; not a deployed service)",
      candidate: candidateKind,
      frozenId: activeCandidate()?.record.id ?? null,
      source: run("git", ["rev-parse", "HEAD"], { cwd: repoRoot }).stdout.trim(),
      versions,
      tuple: tool.tuple,
      runtime: {
        node: process.version,
        platform: `${process.platform}-${process.arch}`,
        hosted: process.env["GITHUB_ACTIONS"] === "true",
      },
      releases: { a: recordA, b: recordB, status: deploymentStatus(deployRoot) },
      startup: { coldStartMs, firstSsrMs: firstPage.ms, ...startUsage },
      lifecycle: { recoveryMs, upgradeMs, rollbackMs, stopMs: stopped.ms },
      proxy: { proxied: edge.proxied, assetsServed: edge.assetsServed },
      workload: {
        rounds: ROUNDS,
        requests: REQUESTS,
        concurrency: CONCURRENCY,
        classes: WORKLOAD.map((w) => w.name),
      },
      rounds,
      failures: failureCount(),
    });
  } catch (error) {
    if (error instanceof NotAvailable) notAvailable = true;
    else {
      check(
        "the qualification ran to completion",
        false,
        error instanceof Abort
          ? error.message
          : error instanceof Error
            ? (error.stack ?? error.message)
            : String(error),
      );
    }
  } finally {
    await browser?.close().catch(() => undefined);
    for (const edge of edges) await edge.stop().catch(() => undefined);
    await supervisor?.stop().catch(() => undefined);
    rmSync(tmpRoot, { recursive: true, force: true });
  }

  if (notAvailable) {
    console.log("\nNOT AVAILABLE: a selected version is not on npm. Nothing was substituted.");
    process.exit(3);
  }
  finish(`Persistent Node rehearsal (${candidateKind})`);
}

if (external) await externalRun(external);
else await localRun();
