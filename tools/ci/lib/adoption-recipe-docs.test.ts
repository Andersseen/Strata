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
      // The guide configures Analog 3 and the recipe runs Analog 2: these four lines are the difference.
      // `pnpm test:analog-latest` builds an Analog 3 application with the guide's file.
      const shown =
        path === "vite.config.ts"
          ? code.replace(
              /^(?:import (?:angular|nitro) from "@analogjs\/.*| {4}(?:angular|nitro)\(\),)\n/gm,
              "",
            )
          : code;

      expect(sources).toContain(path);
      expect(shown).toBe(readFileSync(join(recipe, path), "utf8"));
    },
  );
});

describe("one version everywhere", () => {
  const manifest = JSON.parse(readFileSync(join(recipe, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const version = manifest.dependencies["@strata-sc/server-components"]!;
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const candidates = (text: string) => [...new Set(text.match(/1\.0\.0-rc\.\d+/g))];

  it("installs the three packages of one tuple", () => {
    expect(manifest.dependencies["@strata-sc/core"]).toBe(version);
    expect(manifest.dependencies["@strata-sc/analog"]).toBe(version);
  });

  it.each(["README.md", "docs/GETTING-STARTED.md"])("%s names no other candidate", (path) => {
    expect(candidates(read(path))).toEqual([version]);
    expect(read(path)).toContain(`@strata-sc/analog@${version}`);
  });

  it("the website takes the version from the recipe and writes none by hand", () => {
    const app = join(root, "apps", "www", "src", "app");
    const written = readdirSync(app, { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".ts"))
      .filter((path) => candidates(readFileSync(join(app, path), "utf8")).length > 0);

    expect(written).toEqual([]);
  });

  it("the compatibility contract names the recipe's versions", () => {
    const contract = /## RC\d+ support contract\n[\s\S]*?(?=\n## )/.exec(
      read("docs/COMPATIBILITY.md"),
    );
    const text = contract?.[0] ?? "";

    expect(text).toContain(`all three at \`${version}\``);
    for (const name of [
      "@angular/core",
      "@angular/build",
      "@analogjs/platform",
      "nitropack",
      "h3",
      "vite",
    ]) {
      expect(text, name).toContain(manifest.dependencies[name] ?? manifest.devDependencies[name]!);
    }
  });

  it("the recipe installs the qualified framework tuple", () => {
    const { direct } = JSON.parse(read("tools/release/rc-tuple.json")) as {
      direct: Record<string, string>;
    };

    for (const [name, wanted] of Object.entries({
      ...manifest.dependencies,
      ...manifest.devDependencies,
    })) {
      if (direct[name]) expect(wanted, name).toBe(direct[name]);
    }
  });
});

it("the guide and the website name the tsconfig entry the build needs", () => {
  const include = '"src/generated/server-components/**/*.ts"';

  for (const path of [
    "examples/full-stack-recipe/tsconfig.app.json",
    "docs/GETTING-STARTED.md",
    "apps/www/src/app/content.ts",
  ]) {
    expect(readFileSync(join(root, path), "utf8"), path).toContain(include);
  }
});
