import { describe, expect, it } from "vitest";

import { analyzeServerComponent } from "./analyze.js";

/**
 * Content projected into a client boundary. Both refused shapes were measured
 * as silent defects in a production build: a boundary inside a boundary is
 * never hydrated, and server content removed from a conditional
 * `<ng-content>` never returns.
 */

const DIR = "/app/src/app";

const component = (className: string, selector: string, template: string, imports: string[] = []) =>
  [
    `import { Component } from "@angular/core";`,
    `import { ServerComponent, StrataClientBoundary } from "@strata-sc/server-components";`,
    ...imports.map((name) => `import { ${name} } from "./${name}";`),
    className === "Page" ? "@ServerComponent()" : "",
    `@Component({ selector: "${selector}", imports: [${[...imports, "StrataClientBoundary"].join(", ")}], template: \`${template}\` })`,
    `export class ${className} {}`,
  ].join("\n");

function analyze(
  pageTemplate: string,
  cardTemplate = "<ng-content />",
  extra: Record<string, string> = {},
  pageImports: string[] = ["Card", "Counter", "Wrap"],
) {
  const files: Record<string, string> = {
    ...extra,
    [`${DIR}/Card.ts`]: component("Card", "x-card", cardTemplate),
    [`${DIR}/Counter.ts`]: component("Counter", "x-counter", "<button></button>"),
    [`${DIR}/Wrap.ts`]: component("Wrap", "x-wrap", `<x-counter [strataClient]="{}" />`, [
      "Counter",
    ]),
    [`${DIR}/page.ts`]: component("Page", "x-page", pageTemplate, pageImports),
  };

  return analyzeServerComponent(`${DIR}/page.ts`, files[`${DIR}/page.ts`]!, (path) => {
    const text = files[path];
    if (text === undefined) throw new Error(`ENOENT: ${path}`);
    return text;
  });
}

describe("client boundaries projected into a client boundary", () => {
  it.each([
    `<x-card [strataClient]="{}"><x-counter [strataClient]="{}" /></x-card>`,
    `<x-card [strataClient]="{}"><div>@if (true) { <x-counter [strataClient]="{}" /> }</div></x-card>`,
    `<x-card [strataClient]="{}"><x-wrap /></x-card>`,
  ])("are refused, because they would stay inert: %s", (template) => {
    expect(() => analyze(template)).toThrow(
      /is inside the content of the client boundary <x-card>.*would stay inert/,
    );
  });

  it("are allowed beside each other, including after a boundary with content", () => {
    const found = analyze(
      `<x-card [strataClient]="{}"><p>text</p></x-card><x-counter [strataClient]="{}" /><x-wrap />`,
    );

    expect(found?.clientReferences.map((reference) => reference.selector)).toEqual([
      "x-card",
      "x-counter",
    ]);
  });
});

describe("server content projected into a client boundary", () => {
  it.each([
    "@if (open) { <ng-content /> }",
    "@for (item of items; track item) { <ng-content /> }",
    "@switch (mode) { @case (1) { <ng-content /> } }",
    '<ng-template><ng-content select="footer" /></ng-template>',
    '<div *ngIf="open"><ng-content /></div>',
    "@defer { <ng-content /> }",
  ])("is refused when the slot can be removed: %s", (slot) => {
    expect(() => analyze(`<x-card [strataClient]="{}"><p>kept?</p></x-card>`, slot)).toThrow(
      /declares <ng-content> inside a control-flow block or <ng-template>/,
    );
  });

  it("is allowed into an unconditional slot", () => {
    expect(() =>
      analyze(`<x-card [strataClient]="{}"><p>kept</p></x-card>`, "<div><ng-content /></div>"),
    ).not.toThrow();
  });

  it("does not constrain a conditional slot that receives nothing", () => {
    expect(() =>
      analyze(`<x-card [strataClient]="{}"></x-card>`, "@if (open) { <ng-content /> }"),
    ).not.toThrow();
  });
});

describe("a server-owned wrapper that forwards its content into a client boundary", () => {
  // <x-frame> is server-owned and renders <x-card [strataClient]> around its own <ng-content>.
  const frame = (template = `<x-card [strataClient]="{}"><ng-content /></x-card>`) => ({
    [`${DIR}/Frame.ts`]: component("Frame", "x-frame", template, ["Card"]),
  });
  const imports = ["Card", "Counter", "Wrap", "Frame"];

  it.each([
    `<x-frame><x-counter [strataClient]="{}" /></x-frame>`,
    `<x-frame><section><x-counter [strataClient]="{}" /></section></x-frame>`,
    `<x-frame><x-wrap /></x-frame>`,
  ])("refuses a boundary handed to it, which would end up nested: %s", (template) => {
    expect(() => analyze(template, undefined, frame(), imports)).toThrow(
      /is inside <x-frame>, which projects its content into the client boundary <x-card>.*would stay inert/,
    );
  });

  it("follows the forwarding through a second server-owned wrapper", () => {
    const files = {
      ...frame(),
      [`${DIR}/Outer.ts`]: component("Outer", "x-outer", "<x-frame><ng-content /></x-frame>", [
        "Frame",
      ]),
    };

    expect(() =>
      analyze(`<x-outer><x-counter [strataClient]="{}" /></x-outer>`, undefined, files, [
        ...imports,
        "Outer",
      ]),
    ).toThrow(/is inside <x-outer>, which projects its content into the client boundary <x-card>/);
  });

  it("still allows static server content through the wrapper", () => {
    const found = analyze(`<x-frame><p>static</p></x-frame>`, undefined, frame(), imports);

    expect(found?.clientReferences.map((reference) => reference.selector)).toEqual(["x-card"]);
  });

  it("does not constrain a wrapper whose slot is outside its boundary", () => {
    const beside = frame(`<x-card [strataClient]="{}"></x-card><div><ng-content /></div>`);
    const found = analyze(
      `<x-frame><x-counter [strataClient]="{}" /></x-frame>`,
      undefined,
      beside,
      imports,
    );

    expect(found?.clientReferences.map((reference) => reference.selector)).toEqual([
      "x-card",
      "x-counter",
    ]);
  });
});
