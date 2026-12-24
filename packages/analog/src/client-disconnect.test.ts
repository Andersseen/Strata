import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";

import { Controller, Get, Post } from "@strata-sc/core";
import { createApp, createRouter, eventHandler, toNodeListener } from "h3";
import { afterEach, describe, expect, it } from "vitest";

import { registerControllers } from "./register-controllers.js";
import { streamResponse } from "./stream-lifecycle.js";
import type { StrataAnalogGuard, StrataAnalogRequest } from "./types.js";

/**
 * What a client disconnect does to a controller invocation, on a real `node:http` server with H3
 * v1's `toNodeListener` (what Nitro's node-server preset mounts) and raw sockets.
 *
 * Strata exposes no cancellation signal (docs/CONTROLLER-CONTRACTS.md). These tests pin both
 * halves of that decision:
 *
 * - the contract: a disconnect during a guard, the factory or the handler does not cancel, skip or
 *   repeat anything. Every stage runs to completion, cleanups run exactly once and last registered
 *   first, Strata leaves no listener behind, and the server keeps answering. The one thing a
 *   disconnect ends is a `streamResponse()` body, whose producer stops at its next `yield`;
 * - the evidence behind it (docs/archive/research/rc1-final-product-stabilization.md): of the events Node
 *   offers, only `res` closing before it finished identifies a disconnect. The request's own
 *   `close` also fires when a body was simply read to its end, so it cannot be the signal.
 */

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const STAGE = 60;

let trace: string[] = [];
/** Requests whose `req` emitted `close` while the response had not finished. */
let requestClosedEarly: string[] = [];
/** Requests whose `res` closed before it finished: Node's own account of a disconnect. */
let responseAborted: string[] = [];
let listeners: { request: number; response: number; socket: number }[] = [];
let server: Server | undefined;

const guard: StrataAnalogGuard = async ({ request, onCleanup }) => {
  const id = String(request.query["id"] ?? "?");

  trace.push(`${id}:guard:start`);
  onCleanup(() => void trace.push(`${id}:cleanup:guard`));
  await sleep(STAGE);
  trace.push(`${id}:guard:end`);

  return { allow: true };
};

@Controller("/work")
class WorkController {
  @Get("/slow")
  @Post("/slow")
  async slow(request: StrataAnalogRequest) {
    const id = String(request.query["id"] ?? "?");

    if (request.method === "POST") await request.readText();
    trace.push(`${id}:handler:start`);
    await sleep(STAGE);
    trace.push(`${id}:handler:end`);

    return { id };
  }

  @Get("/stream")
  stream(request: StrataAnalogRequest) {
    const id = String(request.query["id"] ?? "?");

    return streamResponse(
      (async function* () {
        try {
          for (let index = 0; index < 6; index++) {
            await sleep(STAGE / 2);
            yield `chunk ${String(index)}\n`;
          }
          trace.push(`${id}:stream:complete`);
        } finally {
          trace.push(`${id}:stream:finally`);
        }
      })(),
    );
  }
}

const count = (emitter: IncomingMessage | ServerResponse | IncomingMessage["socket"]): number =>
  emitter.eventNames().reduce((total, name) => total + emitter.listenerCount(name), 0);

async function listen(): Promise<number> {
  const app = createApp();
  const router = createRouter({ preemptive: true });

  app.use(
    eventHandler((event) => {
      const { req, res } = event.node;
      const id = new URL(req.url ?? "/", "http://localhost").searchParams.get("id") ?? "?";
      // Measured before any Strata code has seen the request.
      const before = { request: count(req), response: count(res), socket: count(req.socket) };

      req.on("close", () => {
        if (!res.writableFinished) requestClosedEarly.push(id);
      });
      res.on("close", () => {
        if (!res.writableFinished) responseAborted.push(id);
        // The two observers above are this test's; anything beyond them would be a leak.
        listeners.push({
          request: count(req) - before.request - 1,
          response: count(res) - before.response - 1,
          socket: count(req.socket) - before.socket,
        });
      });
    }),
  );
  app.use(
    "/native",
    eventHandler(async () => {
      await sleep(STAGE * 3);

      return { native: true };
    }),
  );
  app.use(router.handler);
  registerControllers(router, [WorkController], {
    guards: [guard],
    controllerFactory: async (Class, { request, onCleanup }) => {
      const id = String(request.query["id"] ?? "?");

      trace.push(`${id}:factory:start`);
      onCleanup(() => void trace.push(`${id}:cleanup:factory`));
      await sleep(STAGE);
      trace.push(`${id}:factory:end`);

      return new Class();
    },
  });
  server = createServer(toNodeListener(app));
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));

  return (server.address() as AddressInfo).port;
}

/** Sends `text` on a raw socket; destroys it after `destroyAfter` ms when given. */
function send(port: number, text: string, destroyAfter?: number): Promise<string> {
  return new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1", () => socket.write(text));
    let received = "";

    socket.on("data", (chunk) => (received += chunk.toString("latin1")));
    socket.on("close", () => resolve(received));
    socket.on("error", () => undefined);
    if (destroyAfter !== undefined) setTimeout(() => socket.destroy(), destroyAfter);
  });
}

