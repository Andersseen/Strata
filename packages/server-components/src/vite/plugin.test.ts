import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { build } from "vite";
import type { Plugin } from "vite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { strataServerComponents } from "./plugin.js";
import { SERVER_ONLY_SPECIFIER } from "./server-only.js";
import { isSsrContractEntry, ssrContractHalfWarning, ssrContractWarning } from "./ssr-contract.js";

/**
 * The browser-graph firewall at the plugin's hooks, over a real temporary
 * app directory. `this.resolve` is a stand-in for Vite's resolver: relative
 * specifiers resolve to `<dir>/<name>.ts`, keeping any query. Real Vite
 * production builds are exercised by `pnpm test:server-component-server-only`.
 */

const WORKER_FIREWALL = { plugins: expect.any(Function) as unknown };
const OPTIMIZER_FIREWALL = {
  plugins: [expect.objectContaining({ name: "strata:server-only-optimizer" })],
};
const MARK = `import "${SERVER_ONLY_SPECIFIER}";`;
const SOURCES: Record<string, string> = {
  "repository.ts": `${MARK}\nimport { format } from "./shared-format";\nexport class Repository {}`,
  "shared-format.ts": `export function format(value: string) { return value; }`,
  "barrel.ts": `export { Repository } from "./repository";`,
  "island.ts": `import { format } from "./shared-format";\nexport class Island {}`,
  "product.server-component.ts": `import { Component } from "@angular/core";
import { ServerComponent } from "@strata-sc/server-components";

@ServerComponent()
@Component({ selector: "product-card", template: "<p>server</p>" })
export class ProductCard {}`,
};

let root: string;
let app: string;

type Hook = (...args: unknown[]) => unknown;

function plugin(enabled = true) {
  const instance = strataServerComponents({
    root,
    sourceDir: "src/app",
    generatedDir: "src/generated",
    enabled,
  });

  (instance.config as Hook).call({}, {}, { command: "build", mode: "production" });

  return instance;
}

function hookContext(environment: string) {
  return {
    environment: { name: environment },
    resolve: (source: string, importer: string) => {
      const [path, query] = source.split("?");

      return Promise.resolve({
        id: `${resolve(dirname(importer), `${path}.ts`)}${query ? `?${query}` : ""}`,
      });
    },
    getModuleInfo: () => null,
    error(message: string): never {
      throw new Error(message);
    },
    warn(_message: string): void {},
  };
}

function resolveIn(
  environment: string,
  source: string,
  importer = join(app, "island.ts"),
  instance = plugin(),
): Promise<unknown> {
  return (instance.resolveId as Hook).call(
    hookContext(environment),
    source,
    importer,
    {},
  ) as Promise<unknown>;
}

