import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  activateRelease,
  deploymentStatus,
  installRelease,
  isDeployableBuildId,
  retainedAssetPath,
  rollbackRelease,
  verifyRelease,
} from "./lib/node-deployment.ts";

let work: string;
let root: string;

/** A minimal Nitro `dist/analog` output: one server entry, one document, hashed assets. */
function build(name: string, assets: Record<string, string>, entry = `// ${name}`): string {
  const dist = join(work, `dist-${name}`);

  mkdirSync(join(dist, "server"), { recursive: true });
  mkdirSync(join(dist, "public", "assets"), { recursive: true });
  writeFileSync(join(dist, "server", "index.mjs"), entry);
  writeFileSync(join(dist, "public", "favicon.ico"), name);
  for (const [file, body] of Object.entries(assets)) {
    writeFileSync(join(dist, "public", "assets", file), body);
  }
  return dist;
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "strata-node-deployment-"));
  root = join(work, "deploy");
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("persistent Node release layout", () => {
  it("accepts build ids that are labels, never paths", () => {
    expect(isDeployableBuildId("app-2026.11.30+a1")).toBe(true);
    for (const bad of ["", "../x", "a/b", ".hidden", "a..b", "x".repeat(65), "a b"]) {
      expect(isDeployableBuildId(bad)).toBe(false);
    }
  });

  it("installs an immutable release, records its identity and retains its assets", () => {
    const record = installRelease(root, build("a", { "entry-AAA.js": "a" }), "rel-a", {
      tuple: "1.0.0-rc.0",
    });

    expect(record.buildId).toBe("rel-a");
    expect(record.meta).toEqual({ tuple: "1.0.0-rc.0" });
    expect(verifyRelease(root, "rel-a").treeSha256).toBe(record.treeSha256);
    expect(readFileSync(join(root, "assets", "entry-AAA.js"), "utf8")).toBe("a");
    expect(() => installRelease(root, build("a2", {}), "rel-a")).toThrow(/immutable/);
  });

  it("keeps every release's hashed assets so an open tab can still load them", () => {
    installRelease(root, build("a", { "entry-AAA.js": "a", "shared-SSS.js": "s" }), "rel-a");
    installRelease(root, build("b", { "entry-BBB.js": "b", "shared-SSS.js": "s" }), "rel-b");

    expect(retainedAssetPath(root, "/assets/entry-AAA.js")).toBeDefined();
    expect(retainedAssetPath(root, "/assets/entry-BBB.js")).toBeDefined();
    expect(retainedAssetPath(root, "/assets/shared-SSS.js")).toBeDefined();
  });

  it("refuses a release that would change what a retained hashed name means", () => {
    installRelease(root, build("a", { "entry-AAA.js": "a" }), "rel-a");

    expect(() => installRelease(root, build("b", { "entry-AAA.js": "changed" }), "rel-b")).toThrow(
      /would change retained assets: entry-AAA\.js/,
    );
    expect(deploymentStatus(root).releases).toEqual(["rel-a"]);
  });

  it("refuses a build without the node-server entry or a malformed id", () => {
    const dist = build("a", {});

    rmSync(join(dist, "server"), { recursive: true });
    expect(() => installRelease(root, dist, "rel-a")).toThrow(/node-server entry/);
    expect(() => installRelease(root, build("b", {}), "../escape")).toThrow(/not a deployable/);
  });

  it("activates, retains the previous release and rolls back by swapping", () => {
    installRelease(root, build("a", {}), "rel-a");
    installRelease(root, build("b", {}), "rel-b");

    expect(activateRelease(root, "rel-a")).toMatchObject({ current: "rel-a", previous: undefined });
    expect(activateRelease(root, "rel-b")).toMatchObject({ current: "rel-b", previous: "rel-a" });
    expect(activateRelease(root, "rel-b")).toMatchObject({ current: "rel-b", previous: "rel-a" });
    expect(rollbackRelease(root)).toMatchObject({ current: "rel-a", previous: "rel-b" });
    expect(readFileSync(join(root, "current", "server", "index.mjs"), "utf8")).toBe("// a");
  });

  it("refuses to roll back with no retained release", () => {
    installRelease(root, build("a", {}), "rel-a");
    activateRelease(root, "rel-a");

    expect(() => rollbackRelease(root)).toThrow(/no previous release/);
  });

  it("refuses to activate a release modified after installation", () => {
    installRelease(root, build("a", {}), "rel-a");
    writeFileSync(join(root, "releases", "rel-a", "server", "index.mjs"), "// tampered");

    expect(() => activateRelease(root, "rel-a")).toThrow(/modified after installation/);
  });

  it("refuses a release that contains a link", () => {
    const dist = build("a", {});

    symlinkSync("/etc/hosts", join(dist, "public", "hosts"));
    expect(() => installRelease(root, dist, "rel-a")).toThrow(/may not contain a link/);
  });

  it.each([
    "/assets/",
    "/assets/../releases/rel-a/server/index.mjs",
    "/assets/%2e%2e/releases/rel-a/server/index.mjs",
    "/assets/..%2freleases",
    "/assets/sub/../entry-AAA.js",
    "/assets/missing.js",
    "/other/entry-AAA.js",
    "/assets/%E0%A4%A",
    "/assets/a%00b",
  ])("serves nothing for %s", (pathname) => {
    installRelease(root, build("a", { "entry-AAA.js": "a" }), "rel-a");

    expect(retainedAssetPath(root, pathname)).toBeUndefined();
  });
});
