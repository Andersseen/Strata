import { describe, expect, it } from "vitest";

import { analyzeServerComponent } from "./analyze.js";
import { readPackageTemplate, resolvePackageEntry } from "./package-template.js";

/**
 * Content projected into a registered package island. The package's template is read from the
 * partial declaration the Angular Package Format publishes; anything else is refused instead of
 * guessed.
 */

const partial = (className: string, template: string, extra = "") =>
  [
    `import * as i0 from "@angular/core";`,
    `class ${className} {`,
    `  static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "22.3.2", ngImport: i0, type: ${className}, deps: [], target: i0.ɵɵFactoryTarget.Component });`,
    `  static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "17.0.0", version: "22.3.2", type: ${className}, isStandalone: true, selector: "kit-panel", ngImport: i0, template: ${JSON.stringify(template)}, changeDetection: i0.ChangeDetectionStrategy.OnPush });`,
    `}`,
    extra,
  ].join("\n");

const reader = (files: Record<string, string>) => (path: string) => {
  const text = files[path];

  if (text === undefined) throw new Error(`ENOENT: ${path}`);

  return text;
};

describe("readPackageTemplate", () => {
  it("reads the template of an exported class from its partial declaration", () => {
    const files = { "/pkg/index.mjs": partial("Panel", "<ng-content />", "export { Panel };") };

    expect(readPackageTemplate("/pkg/index.mjs", "Panel", reader(files))).toEqual({
      kind: "template",
      text: "<ng-content />",
    });
  });

  it("follows an export alias and relative re-exports, including `export *`", () => {
    const files = {
      "/pkg/index.mjs": `export { Internal as Panel } from "./chunk.mjs";\nexport * from "./other.mjs";`,
      "/pkg/chunk.mjs": partial("Internal", "<b><ng-content /></b>", "export { Internal };"),
      "/pkg/other.mjs": partial("Other", "<i></i>", "export { Other };"),
    };

    expect(readPackageTemplate("/pkg/index.mjs", "Panel", reader(files))).toEqual({
      kind: "template",
      text: "<b><ng-content /></b>",
    });
    expect(readPackageTemplate("/pkg/index.mjs", "Other", reader(files))).toEqual({
      kind: "template",
      text: "<i></i>",
    });
  });

  it.each([
    [
      "a fully compiled definition",
      `import * as i0 from "@angular/core";\nclass Panel { static ɵcmp = i0.ɵɵdefineComponent({ type: Panel, ngContentSelectors: ["*"], template: function Panel_Template(rf, ctx) {} }); }\nexport { Panel };`,
      /fully compiled/,
    ],
    ["a class without a definition", `class Panel {}\nexport { Panel };`, /no Angular component/],
    ["a missing export", `export const other = 1;`, /no Angular component/],
    ["a re-export from another package", `export { Panel } from "other-kit";`, /another package/],
    ["a re-export cycle", `export { Panel } from "./index.mjs";`, /too deep|no Angular component/],
  ])("does not guess from %s", (_name, source, reason) => {
    const result = readPackageTemplate(
      "/pkg/index.mjs",
      "Panel",
      reader({ "/pkg/index.mjs": source }),
    );

    expect(result.kind).toBe("unreadable");
    expect(result.kind === "unreadable" && result.reason).toMatch(reason);
  });
});

