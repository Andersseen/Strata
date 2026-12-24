import {
  cpSync,
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { observeCorrelation } from "../analog/lib/correlation.ts";
import { listFiles } from "../analog/lib/scan.ts";
import { observeStreaming, predatesStreamDisconnect } from "../analog/lib/streaming.ts";
import { run } from "../consumer/lib/exec.ts";
import type { CommandResult } from "../consumer/lib/exec.ts";
import { readManifest } from "../release/lib/packages.ts";

import { tscDeclarations } from "./lib/full-stack-declarations.ts";
import {
  FULL_STACK_MARKERS,
  FULL_STACK_SERVER_SOURCES,
  PRIVATE_CANARIES,
  SERVER_ONLY_MARKERS,
} from "./lib/full-stack-fixture.ts";
import {
  Abort,
  FULL_STACK_PACKAGES as PACKAGES,
  NOT_SOURCE,
  all,
  fixtureTemplate,
  copyInstalledTree,
  installFullStackConsumer,
  must,
  sanitize,
  sha256,
} from "./lib/full-stack-install.ts";
import {
  NotAvailable,
  activeCandidate,
  checkFrozenToolchain,
  collectToolchain,
  frozenMode,
  installAuxiliaryConsumer,
  installCandidate,
  registryMode,
  writeCapturedCandidate,
} from "./lib/full-stack-registry-install.ts";
import { routingBrowserSuite, routingSuite } from "./lib/full-stack-routing.ts";
import { httpSuite, islandSuite, navigationSuite } from "./lib/full-stack-verify.ts";
import { check, failureCount, finish, repoRoot, section } from "./lib/harness.ts";
import { moduleGraph } from "./lib/module-graph.ts";
import {
  installedVersion,
  isolatedEnv,
  restoreDir,
  snapshotDiffers,
  snapshotDir,
  startNodeServer,
  startWrangler,
} from "./lib/package-consumer.ts";
import type { RunningServer, Snapshot } from "./lib/package-consumer.ts";
import { checkPublicApi } from "./lib/public-api.ts";
import {
  ANALOG_CONTRACT_SINCE,
  analogContractSatisfied,
  analogDeclaresConstructorContract,
  installedAnalogContract,
  predatesSsrProtocol,
  ssrBridged,
} from "./lib/ssr-recipe-bridge.ts";
import { treeDigest } from "./lib/tree-digest.ts";
import { COMPATIBILITY_DATE } from "./lib/wrangler.ts";

/**
 * `pnpm test:full-stack-package-consumer`: do the PACKED @strata-sc/core,
 * @strata-sc/analog and @strata-sc/server-components work together in ONE
 * independent Analog application outside the Strata workspace?
 * (docs/archive/research/full-stack-external-consumer.md)
 *
 *   package builds → `pnpm pack` → three .tgz (the only connection)
 *   → OS temp directory → `npm install` → real Analog app with
 *       Strata controller → HTTP API → interactive Angular island
 *       server-only repository → @ServerComponent() → SSR HTML → hydrated island
 *   → tarball/install/dependency-graph integrity, declarations (TS 6 and 5.9),
 *     Node production build + SSR + hydration + navigation, server-only
 *     firewall, Cloudflare Pages build + local workerd.
 *
 * It never edits a package manifest, never publishes, and never resolves
 * anything from the repository: the consumer's own `node_modules` run every
 * command.
 */

const FROZEN = frozenMode();
const REGISTRY = registryMode() || FROZEN;
const TITLE = FROZEN
  ? "full-stack FROZEN-CANDIDATE consumer qualification"
  : REGISTRY
    ? "full-stack PUBLISHED-REGISTRY consumer qualification"
    : "full-stack packed-package consumer qualification";

const TS59_VERSION = "5.9.2";

const verdict = {
  install: false,
  controllerIntegration: false,
  serverComponents: false,
  island: false,
  routing: false,
  declarations59: false,
  declarations6: false,
  node: false,
  firewall: false,
  cloudflare: false,
  confidentiality: false,
  publicApi: false,
};

const timings: string[] = [];
const timeAsync = async <T>(label: string, work: () => Promise<T>): Promise<T> => {
  const started = performance.now();

  try {
    return await work();
  } finally {
    timings.push(`${label}: ${((performance.now() - started) / 1000).toFixed(1)} s`);
  }
};
const time = <T>(label: string, work: () => T): T => {
  const started = performance.now();

  try {
    return work();
  } finally {
    timings.push(`${label}: ${((performance.now() - started) / 1000).toFixed(1)} s`);
  }
};

const servers: RunningServer[] = [];
const tmpRoot = mkdtempSync(join(tmpdir(), "strata-full-stack-consumer-"));
const consumerDir = join(tmpRoot, "consumer");
const ts59Dir = join(tmpRoot, "consumer-ts59");
const emptyNpmrc = join(tmpRoot, "empty.npmrc");
const emptyGlobalNpmrc = join(tmpRoot, "empty-global.npmrc");
const env = isolatedEnv(emptyNpmrc, emptyGlobalNpmrc);

let notAvailable: NotAvailable | undefined;
let toolchain: Awaited<ReturnType<typeof collectToolchain>> | undefined;
let templateBefore: Snapshot | undefined;
let pristine: Snapshot | undefined;

/** The consumer's own `vite` binary (never the repository's). */
const vite = (args: readonly string[], extraEnv: NodeJS.ProcessEnv = {}): CommandResult =>
  run(process.execPath, [join(consumerDir, "node_modules", "vite", "bin", "vite.js"), ...args], {
    cwd: consumerDir,
    env: { ...env, ...extraEnv },
  });

function clean(): void {
  for (const dir of ["dist", "src/generated", ".nitro", ".angular"]) {
    rmSync(join(consumerDir, dir), { recursive: true, force: true });
  }
}

function build(label: string, extraEnv: NodeJS.ProcessEnv = {}): CommandResult {
  clean();

  return time(label, () => must(vite(["build"], extraEnv), label));
}

const dist = (...parts: string[]): string => join(consumerDir, "dist", ...parts);
const graphFiles = (dirs: readonly string[], skip: (file: string) => boolean = () => false) =>
  dirs
    .flatMap((dir) =>
      existsSync(dist(dir)) ? listFiles(dist(dir)).map((file) => `${dir}/${file}`) : [],
    )
    .filter((file) => !skip(file));
const filesWith = (files: readonly string[], needle: string): string[] =>
  files.filter((file) => readFileSync(dist(file), "utf8").includes(needle));

/** Source paths named by the `.map` files among `files`. */
function mapSources(files: readonly string[]): string[] {
  return files
    .filter((file) => file.endsWith(".map"))
    .flatMap(
      (file) =>
        (JSON.parse(readFileSync(dist(file), "utf8")) as { sources?: string[] }).sources ?? [],
    );
}

try {
  writeFileSync(emptyNpmrc, "");
  writeFileSync(emptyGlobalNpmrc, "");
  templateBefore = snapshotDir(fixtureTemplate, () => false);
  if (
    process.env["STRATA_ADVERSARIAL_SOURCE_PATH"] &&
    process.env["STRATA_ADVERSARIAL_SOURCE_DIGEST"]
  ) {
    const sourcePath = join(fixtureTemplate, process.env["STRATA_ADVERSARIAL_SOURCE_PATH"]);
    const digest = sha256(sourcePath);
    check(
      "adversarial production build is tied to the intended mutated source digest",
      digest === process.env["STRATA_ADVERSARIAL_SOURCE_DIGEST"],
      `${digest} expected ${process.env["STRATA_ADVERSARIAL_SOURCE_DIGEST"]}`,
    );
    console.log(`adversarial source digest: ${digest}`);
  }

  // ------------------------------------------------------------------------

  const tool = installCandidate({ tmpRoot, consumerDir, env, time }, installFullStackConsumer);
  const { consumerManifest, manifests } = tool;

  pristine = tool.pristine;
  verdict.install = tool.ok;

  if (REGISTRY) {
    toolchain = await collectToolchain(consumerDir, env);
    console.log(`toolchain: ${JSON.stringify(toolchain)}`);
    verdict.install = checkFrozenToolchain(toolchain) && verdict.install;
  }

  // ------------------------------------------------------------------------
  section("Opt-in SSR failure contract source (installed /ssr entry or pre-entry recipe)");

  const bridged = ssrBridged(consumerDir);
  const installedServerComponents = JSON.parse(
    readFileSync(
      join(consumerDir, "node_modules", "@strata-sc", "server-components", "package.json"),
      "utf8",
    ),
  ) as { version: string; exports?: Record<string, unknown> };
  const installedHasSsr = !!installedServerComponents.exports?.["./ssr"];

  verdict.install =
    check(
      bridged
        ? `@strata-sc/server-components@${installedServerComponents.version} has no /ssr entry, so the run uses the consumer-owned recipe (registry bridge)`
        : `the fixture imports the opt-in contract from the INSTALLED @strata-sc/server-components@${installedServerComponents.version}/ssr`,
      bridged ? !installedHasSsr && REGISTRY : installedHasSsr,
      `bridged=${bridged} installedHasSsr=${installedHasSsr} registry=${REGISTRY}`,
    ) && verdict.install;

  // ------------------------------------------------------------------------
  section("Declaration portability (TypeScript 6 and 5.9, skipLibCheck: false)");

  const ssrMigration = !bridged && !predatesSsrProtocol(installedServerComponents.version);
  const installedAnalog = JSON.parse(
    readFileSync(join(consumerDir, "node_modules", "@strata-sc", "analog", "package.json"), "utf8"),
  ) as { version: string };
  // S-1/S-2 (docs/archive/research/pre-rc0-consolidation.md): source-packed candidates must compile the
  // README's constructor-injection example from installed declarations; an older published
  // tuple cannot, so only its absence is reported.
  // The version cannot say it: a source-packed candidate keeps the manifest version until Release
  // applies its Changeset. The installed declarations do.
  const analogConstructorContract = analogDeclaresConstructorContract(
    join(consumerDir, "node_modules", "@strata-sc", "analog"),
  );
  if (!REGISTRY) {
    check(
      `the source-packed @strata-sc/analog ${installedAnalog.version} carries the S-1/S-2 contract`,
      analogConstructorContract,
    );
  } else {
    // A published version at or after 0.13.0, prereleases included, must declare it: its absence is
    // a defect of that artifact, not a reason to skip the example.
    const presence = installedAnalogContract(
      join(consumerDir, "node_modules", "@strata-sc", "analog"),
    );

    check(
      presence.required
        ? `published @strata-sc/analog ${installedAnalog.version} (${ANALOG_CONTRACT_SINCE} or later) declares the S-1/S-2 contract`
        : `published @strata-sc/analog ${installedAnalog.version} predates the S-1/S-2 contract (${ANALOG_CONTRACT_SINCE}): its example is not compiled`,
      analogContractSatisfied(presence),
      `declared=${presence.declared} required=${presence.required}`,
    );
  }
  const ts6 = tscDeclarations(consumerDir, "TypeScript 6", env, {
    ssrEntry: !bridged,
    ssrMigration,
    analogConstructorContract,
  });

  check("TypeScript 6.0.3 is the declaration consumer", ts6.version === "6.0.3", ts6.version);
  verdict.declarations6 = ts6.ok && ts6.version === "6.0.3";

  mkdirSync(join(ts59Dir, "src", "check"), { recursive: true });
  for (const file of [
    "tsconfig.check.json",
    "tsconfig.check.server.json",
    "tsconfig.check.authorization-server.json",
    "tsconfig.check.authorization-component.json",
    "src/check/fetch-event.d.ts",
    "src/server/strata/tenant-authorization.ts",
    "src/server/strata/protected.controller.ts",
    "src/app/products/protected.server-component.ts",
    "src/app/products/protected-tenant-island.component.ts",
    "src/check/declarations.ts",
    "src/check/controller-declarations.ts",
    "src/check/http-contract-example.ts",
    "src/check/api-boundary-example.ts",
    "src/check/stream-example.ts",
    "src/check/correlation-example.ts",
    ...(bridged
      ? []
      : [
          "tsconfig.check.analog-ssr.json",
          "src/check/ssr-failure-example.ts",
          "src/check/ssr-failure-analog.ts",
        ]),
    ...(ssrMigration ? ["tsconfig.check.ssr-migration.json", "src/check/ssr-migration.ts"] : []),
    ...(analogConstructorContract
      ? ["tsconfig.check.analog-contract.json", "src/check/analog-contract-example.ts"]
      : []),
  ]) {
    const destination = join(ts59Dir, file);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(join(consumerDir, file), destination);
  }
  writeFileSync(
    join(ts59Dir, "package.json"),
    `${JSON.stringify(
      {
        name: "strata-full-stack-declarations-ts59",
        private: true,
        type: "module",
        dependencies: {
          ...Object.fromEntries(PACKAGES.map((p) => [p.name, tool.specs.get(p.name)!])),
          ...Object.fromEntries(
            [
              "@analogjs/router",
              "@angular/core",
              "@angular/common",
              "@angular/compiler",
              "@angular/platform-browser",
              "@angular/platform-server",
              "@angular/router",
              "h3",
              "rxjs",
              "tslib",
            ].map((name) => [name, consumerManifest.dependencies[name]]),
          ),
          vite: consumerManifest.devDependencies["vite"],
          zod: consumerManifest.dependencies["zod"],
          "@types/node": consumerManifest.devDependencies["@types/node"],
          typescript: TS59_VERSION,
        },
      },
      null,
      2,
    )}\n`,
  );
  if (process.env["STRATA_FULL_STACK_REUSE_ROOT"]) {
    const seedTypeConsumer = join(process.env["STRATA_FULL_STACK_REUSE_ROOT"], "consumer-ts59");
    cpSync(join(seedTypeConsumer, "package-lock.json"), join(ts59Dir, "package-lock.json"));
    copyInstalledTree(join(seedTypeConsumer, "node_modules"), join(ts59Dir, "node_modules"));
    console.log(`reused verified TypeScript 5.9 install from ${seedTypeConsumer}`);
  } else {
    verdict.install =
      installAuxiliaryConsumer({ tree: "consumer-ts59", dir: ts59Dir, env, time }) &&
      verdict.install;
  }

  const ts59 = tscDeclarations(ts59Dir, "TypeScript 5.9", env, {
    ssrEntry: !bridged,
    ssrMigration,
    analogConstructorContract,
  });

  check(
    `TypeScript ${TS59_VERSION} is the declaration consumer`,
    ts59.version === TS59_VERSION,
    ts59.version,
  );
  verdict.declarations59 = ts59.ok && ts59.version === TS59_VERSION;

  // ------------------------------------------------------------------------
  section("Public API surface (installed declarations, runtime exports, reviewed baseline)");

  verdict.publicApi = checkPublicApi(consumerDir, env, REGISTRY ? "registry" : "packed", [
    ...(bridged ? [["@strata-sc/server-components", "./ssr"] as const] : []),
    // A published analog older than the S-1/S-2 contract lacks this one type export; a
    // source-packed candidate must carry it.
    ...(REGISTRY && !analogConstructorContract
      ? [["@strata-sc/analog", ".", "ControllerConstructor"] as const]
      : []),
  ]);

  // ------------------------------------------------------------------------
  section("External production build (Node): graph separation");

  build("consumer `vite build`");

  const surrogate = join(
    consumerDir,
    "src",
    "generated",
    "server-components",
    "products",
    "product-details.server-component.ts",
  );

  check(
    "the Server Component surrogate is generated inside the EXTERNAL app",
    existsSync(surrogate),
  );
  check(
    "the surrogate imports the runtime as `@strata-sc/server-components`, never a path",
    /from "@strata-sc\/server-components";/.test(readFileSync(surrogate, "utf8")) &&
      !readFileSync(surrogate, "utf8").includes(repoRoot),
  );

  const browserDirs = ["client", "analog/public"] as const;
  const browser = graphFiles(browserDirs);
  const server = graphFiles(["analog/server", "ssr"]);
  const browserJs = browser.filter((f) => f.endsWith(".js"));
  const serverJs = server.filter((f) => /\.(m?js)$/.test(f));
  const graphOk: boolean[] = [];

  for (const marker of PRIVATE_CANARIES) {
    graphOk.push(
      check(
        `${marker}: absent from every browser file, source map included`,
        filesWith(browser, marker).length === 0,
        filesWith(browser, marker).join(", "),
      ),
    );
  }
  for (const marker of SERVER_ONLY_MARKERS) {
    graphOk.push(
      check(
        `${marker}: present in the Node server graph (positive control)`,
        filesWith(serverJs, marker).length > 0,
      ),
    );
  }

  const browserSources = mapSources(browser);
  const serverSourcesInBrowser = browserSources.filter(
    (source) =>
      FULL_STACK_SERVER_SOURCES.some(
        (file) => source.endsWith(file) && !source.includes("/generated/"),
      ) || /@strata-sc\/(core|analog)\/|\/src\/server\//.test(source),
  );

  console.log(`browser source maps: ${browserSources.length} sources`);
  graphOk.push(
    check("browser source maps exist (the graph check is not vacuous)", browserSources.length > 20),
    check(
      "browser source maps name none of the consumer's server files and neither @strata-sc/core nor @strata-sc/analog",
      serverSourcesInBrowser.length === 0,
      serverSourcesInBrowser.join(", "),
    ),
    check(
      "browser source maps include the island and the generated surrogate, and the packed server-components runtime",
      browserSources.some((s) => s.endsWith("product-availability.component.ts")) &&
        browserSources.some((s) =>
          s.includes("generated/server-components/products/product-details.server-component.ts"),
        ) &&
        browserSources.some((s) =>
          s.includes("node_modules/@strata-sc/server-components/dist/fesm2022/"),
        ) &&
        !browserSources.some((s) => /packages\/server-components|\/Strata\//.test(s)),
    ),
    check(
      "no controller, adapter or registration code in any browser script",
      ["registerControllers", "getControllerDefinition", "ProductsController", "nitropack"].every(
        (needle) => filesWith(browserJs, needle).length === 0,
      ),
    ),
    check(
      "the opt-in /ssr entry stays server-side: no browser file or source map carries it, the Node server graph does",
      !browserSources.some((s) =>
        /server-components\/dist\/fesm2022\/ssr\/|ssr-failure-contract/.test(s),
      ) &&
        filesWith(browser, "[strata:ssr]").length === 0 &&
        filesWith(serverJs, "[strata:ssr]").length > 0,
      filesWith(browser, "[strata:ssr]").join(", "),
    ),
    check(
      `${FULL_STACK_MARKERS.client}: present in the browser graph (positive control)`,
      filesWith(browserJs, FULL_STACK_MARKERS.client).length > 0,
    ),
  );

  const serverMaps = mapSources(server);

  graphOk.push(
    check(
      "server output includes the consumer's server-only Angular sources (source-map positive control)",
      ["product.repository.ts", "server-helper.ts", "product-details.server-component.ts"].every(
        (file) => serverMaps.some((s) => s.endsWith(file)),
      ),
    ),
  );

  const controllerChunks = filesWith(serverJs, "ProductsController");
  const controllerSource = controllerChunks.map((f) => readFileSync(dist(f), "utf8")).join("\n");

  graphOk.push(
    check(
      "the controller is in the Nitro server bundle, lowered from STANDARD decorators (no legacy __decorate, no reflect-metadata)",
      controllerChunks.length > 0 &&
        /__decorateElement|__esDecorate/.test(controllerSource) &&
        !/__decorate\(|__metadata\(|Reflect\.metadata|reflect-metadata/.test(controllerSource),
      controllerChunks.join(", "),
    ),
  );

  // ------------------------------------------------------------------------
  section("Production Node server: controller API, SSR, hydration, interaction, navigation");

  const node = await timeAsync("start production server", () => startNodeServer(consumerDir, env));

  servers.push(node);

  const nodeHttp = await httpSuite(node.baseUrl, "node", {
    lifecycle: true,
    log: () => node.output(),
    keepAliveAfter413: true,
    ...(analogConstructorContract ? { requestOrigin: { rawHost: true } } : {}),
  });
  const nodeIsland = await islandSuite(node.baseUrl, "node");
  const nodeNavigation = await navigationSuite(node.baseUrl, "node");
  const nodeRouting = [
    ...(await routingSuite(node.baseUrl, "node", { lifecycle: true, log: () => node.output() })),
    ...(await routingBrowserSuite(node.baseUrl, "node")),
  ];

  const nodeStreaming: boolean[] = [];

  await observeStreaming(
    node.baseUrl,
    "node",
    (name, passed, detail) => {
      nodeStreaming.push(check(name, passed, detail));

      return passed;
    },
    undefined,
    {
      // A source-packed candidate still carries the published version number, so only a tuple
      // installed from the registry can predate the fix.
      disconnectEndsBody: !(
        registryMode() &&
        predatesStreamDisconnect(installedVersion(consumerDir, "@strata-sc/analog"))
      ),
    },
  );

  const nodeCorrelation: boolean[] = [];

  await observeCorrelation(node.baseUrl, "node", (name, passed, detail) => {
    nodeCorrelation.push(check(name, passed, detail));

    return passed;
  });

  await node.stop();
  servers.length = 0;

  const nodeAll = [
    ...nodeStreaming,
    ...nodeCorrelation,
    ...nodeHttp.controller,
    ...nodeHttp.serverComponents,
    ...nodeIsland.ok,
    ...nodeNavigation,
    ...nodeRouting,
    ...graphOk,
  ];

  verdict.node = all(nodeAll);
  verdict.controllerIntegration = all(nodeHttp.controller);
  verdict.serverComponents = all(nodeHttp.serverComponents);
  verdict.island = all([...nodeIsland.ok, ...nodeNavigation]);
  verdict.routing = all(nodeRouting);
  verdict.confidentiality = all(graphOk) && all(nodeIsland.ok);

  // ------------------------------------------------------------------------
  section("server-only firewall from the installed plugin (production build)");

  const firewall: boolean[] = [];
  const island = join(consumerDir, "src", "app", "products", "product-availability.component.ts");

  restoreDir(consumerDir, pristine, NOT_SOURCE);
  writeFileSync(
    island,
    `import { ProductRepository } from "./product.repository";\n${readFileSync(
      island,
      "utf8",
    ).replace(
      "protected readonly marker = CLIENT_MARKER;",
      "protected readonly marker = CLIENT_MARKER;\n  protected readonly leak = ProductRepository.name;",
    )}`,
  );
  clean();

  const illegal = vite(["build"]);
  const output = sanitize(`${illegal.stdout}\n${illegal.stderr}`);

  firewall.push(
    check(
      "an island importing the server-only repository fails the production build",
      illegal.status !== 0,
      output.slice(-600),
    ),
    check(
      "the diagnostic comes from the installed plugin and names the consumer importer and the fix",
      /\[strata\] Server-only module entered the browser graph: src\/app\/products\/product\.repository\.ts/.test(
        output,
      ) &&
        /Imported from: src\/app\/products\/product-availability\.component\.ts/.test(output) &&
        /Move the dependency behind the Server Component boundary/.test(output),
      output.match(/\[strata\][^\n]*/)?.[0] ?? "",
    ),
    check(
      "the diagnostic prints no marker, no repository path and no module contents",
      PRIVATE_CANARIES.every((c) => !output.includes(c)) && !output.includes(repoRoot),
    ),
  );
  restoreDir(consumerDir, pristine, NOT_SOURCE);
  clean();

  const restoredProblems = snapshotDiffers(consumerDir, pristine, NOT_SOURCE);

  firewall.push(
    check(
      "the consumer sources are back to their original bytes after the failing scenario",
      restoredProblems.length === 0,
      restoredProblems.join(", "),
    ),
  );
  verdict.firewall = all(firewall);

  // ------------------------------------------------------------------------
  section("External Cloudflare Pages build and workerd (consumer-installed wrangler)");

  const cfOk: boolean[] = [];

  build("consumer `vite build` with BUILD_PRESET=cloudflare-pages", {
    BUILD_PRESET: "cloudflare-pages",
  });

  const nitroMeta = JSON.parse(readFileSync(dist("analog", "nitro.json"), "utf8")) as {
    preset?: string;
  };
  const workerDir = dist("analog", "public", "_worker.js");
  const worker = moduleGraph(workerDir, "index.js");
  const workerJs = worker.modules.map((module) => `analog/public/_worker.js/${module}`);
  const publicAssets = graphFiles(["analog/public", "client"], (file) =>
    file.startsWith("analog/public/_worker.js/"),
  );

  console.log(
    `Worker: ${worker.modules.length} reachable modules; compatibility date ${COMPATIBILITY_DATE}; flags: (none; nodejs_compat NOT enabled)`,
  );
  cfOk.push(
    check(
      "the build resolves the cloudflare-pages preset",
      nitroMeta.preset === "cloudflare-pages",
      String(nitroMeta.preset),
    ),
    check(
      "a Worker was built (analog/public/_worker.js/index.js)",
      existsSync(join(workerDir, "index.js")),
    ),
  );
  for (const marker of SERVER_ONLY_MARKERS) {
    cfOk.push(
      check(
        `${marker}: in the Worker graph`,
        workerJs.some((file) => readFileSync(dist(file), "utf8").includes(marker)),
      ),
    );
  }
  for (const marker of PRIVATE_CANARIES) {
    cfOk.push(
      check(
        `${marker}: absent from the public browser assets and maps`,
        filesWith(publicAssets, marker).length === 0,
        filesWith(publicAssets, marker).join(", "),
      ),
    );
  }

  const publicSources = mapSources(publicAssets);

  cfOk.push(
    check(
      "public source maps name none of the consumer's server files, @strata-sc/core or @strata-sc/analog",
      !publicSources.some(
        (source) =>
          FULL_STACK_SERVER_SOURCES.some(
            (file) => source.endsWith(file) && !source.includes("/generated/"),
          ) || /@strata-sc\/(core|analog)\/|\/src\/server\//.test(source),
      ),
    ),
    check(
      "the Worker's unresolved imports are not Node built-ins (nodejs_compat is not enabled)",
      worker.externals.every(({ specifier }) => specifier.startsWith("node:") === false),
      worker.externals.map((e) => e.specifier).join(", "),
    ),
  );

  const wrangler = await timeAsync("start wrangler pages dev", () =>
    startWrangler(consumerDir, env, "/products/42"),
  );

  servers.push(wrangler);
  console.log(`wrangler (consumer-installed): ${installedVersion(consumerDir, "wrangler")}`);

  const cfHttp = await httpSuite(wrangler.baseUrl, "workerd", {
    lifecycle: true,
    log: () => wrangler.output(),
    ...(analogConstructorContract ? { requestOrigin: { rawHost: false } } : {}),
  });
  const cfIsland = await islandSuite(wrangler.baseUrl, "workerd");
  const cfNavigation = await navigationSuite(wrangler.baseUrl, "workerd");
  const cfRouting = [
    ...(await routingSuite(wrangler.baseUrl, "workerd", {
      lifecycle: true,
      log: () => wrangler.output(),
    })),
    ...(await routingBrowserSuite(wrangler.baseUrl, "workerd")),
  ];

  const cfStreaming: boolean[] = [];

  await observeStreaming(
    wrangler.baseUrl,
    "workerd",
    (name, passed, detail) => {
      cfStreaming.push(check(name, passed, detail));

      return passed;
    },
    () => wrangler.output(),
  );

  const cfCorrelation: boolean[] = [];

  await observeCorrelation(wrangler.baseUrl, "workerd", (name, passed, detail) => {
    cfCorrelation.push(check(name, passed, detail));

    return passed;
  });

  cfOk.push(
    ...cfStreaming,
    ...cfCorrelation,
    ...cfHttp.controller,
    ...cfHttp.serverComponents,
    ...cfIsland.ok,
    ...cfNavigation,
    ...cfRouting,
    check(
      "workerd: no code-generation or JIT error in the runtime log",
      !/Code generation from strings disallowed|JIT compilation|needs to be compiled using the JIT/.test(
        sanitize(wrangler.output()),
      ),
      sanitize(wrangler.output()).slice(-600),
    ),
  );
  await wrangler.stop();
  servers.length = 0;
  verdict.cloudflare = all(cfOk);

  // ------------------------------------------------------------------------
  section("The template and the packages are untouched");

  const templateNow = snapshotDiffers(fixtureTemplate, templateBefore, () => false);

  check(
    "the fixture template in the repository is unchanged",
    templateNow.length === 0,
    templateNow.join(", "),
  );
  check(
    "no package manifest changed during the qualification",
    PACKAGES.every(
      (pkg, index) =>
        readManifest(join(repoRoot, pkg.dir)).version === manifests[index]!.manifest.version,
    ),
  );
} catch (error) {
  if (error instanceof NotAvailable) {
    notAvailable = error;
  } else if (!(error instanceof Abort)) {
    check(
      "the qualification ran to completion",
      false,
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
  }
} finally {
  for (const server of servers) await server.stop().catch(() => undefined);

  console.log(`\ntimings: ${timings.join("; ")}`);

  if (process.env["STRATA_KEEP_CONSUMER"] === "1") {
    console.log(`kept: ${tmpRoot}`);
    if (process.env["GITHUB_ENV"])
      appendFileSync(process.env["GITHUB_ENV"], `STRATA_ADVERSARIAL_REUSE_ROOT=${tmpRoot}\n`);
  } else {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
}

if (notAvailable) {
  console.log(`\nPUBLISHED-REGISTRY: NOT AVAILABLE — ${notAvailable.missing.join(", ")}`);
  console.log(
    "A selected version is not on the npm registry. This is not a runtime qualification failure and not a GO; nothing was substituted.",
  );
  process.exit(3);
}

section("Verdict");
if (FROZEN) {
  console.log(
    `frozen candidate: ${activeCandidate()?.record.id ?? "(none)"}; tested source ${run("git", ["rev-parse", "HEAD"], { cwd: repoRoot }).stdout.trim()}`,
  );
}
if (REGISTRY && !FROZEN && toolchain) {
  writeCapturedCandidate({
    passed: failureCount() === 0 && Object.values(verdict).every(Boolean),
    toolchain,
    sourceSha: run("git", ["rev-parse", "HEAD"], { cwd: repoRoot }).stdout.trim(),
    fixtureSourceDigest: treeDigest(fixtureTemplate, (file) => file === "package.json"),
  });
}
check(
  `external ${REGISTRY ? "published-registry" : "packed-package"} installation`,
  verdict.install,
);
check("declaration portability (TypeScript 5.9.2)", verdict.declarations59);
check("declaration portability (TypeScript 6)", verdict.declarations6);
check("public API surface (declarations = runtime = reviewed baseline)", verdict.publicApi);
check("Core + Analog controller integration (Node)", verdict.controllerIntegration);
check("Server Components integration (Node)", verdict.serverComponents);
check("interactive island + controller HTTP API + navigation (Node)", verdict.island);
check(
  "HTTP routing and API boundary contract (Node production + workerd)",
  verdict.routing && verdict.cloudflare,
);
check("Node production consumer", verdict.node);
check("server-only firewall from the installed plugin", verdict.firewall);
check("Cloudflare/workerd consumer", verdict.cloudflare);
check("graph confidentiality", verdict.confidentiality);

finish(TITLE);
