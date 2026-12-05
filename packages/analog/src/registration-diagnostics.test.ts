import { Controller, Get, Post } from "@strata-sc/core";
import { describe, expect, it } from "vitest";

import { StrataAnalogConfigurationError } from "./errors.js";
import { registerControllers } from "./register-controllers.js";
import type { NitroRouter } from "./types.js";

@Controller("/admin")
class AdminController {
  @Get()
  list() {
    return [];
  }
}

function recordingRouter(refuse?: string) {
  const added: string[] = [];
  const router: NitroRouter = {
    add: (path, _handler, method) => {
      if (path === refuse) throw new Error(`refused ${path}`);
      added.push(`${method} ${path}`);
    },
  };
  return { router, added };
}

/** Runs a registration that must fail and returns the error, proving nothing was added. */
function rejection(run: (router: NitroRouter) => unknown): Error {
  const { router, added } = recordingRouter();
  let caught: unknown;
  try {
    run(router);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(StrataAnalogConfigurationError);
  expect(added).toEqual([]);
  return caught as Error;
}

describe("registerControllers — arguments", () => {
  it.each(["guard", "publicOrgin", "interceptor", "apiBoundry"])(
    "rejects the misspelled option %s instead of ignoring it",
    (option) => {
      const error = rejection((router) =>
        registerControllers(router, [AdminController], { [option]: [] } as never),
      );

      expect(error.message).toContain(`Unknown registerControllers() option "${option}"`);
      expect(error.message).toContain("guards");
    },
  );

  it("explains what to pass when the first argument is not a router", () => {
    const nitroApp = { router: {} };

    expect(() => registerControllers(nitroApp as never, [AdminController])).toThrow(
      /instead of a router.*registerControllers\(nitroApp\.router/,
    );
    expect(() => registerControllers(undefined as never, [AdminController])).toThrow(
      /received undefined instead of a router/,
    );
  });

  it("explains that controllers are passed as an array", () => {
    const error = rejection((router) => registerControllers(router, AdminController as never));

    expect(error.message).toContain("instead of an array of controller classes");
  });
});

describe("registerControllers — route paths that can never work", () => {
  it.each([
    ["/search?q=1", 'cannot contain "?" or "#"'],
    ["/page#top", 'cannot contain "?" or "#"'],
    ["/two words", "cannot contain whitespace"],
    ["/users/:", "needs a name"],
    ["/users/:id/posts/:id", 'parameter ":id" appears twice'],
  ])("rejects %s, naming the controller, handler and method", (path, reason) => {
    @Controller("/api")
    class Broken {
      @Post(path)
      create() {}
    }

    const error = rejection((router) => registerControllers(router, [AdminController, Broken]));

    expect(error.message).toContain(reason);
    expect(error.message).toContain('POST on "Broken.create"');
  });

  it("leaves wildcard and partial-segment patterns to Nitro", () => {
    @Controller("/files")
    class Files {
      @Get("/**")
      all() {}

      @Get("/report-:year/summary")
      summary() {}
    }

    const { router, added } = recordingRouter();
    registerControllers(router, [Files]);

    expect(added).toHaveLength(2);
  });
});

describe("registerControllers — a router that refuses a route", () => {
  it("names the route and says what stayed registered", () => {
    @Controller()
    class Two {
      @Get("/first")
      first() {}

      @Get("/second")
      second() {}
    }

    const { router, added } = recordingRouter("/second");
    let caught: Error | undefined;
    try {
      registerControllers(router, [Two]);
    } catch (error) {
      caught = error as Error;
    }

    expect(caught).toBeInstanceOf(StrataAnalogConfigurationError);
    expect(caught?.message).toContain('"GET /second" (Two.second) after 1 of 2');
    expect(caught?.message).toContain("not transactional");
    expect((caught?.cause as Error).message).toBe("refused /second");
    expect(added).toEqual(["get /first"]);
  });
});
