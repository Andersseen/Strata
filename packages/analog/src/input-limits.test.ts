import { Controller, Get, Post } from "@strata-sc/core";
import { createApp, createRouter, toWebHandler } from "h3";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { registerControllers } from "./register-controllers.js";

import type {
  RegisterControllersOptions,
  StrataAnalogInputRejection,
  StrataAnalogRequest,
} from "./index.js";

const MIB = 1024 * 1024;
const taskSchema = z.object({ title: z.string().min(1), tags: z.array(z.string()) });

@Controller("/input")
class InputController {
  @Post("/text")
  text(request: StrataAnalogRequest) {
    return request.readText().then((text) => ({ length: text.length }));
  }

  @Post("/json")
  json(request: StrataAnalogRequest) {
    return request.readJson();
  }

  @Post("/body")
  async body(request: StrataAnalogRequest) {
    return { body: await request.readBody() };
  }

  @Post("/large")
  large(request: StrataAnalogRequest) {
    return request.readText({ maxBytes: 2 * MIB }).then((text) => ({ length: text.length }));
  }

  @Post("/twice")
  async twice(request: StrataAnalogRequest) {
    await request.readText();
    return request.readText({ maxBytes: 3 });
  }

  @Post("/invalid-limit")
  invalidLimit(request: StrataAnalogRequest) {
    return request.readText({ maxBytes: Number.NaN });
  }

  @Post("/task")
  task(request: StrataAnalogRequest) {
    return request.readValidatedJson(taskSchema);
  }

  @Get("/query")
  query(request: StrataAnalogRequest) {
    return request.validateQuery(z.object({ page: z.string() }));
  }
}

function appWith(options?: RegisterControllersOptions) {
  const app = createApp();
  const router = createRouter({ preemptive: true });

  registerControllers(router, [InputController], options);
  app.use(router.handler);

  const handle = toWebHandler(app);

  return {
    get: (path: string) => handle(new Request(`http://localhost${path}`)),
    post: (path: string, body: string, contentType = "application/json") =>
      handle(
        new Request(`http://localhost${path}`, {
          method: "POST",
          body,
          headers: { "content-type": contentType },
        }),
      ),
  };
}

describe("maxBodyBytes", () => {
  it("limits the readers without a schema to 1 MiB by default, counted in bytes", async () => {
    const app = appWith();

    expect((await app.post("/input/text", "a".repeat(MIB))).status).toBe(200);
    for (const path of ["/input/text", "/input/json", "/input/body"]) {
      const response = await app.post(path, "a".repeat(MIB + 1));

      expect(response.status, path).toBe(413);
      expect(await response.json()).toEqual({ error: "payload_too_large", source: "body" });
    }
    // Half as many characters, one byte too many.
    expect((await app.post("/input/text", "é".repeat(MIB / 2) + "a")).status).toBe(413);
  });

  it("applies one configured limit to every reader, validated or not", async () => {
    const app = appWith({ maxBodyBytes: 20 });
    const long = JSON.stringify({ title: "a title past twenty bytes", tags: [] });

    expect((await app.post("/input/json", '{"ok":true}')).status).toBe(200);
    for (const path of ["/input/text", "/input/json", "/input/body", "/input/task"]) {
      expect((await app.post(path, long)).status, path).toBe(413);
    }
  });

  it("can be raised", async () => {
    const response = await appWith({ maxBodyBytes: 2 * MIB }).post(
      "/input/text",
      "a".repeat(MIB + 1),
    );

    expect(await response.json()).toEqual({ length: MIB + 1 });
  });

  it("gives way to a call's own maxBytes, also when the body was already read", async () => {
    const app = appWith();

    expect((await app.post("/input/large", "a".repeat(MIB + 1))).status).toBe(200);
    expect((await app.post("/input/large", "a".repeat(2 * MIB + 1))).status).toBe(413);
    expect((await app.post("/input/twice", "abc")).status).toBe(200);
    expect((await app.post("/input/twice", "abcd")).status).toBe(413);
  });

  it("refuses a limit that would not limit", async () => {
    for (const maxBodyBytes of [0, -1, 1.5, Number.NaN, Infinity, "1mb" as unknown as number]) {
      expect(() => appWith({ maxBodyBytes }), String(maxBodyBytes)).toThrow(
        "`maxBodyBytes` must be a positive whole number of bytes",
      );
    }
    expect((await appWith().post("/input/invalid-limit", "a")).status).toBe(500);
  });
});

