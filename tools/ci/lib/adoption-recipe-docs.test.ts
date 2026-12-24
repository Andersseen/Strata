import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const recipe = join(root, "examples", "full-stack-recipe");
const guide = readFileSync(join(root, "docs", "GETTING-STARTED.md"), "utf8");

/** Every recipe source file starts with a comment naming itself: `// <path>`. */
const sources = readdirSync(recipe, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.ts$/.test(path) && !/node_modules|generated|dist/.test(path))
  .map((path) => relative(recipe, join(recipe, path)));

const blocks = [...guide.matchAll(/^```ts\n(\/\/ (\S+)\n[\s\S]*?)^```$/gm)];

describe("the documented application is the tested application", () => {
  it("shows the configuration, controller, server-only and SSR files", () => {
    expect(blocks.map((block) => block[2])).toEqual(
      expect.arrayContaining([
        "vite.config.ts",
        "src/server/products/products.controller.ts",
        "src/server/plugins/strata.ts",
        "src/app/products/product.repository.ts",
        "src/app/products/product-details.server-component.ts",
        "src/app/app.config.server.ts",
        "src/main.server.ts",
        "src/app/pages/[...not-found].page.ts",
      ]),
    );
  });

  it.each(blocks.map((block) => [block[2] ?? "", block[1] ?? ""]))(
    "%s is verbatim",
    (path, code) => {
      expect(sources).toContain(path);
      expect(code).toBe(readFileSync(join(recipe, path), "utf8"));
    },
  );
});

it("every install instruction names the tuple the recipe is tested with", () => {
  const manifest = JSON.parse(readFileSync(join(recipe, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
  };
  const version = manifest.dependencies["@strata-sc/server-components"]!;

  expect(manifest.dependencies["@strata-sc/core"]).toBe(version);
  expect(manifest.dependencies["@strata-sc/analog"]).toBe(version);
  expect(readFileSync(join(root, "apps/www/src/app/content.ts"), "utf8")).toContain(
    `RC_VERSION = "${version}"`,
  );
  for (const doc of ["README.md", "docs/GETTING-STARTED.md"]) {
    expect(readFileSync(join(root, doc), "utf8")).toContain(`@strata-sc/analog@${version}`);
  }
});
