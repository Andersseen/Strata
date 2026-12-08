import { describe, expect, it } from "vitest";

import { compareContents } from "./artifact-equivalence.ts";
import { buildInputs, inputDrift, lockClosure, parseLock } from "./build-inputs.ts";
import type { InputReader } from "./build-inputs.ts";
import { plannedPublishes, releaseManifestProblems } from "./release-manifest.ts";
import type { ReleaseManifest } from "./release-manifest.ts";

/** Positive and negative controls of the stable-promotion equivalence contract (SPEC-006). */

const lock = (over: Record<string, string> = {}): string => {
  const v = { compiler: "22.2.7", integrity: "sha512-aaa", app: "1.0.0", dep: "2.0.0", ...over };

  return `lockfileVersion: '9.0'

importers:

  .:
    devDependencies:
      typescript:
        specifier: 6.0.3
        version: 6.0.3
      eslint:
        specifier: 10.0.0
        version: ${v.app}

  packages/core:
    devDependencies:
      '@angular/compiler':
        specifier: ^22.0.0
        version: ${v.compiler}(typescript@6.0.3)
      '@strata-sc/other':
        specifier: workspace:*
        version: link:../other

packages:

  '@angular/compiler@${v.compiler}':
    resolution: {integrity: sha512-compiler}

  eslint@${v.app}:
    resolution: {integrity: sha512-eslint}

  string-width@${v.dep}:
    resolution: {integrity: ${v.integrity}}

  typescript@6.0.3:
    resolution: {integrity: sha512-ts}

snapshots:

  '@angular/compiler@${v.compiler}(typescript@6.0.3)':
    dependencies:
      width-alias: string-width@${v.dep}

  eslint@${v.app}: {}

  string-width@${v.dep}: {}

  typescript@6.0.3: {}
`;
};

const FILES: Record<string, string> = {
  "package.json": JSON.stringify({
    packageManager: "pnpm@10.30.1",
    scripts: { build: "turbo run build", lint: "eslint ." },
    devDependencies: { typescript: "6.0.3" },
  }),
  "pnpm-lock.yaml": lock(),
  "pnpm-workspace.yaml": "packages: []",
  "tsconfig.base.json": "{}",
  "turbo.json": "{}",
  ".github/workflows/release.yml": 'node-version: "22.23.1"',
  "packages/core/package.json": JSON.stringify({
    name: "c",
    version: "1.0.0-rc.0",
    scripts: { build: "vite build" },
  }),
  "packages/core/src/index.ts": "export const a = 1;",
  "packages/core/vite.config.ts": "export default {};",
  "packages/core/CHANGELOG.md": "log",
  "apps/www/main.ts": "app",
};

const reader = (changes: Record<string, string> = {}): InputReader => {
  const files = { ...FILES, ...changes };

  return {
    read: (_ref, path) => files[path] ?? null,
    list: (_ref, paths) =>
      Object.entries(files)
        .filter(([path]) => paths.some((dir) => path.startsWith(`${dir}/`)))
        .map(([path, blob]) => ({ path, blob })),
  };
};
const driftOf = (changes: Record<string, string>): string[] =>
  inputDrift(
    buildInputs("a", ["packages/core"], reader()),
    buildInputs("b", ["packages/core"], reader(changes)),
  );
const manifest = (change: Record<string, unknown>): string =>
  JSON.stringify({ ...JSON.parse(FILES["packages/core/package.json"]!), ...change });

describe("build inputs", () => {
  it("follows the lockfile through aliases and skips workspace links", () => {
    const closure = lockClosure(parseLock(lock()), [{ importer: "packages/core" }]);

    expect([...closure.keys()].sort()).toEqual(["@angular/compiler@22.2.7", "string-width@2.0.0"]);
  });

  it("fails closed on a lockfile it cannot read", () => {
    expect(() => parseLock("lockfileVersion: '6.0'")).toThrow();
    expect(() => lockClosure(parseLock(lock()), [{ importer: "packages/gone" }])).toThrow();
  });

  it.each([
    ["versioning", { "packages/core/package.json": manifest({ version: "1.0.0" }) }],
    ["a changelog", { "packages/core/CHANGELOG.md": "new" }],
    ["an application", { "apps/www/main.ts": "changed" }],
    ["a non-build root dependency", { "pnpm-lock.yaml": lock({ app: "11.0.0" }) }],
    [
      "a non-build root script",
      { "package.json": FILES["package.json"]!.replace("eslint .", "eslint src") },
    ],
  ])("is unchanged by %s", (_name, changes) => {
    expect(driftOf(changes)).toEqual([]);
  });

  it.each([
    ["root compiler configuration", { "tsconfig.base.json": '{"compilerOptions":{}}' }],
    ["the compiler version", { "pnpm-lock.yaml": lock({ compiler: "22.3.0" }) }],
    ["a transitive resolution", { "pnpm-lock.yaml": lock({ dep: "2.0.1" }) }],
    ["a dependency's integrity", { "pnpm-lock.yaml": lock({ integrity: "sha512-bbb" }) }],
    [
      "a package build script",
      { "packages/core/package.json": manifest({ scripts: { build: "x" } }) },
    ],
    [
      "the root build script",
      { "package.json": FILES["package.json"]!.replace("turbo run build", "x") },
    ],
    ["a package build config", { "packages/core/vite.config.ts": "export default { build: {} };" }],
    ["workspace configuration", { "pnpm-workspace.yaml": "packages: [x]" }],
    [
      "the package manager",
      { "package.json": FILES["package.json"]!.replace("10.30.1", "10.31.0") },
    ],
    ["the publishing Node version", { ".github/workflows/release.yml": 'node-version: "24"' }],
    ["a new npm configuration file", { ".npmrc": "x=1" }],
    ["package source", { "packages/core/src/index.ts": "export const a = 2;" }],
  ])("drifts with %s", (_name, changes) => {
    expect(driftOf(changes)).not.toEqual([]);
  });
});

