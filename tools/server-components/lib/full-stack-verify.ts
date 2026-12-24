import { randomUUID } from "node:crypto";
import { connect } from "node:net";
import { stripVTControlCharacters } from "node:util";

import {
  CONTROLLER_FINGERPRINT,
  EXPECTED_EVIDENCE,
  FULL_STACK_MARKERS,
  PRIVATE_CANARIES,
  PRODUCT_42,
  RENDER_FAILURE_DOCUMENT,
  RENDER_FAILURE_MODES,
  SSR_FAILURE_LOG_PREFIX,
} from "./full-stack-fixture.ts";
import { check } from "./harness.ts";
import { evaluate, openTracked } from "./package-consumer.ts";
import type { Tracked } from "./package-consumer.ts";

/**
 * The black-box verification of the full-stack consumer (controller API, native
 * route, Server Component SSR, hydrated island, document navigation). It only
 * speaks HTTP and drives Chromium, so the SAME checks qualify a local Node
 * server, local workerd and a public Cloudflare Pages URL; the runners decide
 * what the result may be called (full-stack-consumer.ts, full-stack-deployed-cloudflare.ts).
 */

const sanitize = (text: string): string => stripVTControlCharacters(text);

export const hasCanary = (text: string): string[] =>
  PRIVATE_CANARIES.filter((c) => text.includes(c));

interface ProtectedReply {
  readonly status: number;
  readonly cache: string | null;
  readonly body: string;
  readonly headers?: string;
}

/** Contract predicate is kept explicit so deliberately broken transcripts exercise it. */
export function protectedMatrixMatches(replies: readonly ProtectedReply[]): boolean {
  return (
    replies.map((reply) => reply.status).join(",") === "200,200,403,403,401,401,401,404,200" &&
    replies.every((reply) => reply.cache === "no-store") &&
    replies[0]!.body === '{"tenant":"alpha","label":"Alpha private catalog"}' &&
    replies[1]!.body === '{"tenant":"beta","label":"Beta private catalog"}' &&
    replies.every((reply) => !hasCanary(`${reply.body}\n${reply.headers ?? ""}`).length) &&
    replies
      .slice(2, 8)
      .every((reply) => !reply.body.includes("private catalog") && !hasCanary(reply.body).length)
  );
}

/**
 * Invocation-owned repository-read observation (F6, docs/archive/research/pre1-runtime-hardening.md).
 *
 * Each protected request carries a fresh `x-fixture-read-observation` UUID; the fixture reports the
 * reads made while serving THAT request on ITS OWN response as `x-fixture-read-receipt`
 * (`<id>;reads=<n>;resources=<ids>`). Nothing is read back with a second request, so the proof
 * holds when consecutive requests reach different Worker isolates. A missing receipt, a receipt for
 * another id, or a conflicting id is a failure: absence of evidence is never "zero reads".
 */
export const READ_OBSERVATION_HEADER = "x-fixture-read-observation";
export const READ_RECEIPT_HEADER = "x-fixture-read-receipt";

export interface ReadReceipt {
  readonly id: string;
  readonly resources: readonly string[];
}

/** Parses a receipt; `undefined` unless it is well formed, for `id`, consistent and conflict-free. */
export function parseReadReceipt(header: string | null, id: string): ReadReceipt | undefined {
  const match = header?.match(/^([0-9a-f-]{36});reads=(\d+);resources=([a-z,-]*)$/);
  if (!match || match[1] !== id) return undefined;
  const resources = match[3] ? match[3].split(",") : [];
  if (resources.length !== Number(match[2])) return undefined;

  return { id, resources };
}

/**
 * Every response must carry its own receipt, and the protected reads it records must be exactly the
 * expected ones: one read of the owner's resource for an authorized request, none otherwise.
 */
export function readObservationsMatch(
  observed: readonly { readonly id: string; readonly receipt: string | null }[],
  expected: readonly (readonly string[])[],
): boolean {
  return (
    observed.length === expected.length &&
    observed.every(({ id, receipt }, index) => {
      const parsed = parseReadReceipt(receipt, id);

      return !!parsed && JSON.stringify(parsed.resources) === JSON.stringify(expected[index]);
    })
  );
}

const observed = (id: string, response: Response) => ({
  id,
  receipt: response.headers.get(READ_RECEIPT_HEADER),
});

/** True when a server log exposes a render failure's private text, a stack frame or the failing URL. */
export const logLeaksRenderFailure = (log: string): boolean =>
  log.includes(FULL_STACK_MARKERS.renderFailure) ||
  log
    .split("\n")
    .some(
      (line) =>
        /^\s+at \S*RenderFailure/.test(line) ||
        (line.includes(SSR_FAILURE_LOG_PREFIX) && line.includes("render-failure/")),
    );

/**
 * The contract's failure lines written after `offset`, once their count reached `expected` (or 5 s
 * passed) plus a 500 ms quiet period, so a late duplicate line would still be counted.
 */
async function settledFailureLines(
  log: () => string,
  offset: number,
  expected: number,
): Promise<string[]> {
  const lines = () =>
    sanitize(log())
      .slice(offset)
      .split("\n")
      .filter((line) => line.includes(SSR_FAILURE_LOG_PREFIX));
  const deadline = Date.now() + 5_000;

  while (lines().length < expected && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await new Promise((resolve) => setTimeout(resolve, 500));

  return lines();
}

export interface Reply {
  readonly status: number;
  readonly headers: Headers;
  readonly body: string;
}

export async function get(url: string): Promise<Reply> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });

  return { status: response.status, headers: response.headers, body: await response.text() };
}

export const json = <T>(reply: Reply): T => JSON.parse(reply.body) as T;

/**
 * HTTP qualification of a running build (Node or workerd): controller API,
 * native Nitro route, request-scoped lifecycle and the Server Component page.
 */
export interface HttpOptions {
  /**
   * The request-scoped lifecycle probes need the fixture's `/api/lifecycle-stats`
   * counter, which is deliberately not something to depend on over a public
   * deployment (isolates are reused or replaced): local runs only.
   */
  readonly lifecycle: boolean;
  /** Server log of a local process, scanned for JIT fallbacks and errors. Absent for a remote URL. */
  readonly log?: () => string;
  /**
   * Nitro node-server only: an oversized validated body answered 413 must leave the SAME keep-alive
   * connection usable (the @strata-sc/analog 0.12.1 fix). Needs a raw local TCP socket.
   */
  readonly keepAliveAfter413?: boolean;
  /**
   * S-1 request URL integrity from the installed `@strata-sc/analog` (0.13.0 and later). The runner
   * sets it only when the installed declarations carry the contract. `rawHost` sends a malformed
   * `Host` on a raw local socket, which only a local Node server accepts.
   */
  readonly requestOrigin?: { readonly rawHost: boolean };
}

/** The fixture's `publicOrigin` (tests/full-stack-package-consumer/fixture/src/server/strata/request-origin.controller.ts). */
export const PINNED_ORIGIN = "https://consumer.strata-qualification.example";
/** `@strata-sc/analog`'s fallback when no usable origin exists (RFC 6761 `.invalid`). */
export const UNKNOWN_ORIGIN = "http://strata.invalid";

interface OriginEcho {
  readonly scope: string;
  readonly origin: string;
  readonly pathname: string;
  readonly search: string;
  readonly path: string;
  readonly query: Record<string, unknown>;
}

const FORWARDED_SPOOF = {
  "x-forwarded-host": "evil.strata-qualification.example",
  "x-forwarded-proto": "https",
  "x-forwarded-port": "8443",
  forwarded: "for=203.0.113.9;host=evil.strata-qualification.example;proto=https",
} as const;

const parseEcho = (body: string): OriginEcho | undefined => {
  try {
    return JSON.parse(body) as OriginEcho;
  } catch {
    return undefined;
  }
};

/** The body of one raw HTTP/1.1 response, de-chunked when the server chose chunked encoding. */
export function rawResponseBody(raw: string): string {
  const split = raw.indexOf("\r\n\r\n");
  if (split < 0) return "";
  const head = raw.slice(0, split).toLowerCase();
  let rest = raw.slice(split + 4);
  if (!/\r\ntransfer-encoding:\s*chunked/.test(head)) return rest;
  let body = "";
  for (;;) {
    const line = rest.indexOf("\r\n");
    const size = Number.parseInt(rest.slice(0, line), 16);
    if (line < 0 || !Number.isFinite(size) || size === 0) return body;
    body += rest.slice(line + 2, line + 2 + size);
    rest = rest.slice(line + 2 + size + 2);
  }
}