const get = (path: string): string =>
  `GET ${path} HTTP/1.1\r\nhost: localhost\r\nconnection: close\r\n\r\n`;
const post = (path: string, body: string): string =>
  `POST ${path} HTTP/1.1\r\nhost: localhost\r\nconnection: close\r\ncontent-type: text/plain\r\ncontent-length: ${String(body.length)}\r\n\r\n${body}`;
const of = (id: string): string[] => trace.filter((entry) => entry.startsWith(`${id}:`));
const settled = async (id: string, last: string): Promise<void> => {
  for (let waited = 0; waited < 3000 && !trace.includes(`${id}:${last}`); waited += 10) {
    await sleep(10);
  }
};
const COMPLETE = [
  "guard:start",
  "guard:end",
  "factory:start",
  "factory:end",
  "handler:start",
  "handler:end",
  "cleanup:factory",
  "cleanup:guard",
];

afterEach(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  trace = [];
  requestClosedEarly = [];
  responseAborted = [];
  listeners = [];
});

describe("a client disconnect during a controller invocation (Node, H3 v1)", () => {
  it.each([
    ["the guard", STAGE * 0.5],
    ["the factory", STAGE * 1.5],
    ["the handler", STAGE * 2.5],
  ])("during %s cancels nothing: every stage and cleanup still runs once", async (_stage, at) => {
    const port = await listen();
    const received = await send(port, get("/work/slow?id=gone"), at);

    await settled("gone", "cleanup:guard");

    expect(received).toBe("");
    expect(of("gone")).toEqual(COMPLETE.map((step) => `gone:${step}`));
    expect(responseAborted).toEqual(["gone"]);
  });

  it("adds no listener beyond what a native H3 route on the same server has", async () => {
    const port = await listen();

    // Control: Node attaches listeners of its own while a response finishes, so the measure is
    // the difference from a native route, for a disconnect and for a normal completion.
    await send(port, get("/native?id=native-gone"), STAGE * 1.5);
    await sleep(STAGE * 4);
    await send(port, get("/native?id=native-fine"));
    const control = listeners.splice(0);

    await send(port, get("/work/slow?id=gone"), STAGE * 1.5);
    await settled("gone", "cleanup:guard");
    await send(port, get("/work/slow?id=fine"));

    expect(control).toHaveLength(2);
    expect(listeners).toEqual(control);
  });

  it("does not disturb a concurrent request, and the server keeps answering", async () => {
    const port = await listen();
    const [gone, kept] = await Promise.all([
      send(port, get("/work/slow?id=gone"), STAGE * 1.5),
      send(port, get("/work/slow?id=kept")),
    ]);

    await settled("gone", "cleanup:guard");
    const after = await send(port, get("/work/slow?id=after"));

    expect(gone).toBe("");
    expect(kept).toMatch(/^HTTP\/1\.1 200 /);
    expect(kept).toContain('{"id":"kept"}');
    expect(after).toContain('{"id":"after"}');
    for (const id of ["gone", "kept", "after"]) {
      expect(of(id)).toEqual(COMPLETE.map((step) => `${id}:${step}`));
    }
    expect(responseAborted).toEqual(["gone"]);
  });

  it("stops a streamResponse() body and releases its resources exactly once", async () => {
    const port = await listen();
    const received = await send(port, get("/work/stream?id=gone"), STAGE * 3.5);

    await settled("gone", "cleanup:guard");

    expect(received).toMatch(/^HTTP\/1\.1 200 /);
    expect(of("gone").filter((entry) => entry.includes("stream"))).toEqual(["gone:stream:finally"]);
    expect(of("gone").slice(-2)).toEqual(["gone:cleanup:factory", "gone:cleanup:guard"]);
    expect(of("gone").filter((entry) => entry.includes("cleanup"))).toHaveLength(2);
  });

  it("does not cancel a stream whose client reads it to the end", async () => {
    const port = await listen();
    const received = await send(port, get("/work/stream?id=read"));

    await settled("read", "cleanup:guard");

    expect(received).toContain("chunk 5");
    expect(of("read").filter((entry) => entry.includes("stream"))).toEqual([
      "read:stream:complete",
      "read:stream:finally",
    ]);
    expect(of("read").filter((entry) => entry.includes("cleanup"))).toHaveLength(2);
    expect(responseAborted).toEqual([]);
  });
});

describe("why Strata exposes no cancellation signal (Node, H3 v1)", () => {
  it("a completed request body closes the request without any disconnect", async () => {
    const port = await listen();
    const received = await send(port, post("/work/slow?id=body", "payload"));

    expect(received).toMatch(/^HTTP\/1\.1 200 /);
    // `req` closed while the response was still pending, although the client never went away.
    expect(requestClosedEarly).toEqual(["body"]);
    expect(responseAborted).toEqual([]);
  });

  it("only the response closing unfinished identifies a real disconnect", async () => {
    const port = await listen();

    await send(port, get("/work/slow?id=normal"));
    await send(port, post("/work/slow?id=gone", "payload"), STAGE * 2.5);
    await settled("gone", "cleanup:guard");

    expect(responseAborted).toEqual(["gone"]);
  });
});