const content = (files: Record<string, string>): Map<string, Buffer> =>
  new Map(Object.entries(files).map(([path, text]) => [path, Buffer.from(text)]));
const STAMP = (v: string): string =>
  `i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "${v}" });`;
const tarball = (version: string, over: Record<string, string> = {}): Map<string, Buffer> =>
  content({
    "package.json": JSON.stringify({
      name: "@strata-sc/core",
      version,
      dependencies: { "@strata-sc/x": version },
    }),
    "dist/index.js": `export const STRATA_VERSION = "${version}";`,
    "dist/index.d.ts": "export declare const STRATA_VERSION: string;",
    "dist/link.js": STAMP("22.2.7"),
    "CHANGELOG.md": version,
    ...over,
  });
const compare = (over: Record<string, string> = {}): string[] =>
  compareContents(tarball("1.0.0-rc.0"), tarball("1.0.0", over), {
    name: "@strata-sc/core",
    qualified: "1.0.0-rc.0",
    proposed: "1.0.0",
  });

describe("stable artifact equivalence", () => {
  it("allows exactly versioning", () => {
    expect(compare()).toEqual([]);
  });

  it.each([
    ["JavaScript", { "dist/index.js": 'export const STRATA_VERSION = "1.0.0"; run();' }],
    ["declarations", { "dist/index.d.ts": "export declare const STRATA_VERSION: unknown;" }],
    ["an added file", { "dist/extra.js": "" }],
    [
      "a new dependency",
      {
        "package.json": JSON.stringify({
          name: "@strata-sc/core",
          version: "1.0.0",
          dependencies: { "@strata-sc/x": "1.0.0", left: "1" },
        }),
      },
    ],
    [
      "a misaligned internal pin",
      {
        "package.json": JSON.stringify({
          name: "@strata-sc/core",
          version: "1.0.0",
          dependencies: { "@strata-sc/x": "1.0.0-rc.0" },
        }),
      },
    ],
  ])("rejects a change to %s", (_name, over) => {
    expect(compare(over)).not.toEqual([]);
  });

  it("reports a moved Angular compiler stamp as a difference, not as harmless", () => {
    expect(compare({ "dist/link.js": STAMP("22.3.0") })).toEqual([
      "@strata-sc/core: dist/link.js differs (Angular compiler version stamp: another compiler built it)",
    ]);
  });
});

describe("publication binding", () => {
  const recorded: ReleaseManifest = {
    schema: 1,
    commit: "c".repeat(40),
    version: "1.0.0",
    runId: "7",
    runAttempt: "1",
    node: "v22",
    inputsDigest: "d",
    packages: [
      { name: "@strata-sc/core", version: "1.0.0", file: "packages/c.tgz", integrity: "sha512-x" },
    ],
  };
  const execution = { commit: recorded.commit, runId: "7", runAttempt: "2" };
  const plan = [{ name: "@strata-sc/core", version: "1.0.0", file: "packages/c.tgz" }];
  const check = (e = execution, p = plan, integrity: string | null = "sha512-x"): string[] =>
    releaseManifestProblems(recorded, e, p, () => integrity);

  it("accepts the verified artifacts of this execution", () => {
    expect(check()).toEqual([]);
  });

  it.each([
    ["another commit", () => check({ ...execution, commit: "d".repeat(40) })],
    ["another run", () => check({ ...execution, runId: "8" })],
    ["changed bytes", () => check(execution, plan, "sha512-y")],
    ["a missing tarball", () => check(execution, plan, null)],
    [
      "an unverified package",
      () => check(execution, [...plan, { name: "z", version: "1", file: "z" }]),
    ],
    ["an empty plan", () => check(execution, [])],
    [
      "a tarball that was never recorded",
      () =>
        releaseManifestProblems(recorded, execution, plan, () => "sha512-x", [
          "packages/c.tgz",
          "packages/extra.tgz",
        ]),
    ],
  ])("refuses %s", (_name, run) => {
    expect(run()).not.toEqual([]);
  });

  it("accepts a pack directory holding exactly the recorded tarballs", () => {
    expect(
      releaseManifestProblems(recorded, execution, plan, () => "sha512-x", ["packages/c.tgz"]),
    ).toEqual([]);
  });

  it("reads only the recognized publish plan", () => {
    expect(
      plannedPublishes('{"version":1,"plan":[[{"kind":"tag-only","name":"a","version":"1"}]]}'),
    ).toEqual([]);
    expect(() => plannedPublishes('{"version":2,"plan":[]}')).toThrow();
    expect(() =>
      plannedPublishes('{"version":1,"plan":[[{"kind":"publish","name":"a","version":"1"}]]}'),
    ).toThrow();
  });
});