function loadIn(environment: string, id: string, instance = plugin()): unknown {
  return (instance.load as Hook).call(hookContext(environment), id);
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "strata-server-only-"));
  app = join(root, "src", "app");
  mkdirSync(app, { recursive: true });

  for (const [name, text] of Object.entries(SOURCES)) writeFileSync(join(app, name), text);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("config", () => {
  it("pre-bundles the runtime for dev and bundles it into the SSR graph so the Angular linker processes it", () => {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });

    expect(
      (instance.config as Hook).call({}, {}, { command: "build", mode: "production" }),
    ).toEqual({
      optimizeDeps: {
        include: ["@strata-sc/server-components"],
        rolldownOptions: OPTIMIZER_FIREWALL,
      },
      ssr: { noExternal: ["@strata-sc/server-components"] },
      worker: WORKER_FIREWALL,
    });
  });

  it("guards worker bundles with the browser-graph hooks, and only while enabled", () => {
    const configure = (enabled: boolean) =>
      (
        strataServerComponents({
          root,
          sourceDir: "src/app",
          generatedDir: "src/generated",
          enabled,
        }).config as Hook
      ).call({}, {}, { command: "build", mode: "production" }) as {
        worker?: { plugins(): Array<Record<string, unknown>> };
      };
    const [guard, ...rest] = configure(true).worker?.plugins() ?? [];

    expect(rest).toEqual([]);
    expect(guard?.["name"]).toBe("strata:server-components:worker");
    expect(Object.keys(guard ?? {})).toEqual(
      expect.arrayContaining(["resolveId", "load", "generateBundle"]),
    );
    expect(configure(false).worker).toBeUndefined();
  });

  it("defines the build identity for every environment only when one is given, and rejects an invalid one", () => {
    const configure = (buildId: unknown) =>
      (
        strataServerComponents({
          root,
          sourceDir: "src/app",
          generatedDir: "src/generated",
          buildId: buildId as string,
        }).config as Hook
      ).call({}, {}, { command: "build", mode: "production" }) as { define?: unknown };

    expect(configure("rel-2026.10.1").define).toEqual({
      __STRATA_BUILD_ID__: '"rel-2026.10.1"',
    });
    expect(configure(undefined)).not.toHaveProperty("define");

    for (const bad of ["", " ", "a b", 'a"; steal(); "', "-x", "x".repeat(65), 7, null, {}]) {
      expect(() => configure(bad)).toThrow(/buildId must be a string/);
    }
  });

  it("also pre-bundles the /navigation entry when the app has @angular/router", () => {
    const withRouter = join(root, "with-router");

    mkdirSync(join(withRouter, "src", "app"), { recursive: true });
    mkdirSync(join(withRouter, "node_modules", "@angular", "router"), { recursive: true });
    writeFileSync(
      join(withRouter, "node_modules", "@angular", "router", "package.json"),
      JSON.stringify({ name: "@angular/router", version: "0.0.0" }),
    );

    const instance = strataServerComponents({
      root: withRouter,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });

    expect(
      (instance.config as Hook).call({}, {}, { command: "serve", mode: "development" }),
    ).toEqual({
      optimizeDeps: {
        include: ["@strata-sc/server-components", "@strata-sc/server-components/navigation"],
        rolldownOptions: OPTIMIZER_FIREWALL,
      },
      ssr: { noExternal: ["@strata-sc/server-components"] },
      worker: WORKER_FIREWALL,
    });
  });

  it("pre-bundles and SSR-bundles only the explicitly registered package entry", () => {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
      clientComponents: [
        {
          selector: "acme-product-picker",
          module: "@acme/angular-widgets",
          exportName: "ProductPickerComponent",
        },
      ],
    });

    expect(
      (instance.config as Hook).call({}, {}, { command: "serve", mode: "development" }),
    ).toEqual({
      optimizeDeps: {
        include: ["@strata-sc/server-components", "@acme/angular-widgets"],
        rolldownOptions: OPTIMIZER_FIREWALL,
      },
      ssr: { noExternal: ["@strata-sc/server-components", "@acme/angular-widgets"] },
      worker: WORKER_FIREWALL,
    });
  });

  it("installs the optimizer firewall only while enabled", () => {
    const configure = (enabled: boolean) =>
      (
        strataServerComponents({
          root,
          sourceDir: "src/app",
          generatedDir: "src/generated",
          enabled,
        }).config as Hook
      ).call({}, {}, { command: "serve", mode: "development" }) as {
        optimizeDeps: { rolldownOptions?: unknown };
      };

    expect(configure(true).optimizeDeps.rolldownOptions).toEqual(OPTIMIZER_FIREWALL);
    expect(configure(false).optimizeDeps.rolldownOptions).toBeUndefined();
  });

  it("rejects malformed package registrations before graph generation", () => {
    expect(() =>
      strataServerComponents({
        root,
        sourceDir: "src/app",
        generatedDir: "src/generated",
        clientComponents: [{ selector: "bad", module: "../widgets", exportName: "Widget" }],
      }),
    ).toThrow(/invalid custom-element selector/);
  });
});

describe("dev server: a tsconfig that leaves decorators in the output", () => {
  const startup = (compilerOptions: object, enabled = true): string[] => {
    // As `create-analog` writes them: the options live in the file the app config extends.
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions }));
    writeFileSync(
      join(root, "tsconfig.app.json"),
      JSON.stringify({ extends: "./tsconfig.json", include: ["src/**/*.ts"] }),
    );

    const errors: string[] = [];

    (plugin(enabled).configureServer as Hook).call(
      {},
      {
        config: { logger: { error: (message: string) => errors.push(message) } },
        middlewares: { use: () => undefined },
      },
    );

    return errors;
  };

  afterEach(() => {
    rmSync(join(root, "tsconfig.json"), { force: true });
    rmSync(join(root, "tsconfig.app.json"), { force: true });
  });

  it("names the line to add and the file it goes in", () => {
    const errors = startup({ target: "ESNext" });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('"compilerOptions" in tsconfig.json');
    expect(errors[0]).toContain('"experimentalDecorators": true,');
    expect(errors[0]).not.toContain(root);
  });

  it("says nothing when the decorator is compiled, or no Server Component is transformed", () => {
    expect(startup({ target: "ESNext", experimentalDecorators: true })).toEqual([]);
    expect(startup({ target: "ES2022" })).toEqual([]);
    expect(startup({ target: "ESNext" }, false)).toEqual([]);
  });
});

