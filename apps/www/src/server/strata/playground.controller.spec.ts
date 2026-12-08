// @vitest-environment node
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { registerControllers } from "@strata-sc/analog";
import { createApp, createRouter, toNodeListener } from "h3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  PLAYGROUND_DEMO_ROLE,
  PLAYGROUND_MAX_NOTES,
  PLAYGROUND_MAX_TITLE,
  PLAYGROUND_ROLE_HEADER,
  PLAYGROUND_SANDBOX_HEADER,
} from "../../shared/playground.models";

import { PlaygroundController, PlaygroundReportsController } from "./playground.controller";
import {
  playgroundFactory,
  roleGuard,
  sandboxGuard,
  traceInterceptor,
} from "./playground.lifecycle";
import { PlaygroundStore } from "./playground.store";

/**
 * The playground endpoints over real HTTP: a `node:http` server with H3's router, registered the
 * way src/server/plugins/strata.ts registers them, each test with its own store.
 */
const SANDBOX = "sandbox-0000-0000-0001";
const OTHER = "sandbox-0000-0000-0002";

let server: Server;
let origin: string;
let store: PlaygroundStore;

beforeEach(async () => {
  store = new PlaygroundStore();

  const router = createRouter();
  const shared = { controllerFactory: playgroundFactory(store), interceptors: [traceInterceptor] };

  registerControllers(router, [PlaygroundController], { ...shared, guards: [sandboxGuard] });
  registerControllers(router, [PlaygroundReportsController], {
    ...shared,
    guards: [sandboxGuard, roleGuard],
  });

  server = createServer(toNodeListener(createApp().use(router)));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

interface CallOptions {
  readonly sandbox?: string | null;
  readonly role?: string;
  readonly body?: unknown;
  readonly rawBody?: string;
}

async function call(
  method: string,
  path: string,
  options: CallOptions = {},
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = {};
  const sandbox = options.sandbox === undefined ? SANDBOX : options.sandbox;

  if (sandbox !== null) headers[PLAYGROUND_SANDBOX_HEADER] = sandbox;
  if (options.role !== undefined) headers[PLAYGROUND_ROLE_HEADER] = options.role;

  const body =
    options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));

  if (body !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(`${origin}${path}`, { method, headers, body });
  const text = await response.text();

  return { status: response.status, body: text === "" ? null : (JSON.parse(text) as unknown) };
}

describe("playground notes", () => {
  it("answers with the notes and the stages that ran before the handler returned", async () => {
    await expect(call("GET", "/api/playground/notes")).resolves.toEqual({
      status: 200,
      body: {
        notes: [],
        lifecycle: ["guard:sandbox", "interceptor:enter", "factory", "handler"],
      },
    });
  });

  it("creates a validated note and keeps it for the next request of the same sandbox", async () => {
    const created = await call("POST", "/api/playground/notes", {
      body: { title: "  Ship RC1  " },
    });

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ notes: [{ id: 1, title: "Ship RC1" }] });

    const listed = await call("GET", "/api/playground/notes");

    expect(listed.body).toMatchObject({ notes: [{ id: 1, title: "Ship RC1" }] });
  });

  it("keeps sandboxes apart", async () => {
    await call("POST", "/api/playground/notes", { body: { title: "Mine" } });

    const other = await call("GET", "/api/playground/notes", { sandbox: OTHER });

    expect(other.body).toMatchObject({ notes: [] });
  });

  it.each([
    ["a missing title", { body: {} }],
    ["a title of the wrong type", { body: { title: 7 } }],
    ["an empty title", { body: { title: "   " } }],
    ["a title that is too long", { body: { title: "x".repeat(PLAYGROUND_MAX_TITLE + 1) } }],
    ["a body that is not an object", { body: ["title"] }],
    ["a body that is not JSON", { rawBody: "{title" }],
  ] satisfies [string, CallOptions][])(
    "refuses %s before it reaches the sandbox",
    async (_, options) => {
      const refused = await call("POST", "/api/playground/notes", options);

      expect(refused.status).toBe(400);
      expect(JSON.stringify(refused.body)).not.toContain("Expected");

      const listed = await call("GET", "/api/playground/notes");

      expect(listed.body).toMatchObject({ notes: [] });
    },
  );

  it("answers 409 with a code and no server-side message once the sandbox is full", async () => {
    for (let index = 0; index < PLAYGROUND_MAX_NOTES; index++) {
      const created = await call("POST", "/api/playground/notes", {
        body: { title: `Note ${String(index)}` },
      });

      expect(created.status).toBe(200);
    }

    const refused = await call("POST", "/api/playground/notes", { body: { title: "One more" } });

    expect(refused.status).toBe(409);
    expect(JSON.stringify(refused.body)).toContain("notes_limit_reached");
    expect(JSON.stringify(refused.body)).not.toContain("sandbox holds");

    const listed = await call("GET", "/api/playground/notes");

    expect((listed.body as { notes: unknown[] }).notes).toHaveLength(PLAYGROUND_MAX_NOTES);
  });

  it("empties the sandbox on DELETE", async () => {
    await call("POST", "/api/playground/notes", { body: { title: "Temporary" } });

    const reset = await call("DELETE", "/api/playground/notes");

    expect(reset.status).toBe(200);
    expect(reset.body).toMatchObject({ notes: [] });
  });
});

