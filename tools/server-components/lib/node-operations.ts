import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer as createHttpsServer } from "node:https";
import type { Server } from "node:https";
import { request as httpRequest } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { connect as netConnect } from "node:net";
import { join, extname } from "node:path";
import { connect as tlsConnect } from "node:tls";

import { retainedAssetPath } from "./node-deployment.ts";

/**
 * Local operational stand-ins for the persistent Node qualification
 * (tools/server-components/persistent-node.ts). Each one mirrors a shipped template in
 * tools/deploy/node/, so what the rehearsal proves is what the templates configure:
 *
 * - {@link Supervisor}: systemd's `Restart=on-failure` for `strata-node.service`.
 * - {@link TlsEdge}: the TLS-terminating reverse proxy of `Caddyfile` / `nginx.conf`.
 *
 * They are NOT the products themselves. Evidence from them is a local rehearsal; a deployed
 * target behind a real proxy is a separate, stronger level (docs/DEPLOYMENT-NODE.md).
 */

export interface SupervisorEvent {
  readonly event: "start" | "ready" | "exit" | "restart" | "stop" | "gave-up";
  readonly at: string;
  readonly pid?: number;
  readonly code?: number | null;
  readonly signal?: NodeJS.Signals | null;
  readonly ms?: number;
}

export interface SupervisorOptions {
  /** The deployment root; the process runs `<root>/current/server/index.mjs`. */
  readonly root: string;
  readonly port: number;
  /** Application configuration, as `EnvironmentFile=` would pass it. */
  readonly env: Readonly<Record<string, string>>;
  /** Restarts allowed inside {@link SupervisorOptions.windowMs} before giving up (systemd StartLimitBurst). */
  readonly burst?: number;
  readonly windowMs?: number;
  readonly restartDelayMs?: number;
}

/** A process manager with systemd's on-failure semantics, and a JSON-lines event log. */
export class Supervisor {
  readonly events: SupervisorEvent[] = [];
  private child: ChildProcess | undefined;
  private stopping = false;
  private readonly restarts: number[] = [];
  private readonly log: string[] = [];
  private readonly options: Required<SupervisorOptions>;

  constructor(options: SupervisorOptions) {
    this.options = { burst: 5, windowMs: 60_000, restartDelayMs: 250, ...options };
  }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.options.port}`;
  }

  get pid(): number | undefined {
    return this.child?.pid;
  }

  output(): string {
    return this.log.join("");
  }

  private record(event: Omit<SupervisorEvent, "at">): void {
    const entry = { ...event, at: new Date().toISOString() };

    this.events.push(entry);
    this.log.push(`${JSON.stringify({ supervisor: entry })}\n`);
  }

  private spawnOnce(): void {
    const entry = join(this.options.root, "current", "server", "index.mjs");
    const child = spawn(process.execPath, [entry], {
      env: {
        PATH: process.env["PATH"] ?? "",
        HOST: "127.0.0.1",
        PORT: String(this.options.port),
        NODE_ENV: "production",
        ...this.options.env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    this.child = child;
    child.stdout?.on("data", (chunk: Buffer) => this.log.push(chunk.toString()));
    child.stderr?.on("data", (chunk: Buffer) => this.log.push(chunk.toString()));
    this.record({ event: "start", ...(child.pid ? { pid: child.pid } : {}) });
    child.once("exit", (code, signal) => {
      this.record({ event: "exit", ...(child.pid ? { pid: child.pid } : {}), code, signal });
      if (this.child === child) this.child = undefined;
      if (!this.stopping) this.onFailure();
    });
  }

  private onFailure(): void {
    const now = Date.now();

    while (this.restarts.length > 0 && now - this.restarts[0]! > this.options.windowMs) {
      this.restarts.shift();
    }
    if (this.restarts.length >= this.options.burst) {
      this.record({ event: "gave-up" });
      return;
    }
    this.restarts.push(now);
    setTimeout(() => {
      if (this.stopping) return;
      this.record({ event: "restart" });
      this.spawnOnce();
    }, this.options.restartDelayMs);
  }

  /** Starts the current release and resolves once its application health check answers 200. */
  async start(healthPath: string, timeoutMs = 30_000): Promise<number> {
    this.stopping = false;
    const started = performance.now();

    this.spawnOnce();
    await this.ready(healthPath, timeoutMs);

    const ms = performance.now() - started;

    this.record({ event: "ready", ms, ...(this.pid ? { pid: this.pid } : {}) });
    return ms;
  }

  /** Waits for the health check of whatever process is running now (after a crash, the restarted one). */
  async ready(healthPath: string, timeoutMs = 30_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${this.baseUrl}${healthPath}`, {
          signal: AbortSignal.timeout(2_000),
        });

        await response.arrayBuffer();
        if (response.status === 200) return;
      } catch {
        // Not listening yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`no healthy process on ${this.baseUrl}${healthPath} within ${timeoutMs} ms`);
  }

  /** Graceful stop: SIGTERM, then the exit code and the time it took. */
  async stop(
    timeoutMs = 15_000,
  ): Promise<{ code: number | null; signal: string | null; ms: number }> {
    this.stopping = true;

    const child = this.child;

    if (!child || child.exitCode !== null)
      return { code: child?.exitCode ?? null, signal: null, ms: 0 };

    const started = performance.now();
    const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) =>
      child.once("exit", (code, signal) => resolve({ code, signal })),
    );

    child.kill("SIGTERM");

    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    const result = await exited;

    clearTimeout(timer);
    this.record({
      event: "stop",
      code: result.code,
      signal: result.signal as NodeJS.Signals | null,
    });
    return { ...result, ms: performance.now() - started };
  }

  /** What a deploy does after switching `current`: a graceful stop, then a start of the new target. */
  async restart(healthPath: string): Promise<number> {
    await this.stop();
    return this.start(healthPath);
  }

  /** Simulates a crash the application did not choose (OOM kill, fatal signal). */
  crash(): number | undefined {
    const pid = this.pid;

    this.child?.kill("SIGKILL");
    return pid;
  }
}