describe("browser-graph firewall", () => {
  it("rejects a direct client import of a server-only module, naming module, importer and reason", async () => {
    const error = await resolveIn("client", "./repository").catch((e: Error) => e.message);

    expect(error).toBe(
      [
        "[strata] Server-only module entered the browser graph: src/app/repository.ts",
        "Imported from: src/app/island.ts",
        `Reason: the module declares \`${MARK}\`.`,
        "Move the dependency behind the Server Component boundary (use it only from a @ServerComponent() or the server-owned components it renders, and pass plain data to the island through [strataClient]), or remove the browser import.",
        "Import chain, from the outermost importer the bundler reported (the chain may begin higher):",
        "  1. src/app/island.ts",
        '  2. src/app/repository.ts (import "./repository")  <- refused here, declares server-only',
        "Boundary to correct: the import of src/app/repository.ts in src/app/island.ts (step 1 to 2).",
      ].join("\n"),
    );
  });

  it("rejects the module under any query (?raw, ?url, ?import&raw)", async () => {
    for (const query of ["raw", "url", "import&raw"]) {
      await expect(resolveIn("client", `./repository?${query}`)).rejects.toThrow(
        `Server-only module entered the browser graph: src/app/repository.ts?${query}`,
      );
    }
  });

  it("rejects a barrel that re-exports a server-only module, with the chain", async () => {
    await expect(resolveIn("client", "./barrel")).rejects.toThrow(
      "Reason: it re-exports a server-only module: src/app/barrel.ts → src/app/repository.ts",
    );
  });

  it("allows the shared dependency of a server-only module", async () => {
    await expect(resolveIn("client", "./shared-format")).resolves.toBeNull();
  });

  it("never restricts server environments", async () => {
    for (const environment of ["ssr", "nitro", "worker"]) {
      await expect(resolveIn(environment, "./repository")).resolves.toBeNull();
      await expect(resolveIn(environment, "./barrel")).resolves.toBeNull();
      expect(loadIn(environment, join(app, "repository.ts"))).toBeNull();
    }
  });

  it("is off for the plain-SSR control build", async () => {
    const control = plugin(false);

    await expect(resolveIn("client", "./repository", undefined, control)).resolves.toBeNull();
    expect(loadIn("client", join(app, "repository.ts?raw"), control)).toBeNull();
  });

  it("is ON when `enabled` is omitted (a forgotten option must not fail open)", async () => {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });

    (instance.config as Hook).call({}, {}, { command: "build", mode: "production" });

    await expect(
      resolveIn("client", "./repository", join(app, "island.ts"), instance),
    ).rejects.toThrow(/server-only/);
  });

  it("fails the load backstop for a module that bypassed resolution", () => {
    expect(() => loadIn("client", `${join(app, "barrel.ts")}?raw`)).toThrow(
      "[strata] Server-only module entered the browser graph: src/app/barrel.ts?raw\nImported from: unavailable",
    );
  });

  it("rejects the assertion itself in the client graph (a marked module outside sourceDir)", async () => {
    await expect(
      resolveIn("client", SERVER_ONLY_SPECIFIER, join(root, "src", "server", "db.ts")),
    ).rejects.toThrow(
      "[strata] Server-only module entered the browser graph: src/server/db.ts\nImported from: unavailable",
    );
  });

  it("still redirects a Server Component module to its surrogate", async () => {
    await expect(resolveIn("client", "./product.server-component")).resolves.toBe(
      join(root, "src", "generated", "product.server-component.ts"),
    );
  });

  it("rejects a query import of a Server Component module, which would bypass the surrogate", async () => {
    await expect(resolveIn("client", "./product.server-component?raw")).rejects.toThrow(
      "[strata] Server Component module entered the browser graph: src/app/product.server-component.ts?raw\nImported from: src/app/island.ts",
    );
  });

  it("names the Server Component behind a surrogate importer", async () => {
    const surrogate = join(root, "src", "generated", "product.server-component.ts");

    await expect(resolveIn("client", "../app/repository", surrogate)).rejects.toThrow(
      "Imported from: src/generated/product.server-component.ts (the generated browser surrogate of src/app/product.server-component.ts, which imports its [strataClient] islands)",
    );
  });

  it("keeps the Server Component load backstop", () => {
    expect(() => loadIn("client", join(app, "product.server-component.ts"))).toThrow(
      "[strata] Server Component module entered the browser graph: src/app/product.server-component.ts",
    );
  });
});

// ---------------------------------------------------------------------------
// Dev server: hot regeneration through `hotUpdate`, with a stand-in Vite server.

interface FakeEnvironment {
  readonly name: string;
  readonly hot: { send: ReturnType<typeof vi.fn> };
  readonly moduleGraph: {
    getModulesByFile: ReturnType<typeof vi.fn>;
    invalidateModule: ReturnType<typeof vi.fn>;
    invalidateAll: ReturnType<typeof vi.fn>;
  };
}