/** One raw request with a `Host` no client library would send; returns the raw response. */
function rawGet(base: URL, target: string, host: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(Number(base.port), base.hostname);
    let received = "";
    socket.on("data", (chunk: Buffer) => {
      received += chunk.toString("utf8");
    });
    socket.on("error", reject);
    socket.on("close", () => resolve(received));
    socket.write(`GET ${target} HTTP/1.1\r\nhost: ${host}\r\nconnection: close\r\n\r\n`);
    setTimeout(() => socket.destroy(), 15_000).unref();
  });
}

/**
 * S-1 (docs/archive/research/rc0-production-requalification.md): `publicOrigin` is the only trusted origin,
 * forwarded headers are never read, a missing usable origin is `strata.invalid`, and the routed path
 * and query stay authoritative. Black-box: the same checks run locally and on a public URL.
 */
export async function requestOriginSuite(
  base: string,
  label: string,
  options: { readonly rawHost: boolean },
): Promise<boolean[]> {
  const ok: boolean[] = [];
  const transport = new URL(base).origin;
  const query = "?b=2&a=one%20two&a=three";

  const pinned = await fetch(`${base}/api/request-origin/pinned/echo${query}`, {
    headers: FORWARDED_SPOOF,
    signal: AbortSignal.timeout(30_000),
  });
  const pinnedBody = await pinned.text();
  const pinnedEcho = parseEcho(pinnedBody);
  ok.push(
    check(
      `${label}: S-1 publicOrigin is request.url.origin, whatever the transport and forwarded headers say`,
      pinned.status === 200 && pinnedEcho?.origin === PINNED_ORIGIN,
      `${pinned.status} ${pinnedBody.slice(0, 300)}`,
    ),
    check(
      `${label}: S-1 the routed path and exact query string stay authoritative`,
      pinnedEcho?.pathname === "/api/request-origin/pinned/echo" &&
        pinnedEcho.search === query &&
        pinnedEcho.path === "/api/request-origin/pinned/echo",
      JSON.stringify(pinnedEcho),
    ),
  );

  const mutate = (headers: Record<string, string>) =>
    fetch(`${base}/api/request-origin/pinned/mutate`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(30_000),
    }).then(async (response) => {
      await response.arrayBuffer();
      return response.status;
    });
  const [fromPinned, fromTransport, spoofed, withoutOrigin] = await Promise.all([
    mutate({ origin: PINNED_ORIGIN }),
    mutate({ origin: transport }),
    mutate({ origin: "https://evil.strata-qualification.example", ...FORWARDED_SPOOF }),
    mutate({}),
  ]);
  ok.push(
    check(
      `${label}: S-1 a consumer same-origin guard admits only the publicOrigin (204), refuses the transport origin, a forwarded spoof and no Origin (403)`,
      fromPinned === 204 && fromTransport === 403 && spoofed === 403 && withoutOrigin === 403,
      `pinned=${fromPinned} transport=${fromTransport} spoofed=${spoofed} none=${withoutOrigin}`,
    ),
  );

  const [plain, forwarded] = await Promise.all(
    [{}, FORWARDED_SPOOF].map(async (headers) => {
      const response = await fetch(`${base}/api/request-origin/transport/echo?n=1`, {
        headers,
        signal: AbortSignal.timeout(30_000),
      });
      return { status: response.status, echo: parseEcho(await response.text()) };
    }),
  );
  ok.push(
    check(
      `${label}: S-1 without publicOrigin the origin is the one the runtime received (${transport})`,
      plain?.status === 200 && plain.echo?.origin === transport,
      JSON.stringify(plain),
    ),
    check(
      `${label}: S-1 X-Forwarded-* and Forwarded never change request.url`,
      forwarded?.status === 200 &&
        forwarded.echo?.origin === transport &&
        !JSON.stringify(forwarded.echo).includes("evil.strata-qualification.example"),
      JSON.stringify(forwarded),
    ),
  );

  if (options.rawHost) {
    const target = "/api/request-origin/transport/echo?raw=1";
    const malformed = await rawGet(new URL(base), target, "evil host!");
    const echo = parseEcho(rawResponseBody(malformed));
    const pinnedRaw = await rawGet(
      new URL(base),
      "/api/request-origin/pinned/echo?raw=1",
      "evil host!",
    );
    const pinnedRawEcho = parseEcho(rawResponseBody(pinnedRaw));
    ok.push(
      check(
        `${label}: S-1 a malformed Host leaves no usable origin, so request.url.origin is ${UNKNOWN_ORIGIN} (path and query kept)`,
        echo?.origin === UNKNOWN_ORIGIN &&
          echo.pathname === "/api/request-origin/transport/echo" &&
          echo.search === "?raw=1",
        rawResponseBody(malformed).slice(0, 300) || malformed.slice(0, 300),
      ),
      check(
        `${label}: S-1 the same malformed Host cannot displace publicOrigin`,
        pinnedRawEcho?.origin === PINNED_ORIGIN,
        rawResponseBody(pinnedRaw).slice(0, 300) || pinnedRaw.slice(0, 300),
      ),
    );
  }

  return ok;
}

/**
 * One raw keep-alive connection: a POST whose JSON body exceeds the 1 MiB validated limit, then, once
 * the 413 has arrived, a GET on the same socket. @strata-sc/analog 0.12.0 left Node's parser out of
 * step and the GET got a bare `400 Bad Request` (docs/archive/research/m3-m4-contract-stabilization.md).
 * The 15 s timer only ends a hung probe; it never decides a result.
 */
export function oversizedThenNextOnOneConnection(base: URL, tag: string): Promise<string[]> {
  const body = JSON.stringify({ n: `1${"9".repeat(1024 * 1024)}` });
  const first =
    `POST /api/strata/correlated/validated?tag=${tag} HTTP/1.1\r\nhost: ${base.host}\r\n` +
    `content-type: application/json\r\ncontent-length: ${Buffer.byteLength(body)}\r\n` +
    `connection: keep-alive\r\n\r\n${body}`;
  const second = `GET /api/products/42 HTTP/1.1\r\nhost: ${base.host}\r\nconnection: close\r\n\r\n`;

  return new Promise((resolve, reject) => {
    const socket = connect(Number(base.port), base.hostname);
    let received = "";
    let continued = false;
    socket.on("data", (chunk: Buffer) => {
      received += chunk.toString("latin1");
      if (!continued && received.includes("payload_too_large")) {
        continued = true;
        socket.write(second);
      }
    });
    socket.on("error", reject);
    socket.on("close", () =>
      resolve([...received.matchAll(/HTTP\/1\.1 (\d{3})/g)].map((match) => match[1] ?? "")),
    );
    socket.write(first);
    setTimeout(() => socket.destroy(), 15_000).unref();
  });
}

export interface HttpResult {
  /** Strata controller + native Nitro route. */
  readonly controller: boolean[];
  /** Server Component SSR page and the server log. */
  readonly serverComponents: boolean[];
}