/** Resident set size and CPU share of one process, from `ps` (KiB, percent). */
export function processUsage(pid: number | undefined): {
  rssKiB: number | null;
  cpu: number | null;
} {
  if (!pid) return { rssKiB: null, cpu: null };

  const out = spawnSync("ps", ["-o", "rss=,%cpu=", "-p", String(pid)], { encoding: "utf8" });
  const [rss, cpu] = out.stdout.trim().split(/\s+/).map(Number);

  return {
    rssKiB: Number.isFinite(rss) && rss! > 0 ? rss! : null,
    cpu: Number.isFinite(cpu) ? cpu! : null,
  };
}

/** A throwaway CA-less certificate for the edge, valid for the public name and 127.0.0.1. */
export function selfSignedCertificate(
  directory: string,
  name: string,
): { key: Buffer; cert: Buffer } {
  mkdirSync(directory, { recursive: true });

  const key = join(directory, "edge.key");
  const cert = join(directory, "edge.crt");
  const result = spawnSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-days",
      "1",
      "-subj",
      `/CN=${name}`,
      "-addext",
      `subjectAltName=DNS:${name},IP:127.0.0.1`,
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { encoding: "utf8" },
  );

  if (result.status !== 0) throw new Error(`openssl failed: ${result.stderr}`);
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

export interface TlsEdgeOptions {
  /** The deployment root whose retained `assets/` the edge serves. */
  readonly root: string;
  /** Where every other request goes (the supervised process). */
  readonly upstream: () => string;
  readonly certificate: { key: Buffer; cert: Buffer };
  /**
   * `overwrite`: the shipped templates' behavior: X-Forwarded-For/-Proto/-Host are set by the proxy,
   * whatever the client sent (`Forwarded` passes through untouched, as Caddy and nginx do by default).
   * `passthrough`: a misconfigured proxy that forwards the client's X-Forwarded-* unchanged.
   */
  readonly forwarding: "overwrite" | "passthrough";
}

/**
 * A TLS-terminating reverse proxy with the routing of the shipped Caddyfile: `/assets/*` from the
 * retained directory (immutable, never from the app), everything else to the app over plain HTTP
 * with the client's Host. Absolute-form targets are reduced to origin-form, as nginx does.
 */
export class TlsEdge {
  baseUrl = "";
  port = 0;
  proxied = 0;
  assetsServed = 0;
  private server: Server | undefined;
  private readonly options: TlsEdgeOptions;

  constructor(options: TlsEdgeOptions) {
    this.options = options;
  }

  async start(): Promise<void> {
    this.server = createHttpsServer(this.options.certificate, (request, response) => {
      this.handle(request, response);
    });
    await new Promise<void>((resolve) => this.server!.listen(0, "127.0.0.1", resolve));

    const address = this.server.address();

    this.port = typeof address === "object" && address ? address.port : 0;
    this.baseUrl = `https://127.0.0.1:${this.port}`;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise<void>((resolve) =>
      this.server ? this.server.close(() => resolve()) : resolve(),
    );
  }