describe("dev server: hotUpdate", () => {
  const SC = (message: string, extra = ""): string => `import { Component } from "@angular/core";
import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";
${extra ? `import { Island } from "./island";` : ""}
@ServerComponent()
@Component({
  selector: "product-card",
  imports: [StrataClientBoundary${extra ? ", Island" : ""}],
  template: \`<p>${message}</p>${extra}\`,
})
export class ProductCard {}`;

  let dir: string;
  let source: string;
  let generatedDir: string;
  let stamp = 0;

  const write = (name: string, text: string): string => {
    const path = join(source, name);

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);

    return path;
  };

  function environment(name: string): FakeEnvironment {
    return {
      name,
      hot: { send: vi.fn() },
      moduleGraph: {
        getModulesByFile: vi.fn(() => undefined),
        invalidateModule: vi.fn(),
        invalidateAll: vi.fn(),
      },
    };
  }

  function boot() {
    const environments = { client: environment("client"), ssr: environment("ssr") };
    const logger = { info: vi.fn(), error: vi.fn() };
    const server = { environments, config: { logger } };
    const instance = strataServerComponents({
      root: dir,
      sourceDir: "src/app",
      generatedDir: "src/generated",
      enabled: true,
    });

    (instance.config as Hook).call({}, {}, { command: "serve", mode: "development" });
    (instance.configureServer as Hook).call({}, server);

    /** One watcher event, delivered to every environment in Vite's order. */
    const deliver = (type: "create" | "update" | "delete", file: string) => {
      const timestamp = ++stamp;
      const results = [environments.client, environments.ssr].map((env) =>
        (instance.hotUpdate as Hook).call({ environment: env }, { type, file, timestamp, server }),
      );

      return { client: results[0], ssr: results[1] };
    };
    const reloads = (): number =>
      environments.client.hot.send.mock.calls.filter(
        ([payload]) => (payload as { type: string }).type === "full-reload",
      ).length;
    const errors = (): unknown[] =>
      environments.client.hot.send.mock.calls
        .map(([payload]) => payload as { type: string })
        .filter((payload) => payload.type === "error");

    return { instance, environments, logger, deliver, reloads, errors };
  }

  const generatedFile = (): string => join(generatedDir, "product.server-component.ts");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "strata-dev-"));
    source = join(dir, "src", "app");
    generatedDir = join(dir, "src", "generated");
    mkdirSync(source, { recursive: true });
    write("island.ts", `export class Island {}`);
    write("shared.ts", `export const shared = 1;`);
    write("product.server-component.ts", SC("A"));
  });

  afterEach(() => {
    vi.useRealTimers();
    rmSync(dir, { recursive: true, force: true });
  });

  it("builds the initial graph at config(), before any watcher event", () => {
    boot();

    expect(readFileSync(generatedFile(), "utf8")).toContain('selector: "product-card"');
  });

  it("reloads the document once, from the last environment, after a server-owned edit", () => {
    const dev = boot();
    const file = write("product.server-component.ts", SC("B"));
    const { client, ssr } = dev.deliver("update", file);

    expect(dev.reloads()).toBe(1);
    expect(dev.environments.ssr.hot.send).not.toHaveBeenCalled();
    // The client environment's own module update is superseded by the reload.
    expect(client).toEqual([]);
    expect(ssr).toBeUndefined();
  });

  it("leaves a client-owned edit to the framework: no reload, no module filtering", () => {
    const dev = boot();
    const { client, ssr } = dev.deliver(
      "update",
      write("island.ts", `export class Island { a = 1 }`),
    );

    expect(dev.reloads()).toBe(0);
    expect(client).toBeUndefined();
    expect(ssr).toBeUndefined();
  });

  it("ignores files outside the app sources", () => {
    const dev = boot();

    expect(dev.deliver("update", join(dir, "README.md")).client).toBeUndefined();
    expect(dev.reloads()).toBe(0);
  });

  it("does not regenerate from its own writes (no watcher loop) and rewrites no identical surrogate", () => {
    const dev = boot();
    const before = statSync(generatedFile()).mtimeMs;

    expect(dev.deliver("update", generatedFile())).toEqual({ client: undefined, ssr: undefined });
    expect(dev.logger.info).not.toHaveBeenCalled();

    dev.deliver("update", write("island.ts", `export class Island { b = 2 }`));

    // The graph is unchanged, so the surrogate is left alone: no file event follows.
    expect(statSync(generatedFile()).mtimeMs).toBe(before);
    expect(dev.reloads()).toBe(0);
  });

  it("invalidates the client module of a regenerated surrogate before the reload", () => {
    const dev = boot();
    const module = { id: "surrogate" };

    write(
      "island.ts",
      `import { Component } from "@angular/core";
@Component({ selector: "p-island", template: "" })
export class Island {}`,
    );
    dev.environments.client.moduleGraph.getModulesByFile.mockImplementation((file: string) =>
      file === generatedFile() ? new Set([module]) : undefined,
    );

    const file = write("product.server-component.ts", SC("B", `<p-island [strataClient]="{}" />`));

    dev.deliver("update", file);

    expect(dev.environments.client.moduleGraph.invalidateModule).toHaveBeenCalledWith(
      module,
      expect.anything(),
    );
    // Written surrogate not yet reported by the watcher: no reload so far.
    expect(dev.reloads()).toBe(0);

    dev.deliver("update", generatedFile());

    expect(dev.reloads()).toBe(1);
    expect(readFileSync(generatedFile(), "utf8")).toContain("Island");
  });

  it("falls back to reloading if the watcher never reports the surrogate", () => {
    vi.useFakeTimers();

    const dev = boot();

    write(
      "island.ts",
      `import { Component } from "@angular/core";
@Component({ selector: "p-island", template: "" })
export class Island {}`,
    );
    dev.deliver(
      "update",
      write("product.server-component.ts", SC("B", `<p-island [strataClient]="{}" />`)),
    );
    expect(dev.reloads()).toBe(0);

    vi.advanceTimersByTime(2_500);

    expect(dev.reloads()).toBe(1);
  });

  it("deleting a Server Component removes its surrogate and reloads", () => {
    const dev = boot();

    rmSync(join(source, "product.server-component.ts"));
    dev.deliver("delete", join(source, "product.server-component.ts"));
    dev.deliver("delete", generatedFile());

    expect(existsSync(generatedFile())).toBe(false);
    expect(dev.reloads()).toBe(1);
  });

  it("creating a Server Component generates its surrogate", () => {
    const dev = boot();
    const file = write(
      "second.server-component.ts",
      SC("2").replace("product-card", "second-card").replace("ProductCard", "SecondCard"),
    );

    dev.deliver("create", file);

    expect(existsSync(join(generatedDir, "second.server-component.ts"))).toBe(true);
  });

  describe("an analysis failure", () => {
    const BROKEN = SC("x").replace("<p>x</p>", `<button (click)="go()">x</button>`);

    it("keeps the committed graph and surrogates, reports once, and closes the client graph", async () => {
      const dev = boot();
      const surrogate = readFileSync(generatedFile(), "utf8");

      dev.deliver("update", write("product.server-component.ts", BROKEN));

      expect(readFileSync(generatedFile(), "utf8")).toBe(surrogate);
      expect(dev.reloads()).toBe(0);
      expect(dev.errors()).toHaveLength(1);
      expect(dev.logger.error).toHaveBeenCalledTimes(1);
      expect(dev.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('Interactive binding "(click)" on <button>'),
        expect.anything(),
      );
      expect(dev.environments.client.moduleGraph.invalidateAll).toHaveBeenCalled();

      // The stale graph is not safety metadata: any app module is refused...
      expect(() => loadIn("client", join(source, "island.ts"), dev.instance)).toThrow(
        "could not be refreshed",
      );
      await expect(
        resolveIn("client", "./island", join(source, "shared.ts"), dev.instance),
      ).rejects.toThrow("could not be refreshed");
      // ...while modules outside the app, and server environments, are not.
      expect(loadIn("client", join(dir, "node_modules", "x.js"), dev.instance)).toBeNull();
      expect(loadIn("ssr", join(source, "island.ts"), dev.instance)).toBeNull();
    });

    it("does not apply a stale server-only map: a newly asserted module stays refused", () => {
      const dev = boot();

      // The edit asserts server-only in a shared module and, in the same moment,
      // another file breaks the analysis. The old (empty) server-only map must not be used.
      write("shared.ts", `${MARK}\nexport const shared = 1;`);
      dev.deliver("update", write("product.server-component.ts", BROKEN));

      expect(() => loadIn("client", join(source, "shared.ts"), dev.instance)).toThrow(
        "could not be refreshed",
      );
    });

    it("recovers when the file is fixed: regenerates, reloads, opens the graph again", () => {
      const dev = boot();

      dev.deliver("update", write("product.server-component.ts", BROKEN));
      expect(dev.reloads()).toBe(0);

      const { client } = dev.deliver("update", write("product.server-component.ts", SC("fixed")));

      expect(dev.reloads()).toBe(1);
      expect(client).toEqual([]);
      expect(loadIn("client", join(source, "island.ts"), dev.instance)).toBeNull();
    });

    it("recovers even when the fix is in another file than the broken one", () => {
      const dev = boot();

      dev.deliver("update", write("product.server-component.ts", BROKEN));
      write("product.server-component.ts", SC("fixed"));
      dev.deliver("update", write("island.ts", `export class Island { c = 3 }`));

      expect(dev.reloads()).toBe(1);
    });
  });

  it("starts refusing a module the moment an edit makes it server-only, without a restart", async () => {
    const dev = boot();

    await expect(
      resolveIn("client", "./shared", join(source, "island.ts"), dev.instance),
    ).resolves.toBeNull();

    dev.deliver("update", write("shared.ts", `${MARK}\nexport const shared = 1;`));

    expect(dev.reloads()).toBe(1);
    await expect(
      resolveIn("client", "./shared", join(source, "island.ts"), dev.instance),
    ).rejects.toThrow("Server-only module entered the browser graph: src/app/shared.ts");

    dev.deliver("update", write("shared.ts", `export const shared = 1;`));

    await expect(
      resolveIn("client", "./shared", join(source, "island.ts"), dev.instance),
    ).resolves.toBeNull();
  });

  it("invalidates the client modules of a module whose forbidden status flipped", () => {
    const dev = boot();
    const module = { id: "shared" };

    dev.environments.client.moduleGraph.getModulesByFile.mockImplementation((file: string) =>
      file === join(source, "shared.ts") ? new Set([module]) : undefined,
    );
    dev.deliver("update", write("shared.ts", `${MARK}\nexport const shared = 1;`));

    expect(dev.environments.client.moduleGraph.invalidateModule).toHaveBeenCalledWith(
      module,
      expect.anything(),
    );
  });

  it("does nothing for the plain-SSR control build", () => {
    const instance = strataServerComponents({
      root: dir,
      sourceDir: "src/app",
      generatedDir: "src/generated",
      enabled: false,
    });

    expect(
      (instance.hotUpdate as Hook).call(
        { environment: environment("client") },
        { type: "update", file: join(source, "island.ts"), timestamp: 1, server: {} },
      ),
    ).toBeUndefined();
  });
});

