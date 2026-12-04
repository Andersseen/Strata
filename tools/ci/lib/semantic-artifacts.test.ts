import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  nitroVersionProblem,
  nodeImportTarget,
  tracedNodeEntry,
} from "../../analog/lib/server-trace.ts";
import {
  pagesRoutingProblems,
  routingRuleProblems,
} from "../../server-components/lib/pages-routing.ts";

/** Positive and negative controls of the assertions that replaced log-text and file-name matching. */

const root = mkdtempSync(join(tmpdir(), "strata-semantic-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

const write = (path: string, content: string): void => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), content);
};
const routes = (include: string[], exclude: string[]): string =>
  JSON.stringify({ version: 1, include, exclude });

describe("Pages routing artifacts", () => {
  it("accepts the rules that keep dynamic requests on the Worker", () => {
    expect(routingRuleProblems(routes(["/*"], ["/public/assets/a.js"]), "r")).toEqual([]);
  });

  it.each([
    ["not JSON", "{"],
    ["another version", JSON.stringify({ version: 2, include: ["/*"], exclude: [] })],
    ["nothing included", routes([], [])],
    ["API excluded", routes(["/*"], ["/api/*"])],
    ["everything excluded", routes(["/*"], ["/*"])],
    ["the document excluded", routes(["/*"], ["/"])],
  ])("rejects %s", (_name, source) => {
    expect(routingRuleProblems(source, "r")).not.toEqual([]);
  });

  it("needs an emitted file, and also checks the deployed directory's copy", () => {
    const dist = join(root, "dist");

    mkdirSync(join(dist, "analog", "public"), { recursive: true });
    expect(pagesRoutingProblems(dist)).toEqual([
      "the cloudflare-pages preset emitted no _routes.json",
    ]);
    write("dist/analog/_routes.json", routes(["/*"], []));
    expect(pagesRoutingProblems(dist)).toEqual([]);
    write("dist/analog/public/_routes.json", routes(["/*"], ["/api/*"]));
    expect(pagesRoutingProblems(dist)).not.toEqual([]);
  });
});

describe("traced server dependencies", () => {
  const manifest = {
    exports: {
      ".": { module: "./m.js", import: { node: "./modules/index.js", default: "./es6.mjs" } },
    },
  };

  it("follows Node's import conditions, not a file name", () => {
    expect(nodeImportTarget(manifest)).toBe("./modules/index.js");
    expect(nodeImportTarget({ main: "tslib.js" })).toBe("tslib.js");
  });

  it("reports a missing Node entry even when other files of the package were traced", () => {
    write("tslib/package.json", JSON.stringify(manifest));
    write("tslib/es6.mjs", "");
    expect(tracedNodeEntry(join(root, "tslib"))).toEqual({
      target: "./modules/index.js",
      present: false,
    });
    write("tslib/modules/index.js", "");
    expect(tracedNodeEntry(join(root, "tslib")).present).toBe(true);
  });

  it("accepts only the recorded Nitro self-version slips", () => {
    expect(nitroVersionProblem("2.13.5", "2.13.6", "2.13.5")).toBeNull();
    expect(nitroVersionProblem("2.13.6", "2.14.0", "2.13.6")).toBeNull();
    expect(nitroVersionProblem("2.13.6", "2.14.1", "2.13.6")).not.toBeNull();
    expect(nitroVersionProblem("2.13.5", "2.14.0", "2.13.6")).not.toBeNull();
  });
});