  private handle(request: IncomingMessage, response: ServerResponse): void {
    const raw = request.url ?? "/";
    let target: string;

    try {
      const url = new URL(raw, "http://edge.invalid");

      target = `${url.pathname}${url.search}`;
    } catch {
      response.writeHead(400).end();
      return;
    }

    const pathname = target.split("?")[0]!;

    if (pathname.startsWith("/assets/")) {
      const file = retainedAssetPath(this.options.root, pathname);

      if (!file || (request.method !== "GET" && request.method !== "HEAD")) {
        response.writeHead(file ? 405 : 404, { "content-type": "text/plain" }).end();
        return;
      }
      this.assetsServed++;
      response.writeHead(200, {
        "content-type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      });
      response.end(request.method === "HEAD" ? undefined : readFileSync(file));
      return;
    }

    const headers: Record<string, string | string[]> = {};

    for (const [name, value] of Object.entries(request.headers)) {
      if (value === undefined || HOP_BY_HOP.has(name)) continue;
      if (this.options.forwarding === "overwrite" && name.startsWith("x-forwarded-")) continue;
      headers[name] = value;
    }
    if (this.options.forwarding === "overwrite") {
      headers["x-forwarded-for"] = request.socket.remoteAddress ?? "";
      headers["x-forwarded-proto"] = "https";
      headers["x-forwarded-host"] = request.headers.host ?? "";
    }

    const upstream = new URL(this.options.upstream());

    this.proxied++;

    const forward = httpRequest(
      {
        host: upstream.hostname,
        port: upstream.port,
        method: request.method,
        path: target,
        headers,
      },
      (answer) => {
        const out: Record<string, string | string[]> = {};

        for (const [name, value] of Object.entries(answer.headers)) {
          if (value !== undefined && !HOP_BY_HOP.has(name)) out[name] = value;
        }
        response.writeHead(answer.statusCode ?? 502, out);
        answer.pipe(response);
      },
    );

    forward.on("error", () => {
      if (!response.headersSent) response.writeHead(502, { "content-type": "text/plain" });
      response.end("bad gateway");
    });
    request.pipe(forward);
  }
}

export interface RawResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/**
 * One HTTP/1.1 request written byte for byte, so the Host header, the request target (including
 * absolute-form) and forwarding headers are exactly what a hostile client could send. `tls` adds the
 * edge's certificate as the only trusted root and the SNI name.
 */
export function rawRequest(options: {
  readonly port: number;
  readonly requestLine: string;
  readonly headers: readonly (readonly [string, string])[];
  readonly body?: string;
  readonly tls?: { readonly ca: Buffer; readonly servername: string };
}): Promise<RawResponse> {
  const lines = [
    options.requestLine,
    ...options.headers.map(([name, value]) => `${name}: ${value}`),
    ...(options.body !== undefined ? [`content-length: ${Buffer.byteLength(options.body)}`] : []),
    "connection: close",
    "",
    options.body ?? "",
  ];

  return new Promise((resolve, reject) => {
    const socket = options.tls
      ? tlsConnect({
          host: "127.0.0.1",
          port: options.port,
          ca: options.tls.ca,
          servername: options.tls.servername,
        })
      : netConnect({ host: "127.0.0.1", port: options.port });
    const chunks: Buffer[] = [];

    socket.setTimeout(30_000, () => socket.destroy(new Error("raw request timed out")));
    socket.once(options.tls ? "secureConnect" : "connect", () => socket.write(lines.join("\r\n")));
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.once("error", reject);
    socket.once("end", () => {
      try {
        resolve(parseResponse(Buffer.concat(chunks)));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  });
}

/** Parses one HTTP/1.1 response, de-chunking a chunked body. */
export function parseResponse(bytes: Buffer): RawResponse {
  const split = bytes.indexOf("\r\n\r\n");

  if (split < 0) throw new Error("no complete HTTP response");

  const [statusLine, ...headerLines] = bytes.subarray(0, split).toString("latin1").split("\r\n");
  const status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(statusLine ?? "")?.[1]);
  const headers: Record<string, string> = {};

  for (const line of headerLines) {
    const colon = line.indexOf(":");

    if (colon > 0)
      headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }

  let body = bytes.subarray(split + 4);

  if (/chunked/i.test(headers["transfer-encoding"] ?? "")) {
    const parts: Buffer[] = [];
    let offset = 0;

    for (;;) {
      const end = body.indexOf("\r\n", offset);

      if (end < 0) break;

      const size = Number.parseInt(body.subarray(offset, end).toString("latin1"), 16);

      if (!Number.isFinite(size) || size === 0) break;
      parts.push(body.subarray(end + 2, end + 2 + size));
      offset = end + 2 + size + 2;
    }
    body = Buffer.concat(parts);
  }

  if (!Number.isInteger(status)) throw new Error(`not an HTTP status line: ${statusLine}`);
  return { status, headers, body: body.toString("utf8") };
}