type EnvContext = ReturnType<typeof hookContext>;

function ownedFile(name: string): string {
  return join(app, name);
}

const LOWERED_PAGE = `import { Component } from "@angular/core";
import { __decorate } from "tslib";
let Page = class Page {};
Page = __decorate([Component({ selector: "app-page", template: "" })], Page);
export default Page;`;

const COMPILED_PAGE = `import * as i0 from "@angular/core";
class Page {}
Page.ɵcmp = i0.ɵɵdefineComponent({ type: Page });
export default Page;`;

function integrity(
  instance: ReturnType<typeof plugin>,
  environment: string,
  code: string,
  id: string,
) {
  return (instance.moduleParsed as Hook).call(hookContext(environment), {
    id,
    code,
    importedIds: [],
    dynamicallyImportedIds: [],
  });
}

describe("production compilation contract", () => {
  /**
   * A real Vite build of one library module that needs the Angular linker, with a stand-in for
   * Analog's linker placed as each major places it: no `enforce`, after Strata in the plugin list.
   */
  async function buildLibrary(linker: Plugin | undefined): Promise<void> {
    const dir = mkdtempSync(join(tmpdir(), "strata-aot-integrity-"));

    try {
      mkdirSync(join(dir, "src", "app"), { recursive: true });
      writeFileSync(join(dir, "library.js"), PARTIAL_LIBRARY);
      await build({
        root: dir,
        configFile: false,
        logLevel: "silent",
        build: { write: false, lib: { entry: join(dir, "library.js"), formats: ["es"] } },
        plugins: [
          strataServerComponents({
            root: dir,
            sourceDir: "src/app",
            generatedDir: "src/generated",
          }),
          linker,
        ],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const PARTIAL_LIBRARY = `const i0 = { ɵɵngDeclareComponent: (value) => value };
export const cmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0" });`;
  const link = (code: string) => code.replaceAll("ɵɵngDeclareComponent", "ɵɵdefineComponent");

  it("accepts a library linked by a default-order transform (Analog 2)", async () => {
    await expect(
      buildLibrary({ name: "linker", transform: (code) => ({ code: link(code), map: null }) }),
    ).resolves.toBeUndefined();
  });

  it('accepts a library linked by an `order: "post"` transform (Analog 3)', async () => {
    await expect(
      buildLibrary({
        name: "linker",
        transform: { order: "post", handler: (code) => ({ code: link(code), map: null }) },
      }),
    ).resolves.toBeUndefined();
  });

  it("fails the build of a library no transform linked", async () => {
    await expect(buildLibrary(undefined)).rejects.toThrow(
      /AOT integrity: "library\.js" .* 1 Angular partial declaration/s,
    );
  });

  it("fails a source-owned module whose Angular decorator was never compiled, naming it", () => {
    expect(() => integrity(plugin(), "ssr", LOWERED_PAGE, ownedFile("page.ts"))).toThrow(
      /AOT integrity: "src\/app\/page\.ts" \(ssr build\).*@Component Page/s,
    );
    expect(() => integrity(plugin(), "client", LOWERED_PAGE, ownedFile("page.ts"))).toThrow(
      /\(client build\)/,
    );
  });

  it("does not leak the absolute app location", () => {
    try {
      integrity(plugin(), "ssr", LOWERED_PAGE, ownedFile("page.ts"));
    } catch (error) {
      expect((error as Error).message).not.toContain(root);
    }
  });

  it("accepts compiled output and non-Angular modules", () => {
    expect(integrity(plugin(), "ssr", COMPILED_PAGE, ownedFile("page.ts"))).toBeUndefined();
    expect(integrity(plugin(), "ssr", "export const a = 1;", ownedFile("a.ts"))).toBeUndefined();
  });

  it("fails a dependency that still holds partial declarations, but ignores its decorators", () => {
    const dependency = join(root, "node_modules", "@acme", "widgets", "fesm2022", "widgets.mjs");

    expect(() =>
      integrity(plugin(), "ssr", `i0.ɵɵngDeclareComponent({ minVersion: "14.0.0" });`, dependency),
    ).toThrow(/Angular linker did not process this package/);
    expect(integrity(plugin(), "ssr", LOWERED_PAGE, dependency)).toBeUndefined();
  });

  it("applies to builds only", () => {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });

    (instance.config as Hook).call({}, {}, { command: "serve", mode: "development" });

    expect(integrity(instance, "ssr", LOWERED_PAGE, ownedFile("page.ts"))).toBeUndefined();
  });
});

describe("SSR failure contract import check", () => {
  const INSTALLED = "/app/node_modules/@strata-sc/server-components/dist/fesm2022/ssr/index.js";

  /** One `ssr` environment build: the modules it parsed, then `buildEnd`. Returns its warnings. */
  async function ssrBuild(
    imports: readonly string[],
    options: {
      enabled?: boolean;
      ssrFailureContract?: "warn" | "ignore";
      error?: Error;
      /** Code of further modules that import the installed entry, as Rolldown reports them. */
      codes?: readonly string[];
    } = {},
  ): Promise<string[]> {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
      ...(options.enabled === undefined ? {} : { enabled: options.enabled }),
      ...(options.ssrFailureContract ? { ssrFailureContract: options.ssrFailureContract } : {}),
    });
    const warnings: string[] = [];
    const context = { ...hookContext("ssr"), warn: (message: string) => warnings.push(message) };

    (instance.config as Hook).call({}, {}, { command: "build", mode: "production" });
    (instance.buildStart as Hook).call(context);
    (instance.moduleParsed as Hook).call(context, {
      id: join(root, "src", "main.server.ts"),
      importedIds: imports,
      dynamicallyImportedIds: [],
    });
    for (const [index, code] of (options.codes ?? []).entries()) {
      (instance.moduleParsed as Hook).call(context, {
        id: join(root, "src", `module-${String(index)}.ts`),
        importedIds: [INSTALLED],
        dynamicallyImportedIds: [],
        code,
      });
    }
    await ((instance.buildEnd as Hook).call(context, options.error) as Promise<void>);

    return warnings;
  }

  const WRAP = 'import { withStrataSsrFailureContract } from "@strata-sc/server-components/ssr";';
  const PROVIDE =
    'import { provideStrataSsrFailureHandler as provide } from "@strata-sc/server-components/ssr";';

  it("names the missing half when the SSR graph imports exactly one of the two", async () => {
    expect(await ssrBuild([], { codes: [WRAP] })).toEqual([ssrContractHalfWarning("provider")]);
    expect(await ssrBuild([], { codes: [PROVIDE] })).toEqual([ssrContractHalfWarning("wrapper")]);
    expect(await ssrBuild([], { codes: [WRAP, PROVIDE] })).toEqual([]);
    expect(
      await ssrBuild([], {
        codes: [
          WRAP,
          'export { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";',
        ],
      }),
    ).toEqual([]);
    expect(await ssrBuild([], { codes: [PROVIDE], ssrFailureContract: "ignore" })).toEqual([]);
  });

  it("makes no claim about halves when a module names the entry without listing names", async () => {
    for (const code of [
      'import * as ssr from "@strata-sc/server-components/ssr";',
      'export * from "@strata-sc/server-components/ssr";',
      'const ssr = await import("@strata-sc/server-components/ssr");',
      'import { withStrataSsrFailureContract } from "#ssr-alias";',
    ]) {
      expect(await ssrBuild([], { codes: [PROVIDE, code] }), code).toEqual([]);
    }
  });

  it("says what it read and what it cannot know about halves", () => {
    const warning = ssrContractHalfWarning("wrapper");

    expect(warning).toContain("imports provideStrataSsrFailureHandler()");
    expect(warning).toContain("no module in it imports withStrataSsrFailureContract()");
    expect(warning).toContain("every server render is refused at runtime with a generic HTTP 500");
    expect(warning).toContain("an import does not prove that a half runs");
  });

  it("warns once when the SSR graph has Server Components and never imports the entry", async () => {
    const warnings = await ssrBuild([join(app, "product.server-component.ts")]);

    expect(warnings).toEqual([ssrContractWarning(1)]);
  });

  it("says what it saw and what it cannot know", () => {
    const warning = ssrContractWarning(2);

    expect(warning).toContain("2 Server Components");
    expect(warning).toContain('no module in it imports "@strata-sc/server-components/ssr"');
    expect(warning).toContain("This is a statement about the imports of this build");
    expect(warning).toContain("does not know whether the application handles render failures");
    expect(warning).toContain("would not prove the contract is wired completely");
    expect(warning).toContain('ssrFailureContract: "ignore"');
    expect(ssrContractWarning(1)).toContain("1 Server Component and");
  });

  it.each([
    ["an installed copy bundled into the SSR graph", INSTALLED],
    ["a linked workspace copy", "/repo/packages/server-components/dist/fesm2022/ssr/index.js"],
    [
      "a Windows path",
      "C:\\app\\node_modules\\@strata-sc\\server-components\\dist\\fesm2022\\ssr\\index.js",
    ],
    ["a versioned load", `${INSTALLED}?v=1a2b3c`],
    ["the bare specifier of an externalized package", "@strata-sc/server-components/ssr"],
  ])("stays silent when a module imports the entry as %s", async (_, id) => {
    expect(isSsrContractEntry(id)).toBe(true);
    expect(await ssrBuild([id])).toEqual([]);
  });

  it.each([
    ["the runtime entry", "/app/node_modules/@strata-sc/server-components/dist/fesm2022/index.js"],
    [
      "the navigation entry",
      "/app/node_modules/@strata-sc/server-components/dist/fesm2022/navigation/index.js",
    ],
    ["another package's ssr entry", "/app/node_modules/other/dist/fesm2022/ssr/index.js"],
    ["an application file of the same name", "/app/src/ssr/index.js"],
  ])("does not mistake %s for the entry", async (_, id) => {
    expect(isSsrContractEntry(id)).toBe(false);
    expect(await ssrBuild([id])).toHaveLength(1);
  });

  it("is silent when the application opts out, the plugin is off or the build already failed", async () => {
    expect(await ssrBuild([], { ssrFailureContract: "ignore" })).toEqual([]);
    expect(await ssrBuild([], { enabled: false })).toEqual([]);
    expect(await ssrBuild([], { error: new Error("build failed") })).toEqual([]);
  });

  it("never warns from the client environment or the dev server", async () => {
    const instance = plugin();
    const warnings: string[] = [];
    const client = { ...hookContext("client"), warn: (message: string) => warnings.push(message) };

    (instance.buildStart as Hook).call(client);
    await ((instance.buildEnd as Hook).call(client) as Promise<void>);

    const dev = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });
    const ssr = { ...hookContext("ssr"), warn: (message: string) => warnings.push(message) };

    (dev.config as Hook).call({}, {}, { command: "serve", mode: "development" });
    (dev.buildStart as Hook).call(ssr);
    await ((dev.buildEnd as Hook).call(ssr) as Promise<void>);

    expect(warnings).toEqual([]);
  });

  it("starts each SSR build from nothing: an import seen by one build does not cover the next", async () => {
    const instance = plugin();
    const warnings: string[] = [];
    const context = { ...hookContext("ssr"), warn: (message: string) => warnings.push(message) };
    const build = async (imports: readonly string[]) => {
      (instance.buildStart as Hook).call(context);
      (instance.moduleParsed as Hook).call(context, {
        id: join(root, "src", "main.server.ts"),
        importedIds: imports,
        dynamicallyImportedIds: [],
      });
      await ((instance.buildEnd as Hook).call(context) as Promise<void>);
    };

    await build([INSTALLED]);
    expect(warnings).toEqual([]);
    await build([]);
    expect(warnings).toHaveLength(1);
  });

  it("warns through Vite's logger, which a host's swallowing onwarn cannot drop", async () => {
    // Analog 2.9.8 sets a `build.rollupOptions.onwarn` that never forwards, so
    // `this.warn` is lost in an Analog production build; the logger is not.
    const instance = plugin();
    const logged: string[] = [];
    const rollupWarnings: string[] = [];
    const context = {
      ...hookContext("ssr"),
      environment: { name: "ssr", logger: { warn: (message: string) => logged.push(message) } },
      warn: (message: string) => rollupWarnings.push(message),
    };

    (instance.config as Hook).call({}, {}, { command: "build", mode: "production" });
    (instance.buildStart as Hook).call(context);
    (instance.moduleParsed as Hook).call(context, {
      id: join(root, "src", "main.server.ts"),
      importedIds: [join(app, "product.server-component.ts")],
      dynamicallyImportedIds: [],
    });
    await ((instance.buildEnd as Hook).call(context) as Promise<void>);

    expect(logged).toEqual([ssrContractWarning(1)]);
    expect(rollupWarnings).toEqual([]);
  });

  it("refuses an unknown option value instead of silently not warning", () => {
    expect(() =>
      strataServerComponents({
        root,
        sourceDir: "src/app",
        generatedDir: "src/generated",
        ssrFailureContract: "off" as "ignore",
      }),
    ).toThrow('ssrFailureContract must be "warn" or "ignore"');
  });
});