export async function httpSuite(
  base: string,
  label: string,
  options: HttpOptions,
): Promise<HttpResult> {
  const ok: boolean[] = [];

  const product = await get(`${base}/api/products/42`);

  ok.push(
    check(
      `${label}: GET /api/products/42 → 200 JSON from the Strata controller`,
      product.status === 200 &&
        !!product.headers.get("content-type")?.includes("application/json") &&
        JSON.stringify(json(product)) === JSON.stringify(PRODUCT_42),
      `${product.status} ${product.body}`,
    ),
    check(
      `${label}: the controller really ran (catalog fingerprint header, no-store)`,
      product.headers.get("x-fullstack-catalog") === CONTROLLER_FINGERPRINT &&
        product.headers.get("cache-control") === "no-store",
      String(product.headers.get("x-fullstack-catalog")),
    ),
    check(
      `${label}: the public API JSON and headers carry no private canary`,
      hasCanary(`${product.body}${[...product.headers].join(";")}`).length === 0,
    ),
  );

  const contractError = await get(`${base}/api/application-contract/missing`);
  ok.push(
    check(
      `${label}: packed application errors produce redacted 404/no-store JSON`,
      contractError.status === 404 &&
        contractError.body === '{"error":"not_found"}' &&
        contractError.headers.get("cache-control") === "no-store" &&
        !contractError.body.includes("canary"),
      `${contractError.status} ${contractError.body}`,
    ),
  );

  const contractCreated = await fetch(`${base}/api/application-contract/created`, {
    method: "POST",
  });
  const contractCookies = contractCreated.headers.getSetCookie();
  const contractCreatedBody = await contractCreated.text();
  ok.push(
    check(
      `${label}: packed JSON helper keeps 201, consumer cache policy and separate cookies`,
      contractCreated.status === 201 &&
        contractCreatedBody === '{"id":"packed-product"}' &&
        contractCreated.headers.get("content-type") === "application/json; charset=utf-8" &&
        contractCreated.headers.get("cache-control") === "private, max-age=15" &&
        contractCookies.length === 2,
      `${contractCreated.status} ${contractCreated.headers.get("cache-control")} cookies=${contractCookies.length}`,
    ),
  );

  const contractInvalid = await fetch(`${base}/api/application-contract/invalid-state`, {
    method: "PATCH",
  });
  ok.push(
    check(
      `${label}: packed application errors support 422 without message exposure`,
      contractInvalid.status === 422 &&
        (await contractInvalid.text()) === '{"error":"invalid_product_state"}',
      `${contractInvalid.status}`,
    ),
  );

  const contractDeleted = await fetch(`${base}/api/application-contract/deleted`, {
    method: "DELETE",
  });
  ok.push(
    check(
      `${label}: packed noContent helper is an empty 204 with caller headers`,
      contractDeleted.status === 204 &&
        (await contractDeleted.text()) === "" &&
        contractDeleted.headers.get("content-type") === null &&
        contractDeleted.headers.get("x-deleted") === "packed-product",
      `${contractDeleted.status}`,
    ),
  );

  const seven = await get(`${base}/api/products/7`);

  ok.push(
    check(
      `${label}: path parameter selects the resource (/api/products/7 → unavailable)`,
      seven.status === 200 && json<{ id: string; available: boolean }>(seven).available === false,
      seven.body,
    ),
  );

  const guardCases = await Promise.all([
    fetch(`${base}/api/guarded-products`, { method: "POST" }),
    fetch(`${base}/api/guarded-products`, {
      method: "POST",
      headers: { authorization: "Bearer invalid-canary" },
    }),
    fetch(`${base}/api/guarded-products/ada-item`, {
      method: "DELETE",
      headers: { authorization: "Bearer opaque-ada" },
    }),
    fetch(`${base}/api/guarded-products/grace-item`, {
      method: "DELETE",
      headers: { authorization: "Bearer opaque-ada" },
    }),
    fetch(`${base}/api/guarded-products/public-item`),
    ...Array.from({ length: 24 }, (_, index) => {
      const kind = index % 4;
      return fetch(
        `${base}/api/guarded-products${kind === 0 ? "" : `/${kind === 3 ? "grace-item" : "ada-item"}`}`,
        {
          method: kind === 0 ? "POST" : kind === 1 || kind === 3 ? "DELETE" : "GET",
          ...(kind === 0
            ? {}
            : {
                headers: {
                  authorization: kind === 2 ? "Bearer opaque-grace" : "Bearer opaque-ada",
                },
              }),
        },
      );
    }),
  ]);
  const guardTexts = await Promise.all(guardCases.map((response) => response.text()));
  const guardStatuses = guardCases.map((response) => response.status);
  ok.push(
    check(
      `${label}: request guards return safe 401/403, allow public/owner requests, and isolate 24 overlaps`,
      guardStatuses.slice(0, 5).join(",") === "401,401,200,403,200" &&
        guardStatuses
          .slice(5)
          .every((status, index) => status === [401, 200, 200, 403][index % 4]) &&
        [0, 1, 3].every(
          (index) => guardCases[index]!.headers.get("cache-control") === "no-store",
        ) &&
        guardTexts.every((text) => !text.includes("opaque-") && !text.includes("invalid-canary")) &&
        guardTexts[0] === '{"error":"unauthorized"}' &&
        guardTexts[3] === '{"error":"forbidden"}',
      `statuses=${guardStatuses.join(",")}`,
    ),
  );

  const unknown = await get(`${base}/api/products/999`);

  ok.push(
    check(
      `${label}: unknown resource → controller-returned 404 JSON, no-store`,
      unknown.status === 404 &&
        unknown.body === '{"error":"not_found"}' &&
        unknown.headers.get("cache-control") === "no-store",
      `${unknown.status} ${unknown.body}`,
    ),
  );

  const repeated = await Promise.all([1, 2, 3].map(() => get(`${base}/api/products/42`)));

  ok.push(
    check(
      `${label}: repeated requests return the same public answer`,
      repeated.every((reply) => reply.status === 200 && reply.body === product.body),
    ),
  );

  if (options.lifecycle) {
    // Request-scoped lifecycle: a new controller instance and a cleanup per request.
    const stats = async (): Promise<{ created: number; cleaned: number }> =>
      json(await get(`${base}/api/lifecycle-stats`));
    const before = await stats();
    const sequential: { instance: number; calls: number }[] = [];

    for (let index = 0; index < 3; index++) {
      sequential.push(json(await get(`${base}/api/products/42/lifecycle`)));
    }

    const concurrent = await Promise.all(
      Array.from({ length: 8 }, () => get(`${base}/api/products/42/lifecycle`)),
    );
    const instances = [
      ...sequential,
      ...concurrent.map((reply) => json<(typeof sequential)[0]>(reply)),
    ];
    const after = await stats();

    ok.push(
      check(
        `${label}: every request has its own controller instance (calls === 1, 11 distinct instances)`,
        instances.every((i) => i.calls === 1) &&
          new Set(instances.map((i) => i.instance)).size === instances.length &&
          sequential[0]!.instance < sequential[1]!.instance &&
          sequential[1]!.instance < sequential[2]!.instance,
        JSON.stringify(instances),
      ),
      check(
        `${label}: the factory created and cleaned up exactly one controller per request (+11/+11)`,
        after.created - before.created === 11 && after.cleaned - before.cleaned === 11,
        `${JSON.stringify(before)} → ${JSON.stringify(after)}`,
      ),
    );
  }

  const native = await get(`${base}/api/native`);

  ok.push(
    check(
      `${label}: the native Nitro route still works next to the controller`,
      native.status === 200 && native.body === '{"source":"analog"}',
      native.body,
    ),
  );

  if (options.requestOrigin) {
    ok.push(...(await requestOriginSuite(base, label, options.requestOrigin)));
  }

  const controller = [...ok];

  ok.length = 0;

  // Server Component page.
  const page = await get(`${base}/products/42`);
  const html = page.body;

  ok.push(
    check(
      `${label}: GET /products/42 → 200 text/html`,
      page.status === 200 && !!page.headers.get("content-type")?.includes("text/html"),
    ),
    check(
      `${label}: the Server Component rendered on the server (title and computed tier)`,
      html.includes("<h1>Product 42</h1>") &&
        html.includes('<p id="server-tier">Tier: premium</p>'),
    ),
    check(
      `${label}: the server-only repository ran (data-evidence hashes every server-only value)`,
      html.includes(`data-evidence="${EXPECTED_EVIDENCE}"`),
      html.match(/data-evidence="[^"]*"/)?.[0] ?? "no evidence",
    ),
    check(
      `${label}: client boundary is protocol v1, ngh-annotated, props are exactly {"productId":"42"}`,
      /<product-availability data-strata-client="product-availability" data-strata-protocol="1" data-strata-props="\{&quot;productId&quot;:&quot;42&quot;\}"(?: data-strata-build="[A-Za-z0-9._:+-]+")? ngh="\d+">/.test(
        html,
      ),
      html.match(/<product-availability[^>]*>/)?.[0] ?? "no boundary",
    ),
    check(
      `${label}: the SSR document (HTML, hydration metadata, props) carries no private canary`,
      hasCanary(html).length === 0,
      hasCanary(html).join(", "),
    ),
    check(
      `${label}: SSR shows the island's initial public state`,
      html.includes("Availability: not checked") && html.includes("Refresh availability"),
    ),
  );

  const missing = await get(`${base}/products/999`);

  ok.push(
    check(
      `${label}: an unknown product renders the not-found branch, no island, no canary (status stays 200: documented soft-404)`,
      missing.status === 200 &&
        missing.body.includes('id="not-found"') &&
        !missing.body.includes("<product-availability") &&
        hasCanary(missing.body).length === 0,
    ),
  );

  const apiReadIds = Array.from({ length: 9 }, () => randomUUID());
  const apiProbe = (index: number) => ({ [READ_OBSERVATION_HEADER]: apiReadIds[index]! });
  const protectedMatrix = await Promise.all([
    fetch(`${base}/api/protected/alpha/products/alpha-product`, {
      headers: { cookie: "strata-test-credential=opaque-test-alpha", ...apiProbe(0) },
    }),
    fetch(`${base}/api/protected/beta/products/beta-product`, {
      headers: { cookie: "strata-test-credential=opaque-test-beta", ...apiProbe(1) },
    }),
    fetch(`${base}/api/protected/beta/products/beta-product`, {
      headers: { cookie: "strata-test-credential=opaque-test-alpha", ...apiProbe(2) },
    }),
    fetch(`${base}/api/protected/alpha/products/alpha-product`, {
      headers: { cookie: "strata-test-credential=opaque-test-beta", ...apiProbe(3) },
    }),
    fetch(`${base}/api/protected/alpha/products/alpha-product`, {
      headers: apiProbe(4),
    }),
    fetch(`${base}/api/protected/alpha/products/alpha-product`, {
      headers: { cookie: "strata-test-credential=invalid", ...apiProbe(5) },
    }),
    fetch(`${base}/api/protected/alpha/products/alpha-product`, {
      headers: {
        cookie: "strata-test-credential=opaque-test-alpha; strata-test-credential=opaque-test-beta",
        ...apiProbe(6),
      },
    }),
    fetch(`${base}/api/protected/alpha/products/no-such-resource`, {
      headers: { cookie: "strata-test-credential=opaque-test-alpha", ...apiProbe(7) },
    }),
    fetch(`${base}/api/protected/beta/products/beta-product`, {
      headers: { cookie: "strata-test-credential=opaque-test-beta", ...apiProbe(8) },
    }),
  ]);
  const protectedResponses = await Promise.all(
    protectedMatrix.map(async (response) => ({
      status: response.status,
      cache: response.headers.get("cache-control"),
      body: await response.text(),
      headers: JSON.stringify([...response.headers]),
    })),
  );
  const apiReads = protectedMatrix.map((response, index) => observed(apiReadIds[index]!, response));
  const expectedApiReads = [
    ["alpha-product"],
    ["beta-product"],
    [],
    [],
    [],
    [],
    [],
    [],
    ["beta-product"],
  ];
  ok.push(
    check(
      `${label}: protected controller enforces tenant ownership, rejects invalid/duplicate cookies, and returns safe 404`,
      protectedMatrixMatches(protectedResponses),
      JSON.stringify({ responses: protectedResponses }),
    ),
    check(
      `${label}: each protected API response carries its own read receipt: one owner read when authorized, none when denied`,
      readObservationsMatch(apiReads, expectedApiReads),
      JSON.stringify(apiReads),
    ),
    check(
      `${label}: negative control: verifier rejects a denied response whose receipt records a private read`,
      !readObservationsMatch(
        apiReads.map((reply, index) =>
          index === 2 ? { ...reply, receipt: `${reply.id};reads=1;resources=beta-product` } : reply,
        ),
        expectedApiReads,
      ),
    ),
    check(
      `${label}: negative control: verifier rejects an authorized 200 without a recorded read, a missing receipt and another request's receipt`,
      !readObservationsMatch(
        apiReads.map((reply, index) =>
          index === 0 ? { ...reply, receipt: `${reply.id};reads=0;resources=` } : reply,
        ),
        expectedApiReads,
      ) &&
        !readObservationsMatch(
          apiReads.map((reply, index) => (index === 3 ? { ...reply, receipt: null } : reply)),
          expectedApiReads,
        ) &&
        !readObservationsMatch(
          apiReads.map((reply, index) =>
            index === 1 ? { ...reply, receipt: apiReads[8]!.receipt } : reply,
          ),
          expectedApiReads,
        ),
    ),
    check(
      `${label}: negative control: verifier rejects a cross-tenant 200 as if the ownership check were removed`,
      !protectedMatrixMatches(
        protectedResponses.map((reply, index) =>
          index === 2
            ? { ...reply, status: 200, body: '{"tenant":"beta","label":"Beta private catalog"}' }
            : reply,
        ),
      ),
    ),
    check(
      `${label}: negative control: verifier rejects beta data substituted into alpha's response`,
      !protectedMatrixMatches(
        protectedResponses.map((reply, index) =>
          index === 0
            ? { ...reply, body: '{"tenant":"beta","label":"Beta private catalog"}' }
            : reply,
        ),
      ),
    ),
    check(
      `${label}: negative control: the leak scanner detects an injected tenant-private marker`,
      hasCanary(`<output>${FULL_STACK_MARKERS.alphaPrivate}</output>`).includes(
        FULL_STACK_MARKERS.alphaPrivate,
      ),
    ),
  );

  const ssrReadIds = Array.from({ length: 5 }, () => randomUUID());
  const ssrProbe = (index: number) => ({ [READ_OBSERVATION_HEADER]: ssrReadIds[index]! });
  // Live negative control in THIS runtime: a route that reads before denying. The verifier must
  // see the read through the receipt although status and body are a correct denial.
  const negativeId = randomUUID();
  const readBeforeDeny = await fetch(`${base}/api/negative-control/read-before-deny`, {
    headers: { [READ_OBSERVATION_HEADER]: negativeId },
  });
  const readBeforeDenyBody = await readBeforeDeny.text();
  const readBeforeDenyReceipt = observed(negativeId, readBeforeDeny);
  ok.push(
    check(
      `${label}: negative control: a 403 that read before denying is caught by its receipt, not by status or body`,
      readBeforeDeny.status === 403 &&
        readBeforeDenyBody === '{"error":"forbidden"}' &&
        !hasCanary(readBeforeDenyBody).length &&
        readObservationsMatch([readBeforeDenyReceipt], [["alpha-product"]]) &&
        !readObservationsMatch([readBeforeDenyReceipt], [[]]),
      JSON.stringify({ status: readBeforeDeny.status, ...readBeforeDenyReceipt }),
    ),
  );

  const protectedDocuments = await Promise.all([
    fetch(`${base}/protected/alpha`, {
      headers: { cookie: "strata-test-credential=opaque-test-alpha", ...ssrProbe(0) },
    }),
    fetch(`${base}/protected/beta`, {
      headers: { cookie: "strata-test-credential=opaque-test-beta", ...ssrProbe(1) },
    }),
    fetch(`${base}/protected/beta?tenant=alpha`, {
      headers: {
        cookie: "strata-test-credential=opaque-test-alpha",
        "x-tenant": "beta",
        ...ssrProbe(2),
      },
    }),
    fetch(`${base}/protected/alpha`, { headers: ssrProbe(3) }),
    fetch(`${base}/protected/unknown`, {
      headers: { cookie: "strata-test-credential=opaque-test-alpha", ...ssrProbe(4) },
    }),
  ]);
  const protectedDocs = await Promise.all(
    protectedDocuments.map(async (response) => ({
      status: response.status,
      cache: response.headers.get("cache-control"),
      body: await response.text(),
    })),
  );
  const ssrReads = protectedDocuments.map((response, index) =>
    observed(ssrReadIds[index]!, response),
  );
  ok.push(
    check(
      `${label}: protected SSR uses the same cookie policy, sets no-store, denies before rendering, and omits denied islands`,
      protectedDocs.map((r) => r.status).join(",") === "200,200,403,401,404" &&
        protectedDocs.every((r) => r.cache === "no-store") &&
        protectedDocs[0]!.body.includes("Alpha private catalog") &&
        protectedDocs[0]!.body.includes('data-tenant="alpha"') &&
        protectedDocs[0]!.body.includes("protected-tenant-island") &&
        protectedDocs[1]!.body.includes("Beta private catalog") &&
        protectedDocs[1]!.body.includes('data-tenant="beta"') &&
        !protectedDocs[2]!.body.includes("protected-tenant-island") &&
        !protectedDocs[3]!.body.includes("protected-tenant-island") &&
        protectedDocs.every((r) => !hasCanary(r.body).length),
      JSON.stringify({
        documents: protectedDocs.map(({ status, cache, body }) => ({ status, cache, body })),
      }),
    ),
    check(
      `${label}: each protected SSR document carries its own read receipt: one owner read when authorized, none when denied`,
      readObservationsMatch(ssrReads, [["alpha-product"], ["beta-product"], [], [], []]),
      JSON.stringify(ssrReads),
    ),
  );

  const overlapSsrReadIds = Array.from({ length: 24 }, () => randomUUID());
  const overlapExpectedReads = Array.from({ length: 24 }, (_, index) =>
    Math.floor(index / 2) % 4 === 0 ? [`${index % 2 === 0 ? "alpha" : "beta"}-product`] : [],
  );
  const overlapCases = Array.from({ length: 24 }, (_, index) => {
    const tenant = index % 2 === 0 ? "alpha" : "beta";
    const other = tenant === "alpha" ? "beta" : "alpha";
    const mode = Math.floor(index / 2) % 4;
    const target = mode === 1 ? other : tenant;
    const cookie =
      mode === 2
        ? ""
        : mode === 3
          ? "strata-test-credential=broken"
          : `strata-test-credential=opaque-test-${tenant}`;
    const path = `/protected/${target}`;
    return fetch(`${base}${path}?identity=${other}`, {
      headers: {
        ...(cookie ? { cookie } : {}),
        "x-tenant": other,
        [READ_OBSERVATION_HEADER]: overlapSsrReadIds[index]!,
      },
    }).then(async (response) => ({
      status: response.status,
      body: await response.text(),
      cache: response.headers.get("cache-control"),
      read: observed(overlapSsrReadIds[index]!, response),
    }));
  });
  const overlapReplies = await Promise.all(overlapCases);
  const overlapReads = overlapReplies.map((reply) => reply.read);
  const overlapApiReadIds = Array.from({ length: 24 }, () => randomUUID());
  const overlapApiCases = Array.from({ length: 24 }, (_, index) => {
    const tenant = index % 2 === 0 ? "alpha" : "beta";
    const other = tenant === "alpha" ? "beta" : "alpha";
    const mode = Math.floor(index / 2) % 4;
    const target = mode === 1 ? other : tenant;
    const cookie =
      mode === 2
        ? ""
        : mode === 3
          ? "strata-test-credential=broken"
          : `strata-test-credential=opaque-test-${tenant}`;
    return fetch(`${base}/api/protected/${target}/products/${target}-product`, {
      headers: {
        ...(cookie ? { cookie } : {}),
        [READ_OBSERVATION_HEADER]: overlapApiReadIds[index]!,
      },
    }).then(async (response) => ({
      status: response.status,
      cache: response.headers.get("cache-control"),
      body: await response.text(),
      read: observed(overlapApiReadIds[index]!, response),
    }));
  });
  const overlapApiReplies = await Promise.all(overlapApiCases);
  const overlapApiReads = overlapApiReplies.map((reply) => reply.read);
  ok.push(
    check(
      `${label}: 24 overlapping SSR requests keep request identity isolated across owners, denials and invalid credentials`,
      overlapReplies.every((reply, index) => {
        const tenant = index % 2 === 0 ? "alpha" : "beta";
        const mode = Math.floor(index / 2) % 4;
        const expected = mode === 0 ? 200 : mode === 1 ? 403 : 401;
        return (
          reply.status === expected &&
          reply.cache === "no-store" &&
          !hasCanary(reply.body).length &&
          (expected === 200
            ? reply.body.includes(`${tenant === "alpha" ? "Alpha" : "Beta"} private catalog`)
            : !reply.body.includes("protected-tenant-island"))
        );
      }),
      `statuses=${overlapReplies.map((reply) => reply.status).join(",")}`,
    ),
    check(
      `${label}: 24 overlapping SSR requests observe reads only for authorized documents, each in its own response`,
      readObservationsMatch(overlapReads, overlapExpectedReads),
      JSON.stringify(overlapReads),
    ),
    check(
      `${label}: 24 overlapping protected API requests keep authorization and read observations isolated`,
      overlapApiReplies.every((reply, index) => {
        const mode = Math.floor(index / 2) % 4;
        const expected = mode === 0 ? 200 : mode === 1 ? 403 : 401;

        return (
          reply.status === expected &&
          reply.cache === "no-store" &&
          !hasCanary(reply.body).length &&
          (expected === 200 ? reply.body.includes("private catalog") : true)
        );
      }) && readObservationsMatch(overlapApiReads, overlapExpectedReads),
      JSON.stringify({
        statuses: overlapApiReplies.map((reply) => reply.status),
        reads: overlapApiReads,
      }),
    ),
  );
  if (options.keepAliveAfter413) {
    const single = await oversizedThenNextOnOneConnection(new URL(base), "keepalive-single");
    const concurrent = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        oversizedThenNextOnOneConnection(new URL(base), `keepalive-${index}`),
      ),
    );
    ok.push(
      check(
        `${label}: after a 413 for an oversized validated body, the SAME keep-alive connection serves the next request (413, 200)`,
        single.join(",") === "413,200",
        single.join(","),
      ),
      check(
        `${label}: 8 concurrent keep-alive connections each answer 413 then 200 (no parser 400 on any socket)`,
        concurrent.every((statuses) => statuses.join(",") === "413,200"),
        concurrent.map((statuses) => statuses.join("/")).join(" "),
      ),
    );
  }

  // Unexpected SSR render failures: the opt-in contract from the INSTALLED
  // `@strata-sc/server-components/ssr` entry replaces the empty or half-rendered HTTP 200 document with a
  // generic 500 before Analog commits the response (docs/archive/research/ssr-failure-contract.md).
  const logBefore = options.log ? sanitize(options.log()) : "";
  const failureReplies = await Promise.all(
    RENDER_FAILURE_MODES.map(async (mode) => ({
      mode,
      reply: await get(`${base}/render-failure/${mode}`),
    })),
  );
  const healthyFailurePage = await get(`${base}/render-failure/none`);
  const handledFailurePage = await get(`${base}/render-failure/handled`);
  const applicationNotFound = await get(`${base}/no-such-page/${encodeURIComponent(label)}`);
  const failureLogLines = options.log
    ? await settledFailureLines(options.log, logBefore.length, RENDER_FAILURE_MODES.length)
    : [];
  ok.push(
    check(
      `${label}: unexpected render failures (${RENDER_FAILURE_MODES.join(", ")}) answer HTTP 500 no-store with only the generic document`,
      failureReplies.every(
        ({ reply }) =>
          reply.status === 500 &&
          !!reply.headers.get("content-type")?.includes("text/html") &&
          reply.headers.get("cache-control") === "no-store" &&
          reply.body === RENDER_FAILURE_DOCUMENT &&
          !hasCanary(`${reply.body}${[...reply.headers].join(";")}`).length,
      ),
      JSON.stringify(
        failureReplies.map(({ mode, reply }) => ({
          mode,
          status: reply.status,
          cache: reply.headers.get("cache-control"),
          body: reply.body.slice(0, 300),
        })),
      ),
    ),
    check(
      `${label}: no partial output survives a failure (no text rendered before the throw, no boundary, no hydration state)`,
      failureReplies.every(
        ({ reply }) =>
          !reply.body.includes("partial-before") &&
          !reply.body.includes("Render failure probe") &&
          !reply.body.includes("data-strata-") &&
          !reply.body.includes("ng-state") &&
          !reply.body.includes("ngh="),
      ),
    ),
    check(
      `${label}: a header the failed render set is not sent, and its cacheable cache-control is replaced by no-store`,
      failureReplies.some(({ mode }) => mode === "header") &&
        failureReplies.every(
          ({ reply }) =>
            reply.headers.get("x-render-private") === null &&
            reply.headers.get("cache-control") === "no-store",
        ),
      JSON.stringify(
        failureReplies
          .filter(({ mode }) => mode === "header")
          .map(({ reply }) => [...reply.headers]),
      ),
    ),
    check(
      `${label}: the same page and wrapper render a healthy document as HTTP 200`,
      healthyFailurePage.status === 200 &&
        healthyFailurePage.body.includes('id="render-healthy"') &&
        !healthyFailurePage.body.includes('id="render-failure"'),
      `${healthyFailurePage.status} ${healthyFailurePage.body.slice(0, 200)}`,
    ),
    check(
      `${label}: an error the application handles itself is not a render failure (HTTP 200, its own fallback, no private text)`,
      handledFailurePage.status === 200 &&
        handledFailurePage.body.includes("Availability is temporarily unknown") &&
        !handledFailurePage.body.includes('id="render-failure"') &&
        !hasCanary(handledFailurePage.body).length,
      `${handledFailurePage.status} ${handledFailurePage.body.slice(0, 200)}`,
    ),
    check(
      `${label}: an expected application 404 page stays an application-owned 404 through the wrapper, not a 500`,
      applicationNotFound.status === 404 &&
        applicationNotFound.body.includes('id="not-found-page"') &&
        !applicationNotFound.body.includes('id="render-failure"') &&
        applicationNotFound.headers.get("cache-control") !== "no-store",
      `${applicationNotFound.status} ${applicationNotFound.body.slice(0, 200)}`,
    ),
  );
  const failureOverlap = await Promise.all(
    Array.from({ length: 24 }, (_, index) => {
      const mode =
        index % 2 === 0 ? RENDER_FAILURE_MODES[index % RENDER_FAILURE_MODES.length]! : "none";
      return get(`${base}/render-failure/${mode}`).then((reply) => ({ mode, reply }));
    }),
  );
  const afterFailures = await get(`${base}/products/42`);
  ok.push(
    check(
      `${label}: 24 overlapping failing and healthy renders keep their own status (no failure leaks into a sibling request)`,
      failureOverlap.every(({ mode, reply }) =>
        mode === "none"
          ? reply.status === 200 && reply.body.includes('id="render-healthy"')
          : reply.status === 500 && reply.body === RENDER_FAILURE_DOCUMENT,
      ),
      failureOverlap.map(({ mode, reply }) => `${mode}:${reply.status}`).join(","),
    ),
    check(
      `${label}: the next ordinary Server Component document after the failures is HTTP 200 and complete`,
      afterFailures.status === 200 && afterFailures.body.includes("<h1>Product 42</h1>"),
      String(afterFailures.status),
    ),
  );
  if (options.log) {
    const log = sanitize(options.log());

    ok.push(
      check(
        `${label}: exactly one redacted failure line per failed request (${RENDER_FAILURE_MODES.length}), naming the class and phase only`,
        failureLogLines.length === RENDER_FAILURE_MODES.length &&
          failureLogLines.every((line) =>
            /\[strata:ssr\] unexpected render failure \([\w, ]+; (render|rejection)\); answered HTTP 500/.test(
              line,
            ),
          ) &&
          failureLogLines.some((line) => line.includes("(string; rejection)")),
        failureLogLines.join(" | ") || logBefore.slice(-300),
      ),
      check(
        `${label}: no private error text, stack or failing URL reaches the server log`,
        !logLeaksRenderFailure(log),
      ),
      check(
        `${label}: negative control — the same log and body predicates detect a private message, a stack frame or a failing URL`,
        logLeaksRenderFailure(`[strata:ssr] ${FULL_STACK_MARKERS.renderFailure}`) &&
          logLeaksRenderFailure("    at RenderFailureTemplate.explode (chunk.mjs:1:1)") &&
          logLeaksRenderFailure("[strata:ssr] GET /render-failure/template failed") &&
          hasCanary(`<p>${FULL_STACK_MARKERS.renderFailure}</p>`).includes(
            FULL_STACK_MARKERS.renderFailure,
          ),
      ),
    );
  }

  if (options.log) {
    const { log } = options;

    ok.push(
      check(
        `${label}: the server log shows no JIT fallback or dynamic-code generation error`,
        !/JIT compilation|needs to be compiled using the JIT|Code generation from strings/.test(
          sanitize(log()),
        ),
        sanitize(log()).slice(-600),
      ),
    );
  }

  return { controller, serverComponents: ok };
}