describe("onInputRejected", () => {
  const invalid = JSON.stringify({ title: "", tags: ["a", 7] });
  const generic = { error: "invalid_request", source: "body" };

  it("receives the path and message of each issue, without the rejected value", async () => {
    const seen: { rejection: StrataAnalogInputRejection; path: string }[] = [];
    const app = appWith({
      onInputRejected: (rejection, request) => void seen.push({ rejection, path: request.path }),
    });
    const response = await app.post("/input/task", invalid);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(generic);
    expect(seen).toEqual([
      {
        path: "/input/task",
        rejection: {
          source: "body",
          status: 400,
          issues: [
            { path: ["title"], message: expect.any(String) as string },
            { path: ["tags", 1], message: expect.any(String) as string },
          ],
        },
      },
    ]);
  });

  it("answers the object it returns, with the status and headers of the rejection", async () => {
    const app = appWith({
      onInputRejected: async ({ source, issues }) => {
        await Promise.resolve();
        return { source, fields: issues.map(({ path }) => path.join(".")) };
      },
    });
    const response = await app.post("/input/task", invalid);

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ source: "body", fields: ["title", "tags.1"] });
    expect(await (await app.get("/input/query")).json()).toEqual({
      source: "query",
      fields: ["page"],
    });
  });

  it("also receives the refusals no schema took part in, with no issues", async () => {
    const seen: StrataAnalogInputRejection[] = [];
    const app = appWith({
      maxBodyBytes: 10,
      onInputRejected: (rejection) => void seen.push(rejection),
    });

    await app.post("/input/task", "{");
    await app.post("/input/task", "a".repeat(11));
    await app.post("/input/task", "{}", "text/plain");

    expect(seen).toEqual([
      { source: "body", status: 400, issues: [] },
      { source: "body", status: 413, issues: [] },
      { source: "body", status: 415, issues: [] },
    ]);
  });

  it("keeps the generic answer when it throws or returns something that is not a plain JSON object", async () => {
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;

    for (const [name, onInputRejected] of Object.entries({
      throws: () => {
        throw new Error("private");
      },
      rejects: () => Promise.reject(new Error("private")),
      cyclic: () => cyclic,
      response: () => new Response("private") as never,
      text: () => "private" as never,
    })) {
      const response = await appWith({ onInputRejected }).post("/input/task", invalid);

      expect(response.status, name).toBe(400);
      expect(await response.json(), name).toEqual(generic);
    }
  });

  it("says on the console that it failed, without its message or anything of the request", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    try {
      for (const onInputRejected of [
        ({ issues }: StrataAnalogInputRejection) => {
          throw new TypeError(`cannot log ${issues[0]?.message} of Ada`);
        },
        () => Promise.reject(new TypeError("Ada")),
      ]) {
        warn.mockClear();
        await appWith({ onInputRejected }).post("/input/task?name=Ada", invalid);

        expect(warn.mock.calls).toEqual([
          ["[strata] `onInputRejected` failed (TypeError). The generic 400 response was sent."],
        ]);
      }
      warn.mockClear();
      await appWith({ onInputRejected: () => undefined }).post("/input/task", invalid);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("must be a function", () => {
    expect(() => appWith({ onInputRejected: true as never })).toThrow(
      "`onInputRejected` must be a function",
    );
  });
});