describe("environment barrier", () => {
  function environmentContext(name: string): EnvContext {
    return hookContext(name);
  }

  const start = (instance: ReturnType<typeof plugin>, name: string) =>
    (instance.buildStart as Hook).call(environmentContext(name));
  const end = (instance: ReturnType<typeof plugin>, name: string) =>
    (instance.buildEnd as Hook).call(environmentContext(name)) as Promise<void>;

  it("holds the first environment to finish until the other has finished", async () => {
    const instance = plugin();
    const order: string[] = [];

    start(instance, "client");
    start(instance, "ssr");

    const client = end(instance, "client").then(() => order.push("client released"));

    // The client environment has reached buildEnd; the ssr one is still transforming.
    await Promise.resolve();
    await new Promise((_resolve) => setImmediate(_resolve));
    expect(order).toEqual([]);

    order.push("ssr finished");
    await end(instance, "ssr");
    await client;

    expect(order).toEqual(["ssr finished", "client released"]);
  });

  it("does not wait when one environment builds at a time", async () => {
    const instance = plugin();

    start(instance, "client");
    await end(instance, "client");
    start(instance, "ssr");
    await end(instance, "ssr");
  });

  it("is released by closeBundle when the other environment's build failed before buildEnd", async () => {
    const instance = plugin();

    start(instance, "client");
    start(instance, "ssr");

    const client = end(instance, "client");

    (instance.closeBundle as Hook).call(environmentContext("ssr"));
    await client;
  });

  it("does nothing outside a build", async () => {
    const instance = strataServerComponents({
      root,
      sourceDir: "src/app",
      generatedDir: "src/generated",
    });

    (instance.config as Hook).call({}, {}, { command: "serve", mode: "development" });
    start(instance, "client");
    start(instance, "ssr");
    await end(instance, "client");
  });
});
