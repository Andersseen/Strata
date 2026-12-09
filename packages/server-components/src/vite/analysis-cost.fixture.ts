import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Synthetic module graphs for measuring what the plugin's source analysis costs:
 * how often it parses, reads and resolves, not what any one machine's clock says.
 * Used by `analysis-cost.test.ts` (counts, in CI) and by its opt-in timing profile.
 */

export interface SyntheticApp {
  readonly root: string;
  readonly sourceDir: string;
  readonly generatedDir: string;
  readonly files: readonly string[];
  /** Files whose text contains a runtime re-export or the server-only assertion. */
  readonly candidates: number;
  readonly asserted: number;
}

/**
 * An app of `size` modules under `root/src/app`: ordinary components and
 * services, one barrel per 25 modules (re-exporting five neighbours), and one
 * server-only module per 100, re-exported by the barrel of its group. Text is
 * fixed by `size`, so two runs see the same graph.
 */
export function writeSyntheticApp(root: string, size: number): SyntheticApp {
  const sourceDir = join(root, "src");
  const generatedDir = join(sourceDir, "generated");
  const files: string[] = [];
  let candidates = 0;
  let asserted = 0;

  const write = (relative: string, text: string): void => {
    const path = join(sourceDir, "app", relative);

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    files.push(path);
  };

  for (let i = 0; i < size; i++) {
    const group = Math.floor(i / 25);
    const name = `m${String(i).padStart(5, "0")}`;

    if (i % 100 === 7) {
      asserted++;
      candidates++;
      write(
        `g${group}/${name}.ts`,
        `import "@strata-sc/server-components/server-only";\n\nexport const secret${i} = () => "${name}";\n`,
      );
    } else if (i % 25 === 0) {
      candidates++;
      const targets = [1, 2, 3, 4, 7].map((k) => `m${String(i + k).padStart(5, "0")}`);

      write(
        `g${group}/${name}.ts`,
        `${targets.map((target) => `export * from "./${target}";`).join("\n")}\nexport type { Shape } from "./${targets[0]}";\n`,
      );
    } else {
      // An ordinary Angular-shaped module: imports, a class, words the prefilter may meet.
      const previous = `m${String(Math.max(0, i - 1)).padStart(5, "0")}`;

      write(
        `g${group}/${name}.ts`,
        `import { Component, inject } from "@angular/core";
import { formatDate } from "@angular/common";
${i % 25 !== 1 ? `import { helper${i} as unused } from "./${previous}";\n` : ""}
/** Values read from the server and shown as they arrive. */
export interface Shape {
  readonly id: number;
  readonly label: string;
}

export function helper${i}(value: string): string {
  return Array.from(value).reverse().join("");
}

@Component({
  selector: "app-${name}",
  template: \`<p>{{ label }} {{ when }}</p>\`,
})
export class ${name.toUpperCase()}Component {
  protected readonly label = helper${i}("${name}");
  protected readonly when = formatDate(Date.now(), "short", "en");
  private readonly injected = inject(${name.toUpperCase()}Component, { optional: true });
}
`,
      );
    }
  }

  return { root, sourceDir, generatedDir, files: files.sort(), candidates, asserted };
}

/**
 * An installed package with a chain of barrels `depth` deep, fanning out
 * `width` re-exports per level, whose last module asserts server-only.
 */
export function writeSyntheticPackage(root: string, depth: number, width: number): string {
  const dir = join(root, "node_modules", "deep-pkg", "dist");

  mkdirSync(dir, { recursive: true });

  for (let level = 0; level < depth; level++) {
    for (let k = 0; k < width; k++) {
      const next = level + 1 < depth ? `./l${level + 1}-${k}.js` : "./secret.js";

      writeFileSync(
        join(dir, `l${level}-${k}.js`),
        `export * from "${next}";\nexport const v${level}_${k} = ${k};\n`,
      );
    }
  }

  writeFileSync(
    join(dir, "index.js"),
    Array.from({ length: width }, (_, k) => `export * from "./l0-${k}.js";`).join("\n"),
  );
  writeFileSync(
    join(dir, "secret.js"),
    `import "@strata-sc/server-components/server-only";\nexport const secret = 1;\n`,
  );

  return join(dir, "index.js");
}