export interface BrowserResult {
  readonly ok: boolean[];
}

export const HYDRATED = "product-availability[data-strata-hydrated]";

/** Browser qualification: SSR DOM reuse, one click = one API request = one state update. */
export async function islandSuite(
  base: string,
  label: string,
  open: () => Promise<Tracked> = openTracked,
): Promise<BrowserResult> {
  const ok: boolean[] = [];
  const tracked = await open();
  const { page } = tracked;
  const bodies: { url: string; type: string; body: string }[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  page.on("response", (response) => {
    const type = response.request().resourceType();

    if (!["document", "script", "fetch", "xhr"].includes(type)) return;
    void response.text().then(
      (body) => bodies.push({ url: response.url(), type, body }),
      () => undefined,
    );
  });
  // Hold the application scripts so the SSR DOM can be tagged before hydration.
  await page.route("**/*.js", async (route) => {
    await gate;
    await route.continue();
  });

  try {
    // Module scripts are deferred, so DOMContentLoaded would wait for the held scripts.
    await page.goto(`${base}/products/42`, { waitUntil: "commit" });
    await page.waitForSelector("product-availability button", { state: "attached" });

    const before = await evaluate<{
      title: string | null;
      status: string | null;
      hydrated: boolean;
    }>(
      page,
      `(() => {
        const button = document.querySelector('product-availability button');
        const output = document.querySelector('product-availability output');
        window.__ssr = { button, output, outputText: output && output.firstChild, heading: document.querySelector('h1') };
        return {
          title: document.querySelector('h1')?.textContent ?? null,
          status: output?.textContent ?? null,
          hydrated: !!document.querySelector('product-availability[data-strata-hydrated]'),
        };
      })()`,
    );

    release();
    await page.waitForSelector(HYDRATED, { timeout: 15_000 });

    const same = await evaluate<Record<string, boolean>>(
      page,
      `(() => ({
        button: window.__ssr.button === document.querySelector('product-availability button'),
        output: window.__ssr.output === document.querySelector('product-availability output'),
        text: window.__ssr.outputText === document.querySelector('product-availability output').firstChild,
        heading: window.__ssr.heading === document.querySelector('h1'),
      }))()`,
    );
    const hydration = await evaluate<{ ngh: number; islands: number }>(
      page,
      `({ ngh: document.querySelectorAll('[ngh]').length, islands: document.querySelectorAll('[data-strata-hydrated]').length })`,
    );

    ok.push(
      check(
        `${label}: before any script the server HTML is visible with the initial state`,
        before.title === "Product 42" &&
          before.status === "Availability: not checked" &&
          !before.hydrated,
        JSON.stringify(before),
      ),
      check(
        `${label}: the island hydrates reusing the SSR nodes (heading, button, output, text node)`,
        Object.values(same).every(Boolean),
        JSON.stringify(same),
      ),
      check(
        `${label}: no leftover ngh annotation and exactly one island`,
        hydration.ngh === 0 && hydration.islands === 1,
        JSON.stringify(hydration),
      ),
    );

    // One click → exactly one API request → one state update.
    await evaluate(
      page,
      `(() => {
        window.__states = [];
        const output = document.querySelector('product-availability output');
        new MutationObserver(() => window.__states.push(output.textContent)).observe(output, { childList: true, characterData: true, subtree: true });
      })()`,
    );

    const apiRequests = (): string[] =>
      tracked.requests.filter((r) => r.url.endsWith("/api/products/42")).map((r) => r.type);
    const apiBefore = apiRequests().length;
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/products/42")),
      page.click("product-availability button"),
    ]);

    await page.waitForFunction(
      "document.querySelector('product-availability output')?.textContent === 'Availability: available'",
      undefined,
      { timeout: 10_000 },
    );
    // A short quiet period only proves nothing else follows; the facts above are event-driven.
    await new Promise((resolve) => setTimeout(resolve, 300));

    const states = await evaluate<string[]>(page, "window.__states");
    const finalPublic = (await response.json()) as typeof PRODUCT_42;

    ok.push(
      check(
        `${label}: one click sent exactly one fetch to the Strata controller and got the public JSON`,
        apiRequests().length - apiBefore === 1 &&
          response.status() === 200 &&
          JSON.stringify(finalPublic) === JSON.stringify(PRODUCT_42) &&
          response.headers()["x-fullstack-catalog"] === CONTROLLER_FINGERPRINT,
        `${apiRequests().join(",")} ${response.status()}`,
      ),
      check(
        `${label}: the response updated the Angular state exactly once ("Availability: available")`,
        states.length === 1 && states[0] === "Availability: available",
        JSON.stringify(states),
      ),
      check(
        `${label}: the SSR button and output survived the interaction`,
        await evaluate<boolean>(
          page,
          "window.__ssr.button === document.querySelector('product-availability button') && window.__ssr.output === document.querySelector('product-availability output')",
        ),
      ),
    );

    // HttpOnly synthetic credential: verify authorized SSR, island hydration and its
    // same-origin API request, then a cross-tenant document denial and healthy recovery.
    await page.context().addCookies([
      {
        name: "strata-test-credential",
        value: "opaque-test-alpha",
        url: base,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    const alphaDocument = await page.goto(`${base}/protected/alpha`, { waitUntil: "load" });
    await page.waitForSelector("protected-tenant-island[data-strata-hydrated]", {
      timeout: 15_000,
    });
    await page.click("[data-protected-island]");
    await page
      .waitForFunction(
        "document.querySelector('[data-protected-api-result]')?.textContent !== 'not loaded'",
        undefined,
        { timeout: 5_000 },
      )
      .catch(() => undefined);
    const alphaApiRequested = tracked.requests.some((request) =>
      request.url.endsWith("/api/protected/alpha/products/alpha-product"),
    );
    const alphaApiResponse = await evaluate<{ status: number; url: string; body: string }>(
      page,
      `fetch('/api/protected/alpha/products/alpha-product').then(async (response) => ({ status: response.status, url: response.url, body: await response.text() }))`,
    );
    await page.waitForFunction(
      "!!document.querySelector('[data-protected-api-result]')?.textContent",
    );
    const cookieHidden = await evaluate<boolean>(
      page,
      "!document.cookie.includes('opaque-test-alpha')",
    );
    const crossTenantApi = await evaluate<{ status: number; body: string }>(
      page,
      `fetch('/api/protected/beta/products/beta-product?tenant=alpha', { headers: { 'x-tenant': 'beta' } }).then(async (response) => ({ status: response.status, body: await response.text() }))`,
    );
    const deniedDocument = await page.goto(`${base}/protected/beta?tenant=alpha`, {
      waitUntil: "load",
    });
    const deniedMarkup = await page.locator("body").innerText();
    const deniedBoundary = await page.locator("protected-tenant-island").count();
    await page.context().addCookies([
      {
        name: "strata-test-credential",
        value: "opaque-test-beta",
        url: base,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    const betaDocument = await page.goto(`${base}/protected/beta`, { waitUntil: "load" });
    await page.waitForSelector("protected-tenant-island[data-strata-hydrated]", {
      timeout: 15_000,
    });
    await page.click("[data-protected-island]");
    await page
      .waitForFunction(
        "document.querySelector('[data-protected-api-result]')?.textContent !== 'not loaded'",
        undefined,
        { timeout: 5_000 },
      )
      .catch(() => undefined);
    const betaApiRequested = tracked.requests.some((request) =>
      request.url.endsWith("/api/protected/beta/products/beta-product"),
    );
    const betaApiResponse = await evaluate<{ status: number; url: string; body: string }>(
      page,
      `fetch('/api/protected/beta/products/beta-product').then(async (response) => ({ status: response.status, url: response.url, body: await response.text() }))`,
    );
    await page.waitForFunction(
      "!!document.querySelector('[data-protected-api-result]')?.textContent",
    );
    ok.push(
      check(
        `${label}: HttpOnly alpha credential authorizes matching SSR and hydrated API request`,
        alphaDocument?.status() === 200 &&
          alphaApiResponse.status === 200 &&
          alphaApiRequested &&
          alphaApiResponse.url.includes("/api/protected/alpha/products/alpha-product") &&
          alphaApiResponse.body.includes("Alpha private catalog") &&
          cookieHidden,
      ),
      check(
        `${label}: alpha browser cannot fetch beta API data with query or identity-header spoofing`,
        crossTenantApi.status === 403 && !crossTenantApi.body.includes("Beta private catalog"),
      ),
      check(
        `${label}: alpha credential cannot open beta SSR even with query spoofing; denied document has no protected island`,
        deniedDocument?.status() === 403 &&
          deniedBoundary === 0 &&
          deniedMarkup.includes("Access denied"),
      ),
      check(
        `${label}: beta credential recovers after denial and authorizes beta SSR and hydrated API request`,
        betaDocument?.status() === 200 &&
          betaApiResponse.status === 200 &&
          betaApiRequested &&
          betaApiResponse.body.includes("Beta private catalog"),
      ),
    );

    // Confidentiality of everything the browser received or rendered.
    const outer = await evaluate<string>(page, "document.documentElement.outerHTML");
    const received = bodies.map((entry) => `${entry.url}\n${entry.body}`).join("\n");

    ok.push(
      check(
        `${label}: no private canary in the hydrated DOM`,
        hasCanary(outer).length === 0,
        hasCanary(outer).join(", "),
      ),
      check(
        `${label}: no private canary in any document, script or API response the browser received`,
        hasCanary(received).length === 0 && bodies.length > 3,
        `${bodies.length} bodies; ${hasCanary(received).join(", ")}`,
      ),
      check(
        `${label}: the client marker was loaded; the browser received no controller/adapter code`,
        bodies.some((e) => e.type === "script" && e.body.includes(FULL_STACK_MARKERS.client)) &&
          bodies
            .filter((e) => e.type === "script")
            .every(
              (e) =>
                !e.body.includes("registerControllers") &&
                !e.body.includes("getControllerDefinition") &&
                !e.body.includes("ProductsController"),
            ),
      ),
      check(
        `${label}: no unexpected console errors (only expected 403 responses from denial controls are reported by Chromium)`,
        tracked.errors.filter(
          (entry) =>
            !/Failed to load resource: the server responded with a status of 403(?: \([^)]*\))?/.test(
              entry,
            ),
        ).length === 0,
        tracked.errors.join(" | "),
      ),
      check(
        `${label}: no failed network request while loading and using the island`,
        tracked.failedRequests.length === 0,
        tracked.failedRequests.join(" | "),
      ),
    );
    if (tracked.abortedByNavigation.length > 0) {
      console.log(
        `  info ${label}: aborted by a later document navigation (not failures): ${tracked.abortedByNavigation.join(" | ")}`,
      );
    }
  } finally {
    release();
    await tracked.close();
  }

  return { ok };
}

/** Document navigation into and out of the Server Component route. */
export async function navigationSuite(
  base: string,
  label: string,
  open: () => Promise<Tracked> = openTracked,
): Promise<boolean[]> {
  const ok: boolean[] = [];
  const tracked: Tracked = await open();
  const { page } = tracked;
  const hydrated = (): Promise<boolean> =>
    page.waitForSelector(HYDRATED, { timeout: 15_000 }).then(
      () => true,
      () => false,
    );
  const status = (): Promise<string | null> =>
    page.locator("product-availability output").textContent();
  // One NAVIGATION is one main-frame navigation chain: a server redirect hop belongs to the chain
  // that started it and is not a second document request (F9 classification). Everything else,
  // including a build-mismatch recovery reload, still counts.
  const documentRequests = (fragment: string): number =>
    tracked.requests.filter(
      (r) => r.navigation && r.mainFrame !== false && !r.redirectedFrom && r.url.includes(fragment),
    ).length;
  const navigationEvidence = async (fragment: string): Promise<string> =>
    JSON.stringify({
      navigations: tracked.requests.filter((r) => r.navigation && r.url.includes(fragment)),
      skewRecovery: await evaluate<string | null>(
        page,
        "(() => { try { return sessionStorage.getItem('strata:skew-recovery'); } catch { return 'unreadable'; } })()",
      ).catch(() => "unavailable"),
    });
  const apiCount = (): number =>
    tracked.requests.filter((r) => r.url.endsWith("/api/products/42")).length;
  const refresh = async (): Promise<string | null> => {
    const mark = apiCount();

    await page.click("product-availability button");
    await page
      .waitForFunction(
        "document.querySelector('product-availability output')?.textContent === 'Availability: available'",
        undefined,
        { timeout: 10_000 },
      )
      .catch(() => undefined);

    return apiCount() - mark === 1 ? await status() : `requests: ${apiCount() - mark}`;
  };

  try {
    // Plain-anchor document navigation.
    await page.goto(`${base}/`, { waitUntil: "load" });
    await evaluate(page, "window.__NAV_SENTINEL__ = 'home'");
    const documentsBefore = documentRequests("/products/42");

    await page.click("#to-product");
    await page.waitForURL("**/products/42");

    const direct = await hydrated();
    const sentinelAfterLink = await evaluate<string | undefined>(page, "window.__NAV_SENTINEL__");

    ok.push(
      check(
        `${label}: document link / → /products/42 is a real document request and the island hydrates`,
        direct &&
          sentinelAfterLink === undefined &&
          documentRequests("/products/42") - documentsBefore === 1,
      ),
      check(
        `${label}: the island works after the document navigation (one click, one request)`,
        (await refresh()) === "Availability: available",
      ),
    );

    // Away, Back, re-entry.
    await page.click("#to-about");
    await page.waitForURL("**/about");
    await page.goBack();
    await page.waitForURL("**/products/42");

    const reentered = await hydrated();
    const fresh = await status();

    ok.push(
      check(
        `${label}: Back re-enters the Server Component page, hydrated, from a fresh state`,
        reentered && fresh === "Availability: not checked",
        `${reentered} ${fresh}`,
      ),
      check(
        `${label}: after re-entry one click is one request and exactly one island exists`,
        (await refresh()) === "Availability: available" &&
          (await evaluate<number>(
            page,
            "document.querySelectorAll('[data-strata-hydrated]').length",
          )) === 1,
      ),
    );

    await page.goForward();
    await page.waitForURL("**/about");
    ok.push(
      check(
        `${label}: Forward reaches /about`,
        (await page.locator("main h1").textContent()) === "About",
      ),
    );

    // The opt-in package guard: an Angular Router link becomes a document request.
    await page.goto(`${base}/`, { waitUntil: "load" });
    await evaluate(page, "window.__NAV_SENTINEL__ = 'router'");
    const guardBefore = documentRequests("/products/42?ref=home");

    await page.click("#router-link");
    await page.waitForURL("**/products/42?ref=home#details");

    const guarded = await hydrated();
    const sentinelAfterGuard = await evaluate<string | undefined>(page, "window.__NAV_SENTINEL__");

    ok.push(
      check(
        `${label}: strataDocumentNavigationGuard turns a Router link into one real document request, preserving query and fragment`,
        guarded &&
          sentinelAfterGuard === undefined &&
          documentRequests("/products/42?ref=home") - guardBefore === 1 &&
          page.url().endsWith("/products/42?ref=home#details"),
        `${page.url()} ${documentRequests("/products/42?ref=home") - guardBefore} ${await navigationEvidence("/products/42?ref=home")}`,
      ),
      check(
        `${label}: the island works after the guarded navigation`,
        (await refresh()) === "Availability: available",
      ),
    );

    // StrataDocumentLink and StrataDocumentNavigator from the packed /navigation entry.
    await page.goto(`${base}/`, { waitUntil: "load" });
    await evaluate(page, "window.__NAV_SENTINEL__ = 'strata'");

    const linkHref = await page.getAttribute("#strata-link", "href");
    const linkBefore = documentRequests("/products/42?ref=link");

    await page.click("#strata-link");
    await page.waitForURL("**/products/42?ref=link#details");

    const linked = await hydrated();
    const sentinelAfterLink2 = await evaluate<string | undefined>(page, "window.__NAV_SENTINEL__");

    ok.push(
      check(
        `${label}: StrataDocumentLink renders a native href and a click is one real document request, preserving query and fragment`,
        linkHref === "/products/42?ref=link#details" &&
          linked &&
          sentinelAfterLink2 === undefined &&
          documentRequests("/products/42?ref=link") - linkBefore === 1,
        `${linkHref} ${page.url()}`,
      ),
      check(
        `${label}: the island works after StrataDocumentLink navigation`,
        (await refresh()) === "Availability: available",
      ),
    );

    await page.goto(`${base}/`, { waitUntil: "load" });
    await evaluate(page, "window.__NAV_SENTINEL__ = 'navigator'");
    const navBefore = documentRequests("/products/42?ref=nav");

    await page.click("#navigate");
    await page.waitForURL("**/products/42?ref=nav#details");

    const navigated = await hydrated();
    const sentinelAfterNavigator = await evaluate<string | undefined>(
      page,
      "window.__NAV_SENTINEL__",
    );

    ok.push(
      check(
        `${label}: StrataDocumentNavigator.navigate is one real document request, preserving query and fragment`,
        navigated &&
          sentinelAfterNavigator === undefined &&
          documentRequests("/products/42?ref=nav") - navBefore === 1,
        page.url(),
      ),
      check(
        `${label}: the island works after StrataDocumentNavigator navigation (one island)`,
        (await refresh()) === "Availability: available" &&
          (await evaluate<number>(
            page,
            "document.querySelectorAll('[data-strata-hydrated]').length",
          )) === 1,
      ),
    );

    await page.goto(`${base}/`, { waitUntil: "load" });
    await page.click("#router-link");
    await page.waitForURL("**/products/42?ref=home#details");
    await hydrated();

    await page.goBack();
    await page.waitForURL(`${base}/`);
    await page.goForward();
    ok.push(
      check(
        `${label}: Back to / and Forward return to the hydrated product page`,
        (await hydrated()) &&
          (await evaluate<number>(
            page,
            "document.querySelectorAll('[data-strata-hydrated]').length",
          )) === 1,
      ),
      check(
        `${label}: no console error/warning during navigation`,
        tracked.errors.length === 0,
        tracked.errors.join(" | "),
      ),
    );
  } finally {
    await tracked.close();
  }

  return ok;
}

/** The ordinary Angular documents next to the Server Component route. */
export async function documentsSuite(base: string, label: string): Promise<boolean[]> {
  const home = await get(`${base}/`);
  const about = await get(`${base}/about`);
  const isHtml = (reply: Reply): boolean =>
    reply.status === 200 && !!reply.headers.get("content-type")?.includes("text/html");

  return [
    check(
      `${label}: GET / → 200 text/html with the server-rendered landing page and both product links`,
      isHtml(home) &&
        home.body.includes("<h1>Full-stack consumer home</h1>") &&
        home.body.includes('id="to-product"') &&
        home.body.includes('id="router-link"') &&
        hasCanary(home.body).length === 0,
      `${home.status} ${home.body.slice(0, 200)}`,
    ),
    check(
      `${label}: GET /about → 200 text/html with the ordinary Angular About document (no island)`,
      isHtml(about) &&
        about.body.includes("<h1>About</h1>") &&
        !about.body.includes("<product-availability") &&
        hasCanary(about.body).length === 0,
      `${about.status} ${about.body.slice(0, 200)}`,
    ),
  ];
}

/** A reload of the Server Component page hydrates it again from the server HTML. */
export async function reloadSuite(
  base: string,
  label: string,
  open: () => Promise<Tracked> = openTracked,
): Promise<boolean[]> {
  const tracked = await open();
  const { page } = tracked;
  const output = "product-availability output";

  try {
    await page.goto(`${base}/products/42`, { waitUntil: "load" });
    await page.waitForSelector(HYDRATED, { timeout: 15_000 });
    await page.click("product-availability button");
    await page.waitForFunction(
      "document.querySelector('product-availability output')?.textContent === 'Availability: available'",
      undefined,
      { timeout: 10_000 },
    );
    await page.reload({ waitUntil: "load" });

    const hydrated = await page.waitForSelector(HYDRATED, { timeout: 15_000 }).then(
      () => true,
      () => false,
    );

    return [
      check(
        `${label}: refresh re-renders from the server and hydrates one fresh island ("not checked" again)`,
        hydrated &&
          (await page.locator(output).textContent()) === "Availability: not checked" &&
          (await evaluate<number>(
            page,
            "document.querySelectorAll('[data-strata-hydrated]').length",
          )) === 1,
      ),
      check(
        `${label}: no console error/warning across the refresh`,
        tracked.errors.length === 0,
        tracked.errors.join(" | "),
      ),
    ];
  } finally {
    await tracked.close();
  }
}