describe("playground guards", () => {
  it.each([
    ["no sandbox header", null],
    ["a malformed sandbox header", "../../etc/passwd"],
    ["a sandbox header that is too short", "abc"],
  ])("answers 401 for %s and never opens a sandbox", async (_, sandbox) => {
    const refused = await call("GET", "/api/playground/notes", { sandbox });

    expect(refused.status).toBe(401);
    expect(store.size).toBe(0);
  });

  it("answers 403 on the reports controller without the role, before the factory runs", async () => {
    const refused = await call("GET", "/api/playground/reports/summary");

    expect(refused.status).toBe(403);
    expect(store.size).toBe(0);
  });

  it("checks the sandbox before the role", async () => {
    const refused = await call("GET", "/api/playground/reports/summary", {
      sandbox: null,
      role: PLAYGROUND_DEMO_ROLE,
    });

    expect(refused.status).toBe(401);
  });

  it("runs both guards, then the rest of the pipeline, when the role is present", async () => {
    await expect(
      call("GET", "/api/playground/reports/summary", { role: PLAYGROUND_DEMO_ROLE }),
    ).resolves.toEqual({
      status: 200,
      body: {
        report: "Synthetic report: both guards allowed this request.",
        lifecycle: ["guard:sandbox", "guard:role", "interceptor:enter", "factory", "handler"],
      },
    });
  });
});

describe("playground lifecycle", () => {
  it("has nothing to report before the sandbox has been used", async () => {
    await expect(call("GET", "/api/playground/lifecycle")).resolves.toEqual({
      status: 200,
      body: { previous: null },
    });
  });

  it("reports the whole previous invocation, cleanups included and last registered first", async () => {
    await call("POST", "/api/playground/notes", { body: { title: "Traced" } });

    await expect(call("GET", "/api/playground/lifecycle")).resolves.toEqual({
      status: 200,
      body: {
        previous: {
          route: "POST /api/playground/notes",
          stages: [
            "guard:sandbox",
            "interceptor:enter",
            "factory",
            "handler",
            "interceptor:leave",
            "cleanup:factory",
            "cleanup:guard",
          ],
        },
      },
    });
  });

  it("still runs the cleanups of an invocation the handler refused", async () => {
    await call("POST", "/api/playground/notes", { body: { title: "" } });

    const { body } = await call("GET", "/api/playground/lifecycle");

    expect(body).toEqual({
      previous: {
        route: "POST /api/playground/notes",
        stages: [
          "guard:sandbox",
          "interceptor:enter",
          "factory",
          "interceptor:leave",
          "cleanup:factory",
          "cleanup:guard",
        ],
      },
    });
  });
});