describe("resolvePackageEntry", () => {
  const manifests: Record<string, string> = {
    "/app/node_modules/kit/package.json": JSON.stringify({
      exports: {
        ".": { types: "./index.d.ts", default: "./fesm2022/kit.mjs" },
        "./panel": { types: "./panel/index.d.ts", esm2022: "./fesm2022/kit-panel.mjs" },
        "./package.json": "./package.json",
      },
    }),
    "/app/node_modules/@scope/legacy/package.json": JSON.stringify({ module: "./esm/index.js" }),
  };
  const read = (path: string) => manifests[path];

  it("finds the ESM entry through the export map, walking up from the importer", () => {
    expect(resolvePackageEntry("kit", "/app/src/app/page.ts", read)).toBe(
      "/app/node_modules/kit/fesm2022/kit.mjs",
    );
    expect(resolvePackageEntry("kit/panel", "/app/src/app/page.ts", read)).toBe(
      "/app/node_modules/kit/fesm2022/kit-panel.mjs",
    );
    expect(resolvePackageEntry("@scope/legacy", "/app/src/page.ts", read)).toBe(
      "/app/node_modules/@scope/legacy/esm/index.js",
    );
  });

  it("answers undefined for an unknown package or subpath", () => {
    expect(resolvePackageEntry("missing", "/app/src/page.ts", read)).toBeUndefined();
    expect(resolvePackageEntry("kit/unknown", "/app/src/page.ts", read)).toBeUndefined();
    expect(resolvePackageEntry("@scope/legacy/deep", "/app/src/page.ts", read)).toBeUndefined();
  });
});

describe("content projected into a registered package island", () => {
  const DIR = "/app/src/app";
  const page = (template: string) =>
    [
      `import { Component } from "@angular/core";`,
      `import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";`,
      `import { Panel } from "kit";`,
      `@ServerComponent()`,
      `@Component({ selector: "x-page", imports: [Panel, StrataClientBoundary], template: \`${template}\` })`,
      `export class Page {}`,
    ].join("\n");
  const analyze = (template: string, packageSource: string | undefined) => {
    const files: Record<string, string> = { [`${DIR}/page.ts`]: page(template) };

    if (packageSource !== undefined) files["/app/node_modules/kit/index.mjs"] = packageSource;

    return analyzeServerComponent(
      `${DIR}/page.ts`,
      files[`${DIR}/page.ts`]!,
      reader(files),
      undefined,
      [{ selector: "kit-panel", module: "kit", exportName: "Panel" }],
      (specifier) => (specifier === "kit" ? "/app/node_modules/kit/index.mjs" : undefined),
    );
  };
  const projected = `<kit-panel [strataClient]="{}"><p>kept?</p></kit-panel>`;
  const exported = (template: string) => partial("Panel", template, "export { Panel };");

  it("is allowed when every slot of the package template is unconditional", () => {
    const found = analyze(projected, exported("<section><ng-content /></section>"));

    expect(found?.clientReferences).toEqual([
      { kind: "package", name: "Panel", module: "kit", selector: "kit-panel" },
    ]);
  });

  it.each([
    "@if (open()) { <ng-content /> }",
    "@for (item of items(); track item) { <ng-content /> }",
    "<ng-template><ng-content /></ng-template>",
    "@defer { <ng-content /> }",
  ])("is refused when the package can remove the slot: %s", (template) => {
    expect(() => analyze(projected, exported(template))).toThrow(
      /Panel from package "kit" declares <ng-content> inside a control-flow block or <ng-template>/,
    );
  });

  it("is refused when the package template cannot be read, without guessing", () => {
    expect(() => analyze(projected, `class Panel {}\nexport { Panel };`)).toThrow(
      /cannot read the template of Panel from package "kit": no Angular component definition was found/,
    );
    expect(() => analyze(projected, undefined)).toThrow(
      /a module of the package could not be read/,
    );
  });

  it("names the package and the export, never a path or template text", () => {
    let message = "";

    try {
      analyze(projected, exported("@if (secret) { <ng-content /> <b>PRIVATE_TEMPLATE_TEXT</b> }"));
    } catch (error) {
      message = String(error);
    }

    expect(message).toContain(`package "kit"`);
    expect(message).not.toContain("node_modules");
    expect(message).not.toContain("PRIVATE_TEMPLATE_TEXT");
  });

  it("does not read the package when the island receives no content", () => {
    expect(() => analyze(`<kit-panel [strataClient]="{}" />`, undefined)).not.toThrow();
  });
});
