import ts from "typescript";
import { describe, expect, it } from "vitest";

import { Controller } from "../controller/controller.decorator.js";
import { getControllerDefinition } from "../controller/get-controller-definition.js";
import { Get, Post } from "../route/http-method.decorators.js";

/**
 * Compiles a consumer snippet with the real TypeScript emit of each decorator
 * mode and runs it against Strata's decorators.
 */
function run(source: string, experimentalDecorators: boolean): unknown {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { experimentalDecorators, target: ts.ScriptTarget.ES2022 },
  });
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the emitted consumer code is the subject under test
  const evaluate = new Function("Controller", "Get", "Post", outputText) as (
    ...args: unknown[]
  ) => unknown;

  return evaluate(Controller, Get, Post);
}

describe("legacy decorator configuration", () => {
  it.each([
    ["class Users { @Get() list() {} }", '@Get() on "Users.list"'],
    ['@Controller("/users") class Users { @Post() create() {} }', '@Post() on "Users.create"'],
    ['@Controller("/users") class Users {}', '@Controller() on "Users"'],
  ])("names the decorator, the target and the fix for %s", (source, where) => {
    expect(() => run(source, true)).toThrow(TypeError);
    expect(() => run(source, true)).toThrow(`${where} was invoked as a legacy`);
    expect(() => run(source, true)).toThrow("remove `experimentalDecorators`");
  });
});

describe("misapplied decorators under standard decorators", () => {
  it.each([
    ["@Controller class Users {}", '"@Controller()"'],
    ["class Users { @Get list() {} }", '"@Get()"'],
    ["class Users { @Get() list = () => [] }", "applied to the field"],
    ["class Users { @Get() get list() { return 1 } }", "applied to the getter"],
    ['class Users { @Controller("/x") list() {} }', "applied to the method"],
  ])("refuses %s", (source, message) => {
    expect(() => run(source, false)).toThrow(message);
  });

  it("explains missing decorator metadata support", () => {
    const decorate = Get() as unknown as (target: unknown, context: unknown) => void;

    expect(() => decorate(() => 1, { kind: "method", name: "list" })).toThrow(
      "received no decorator metadata",
    );
  });

  it("accepts the supported form", () => {
    const Users = run(
      'return (() => { @Controller("/users") class Users { @Get() list() {} } return Users })()',
      false,
    ) as new () => object;

    expect(getControllerDefinition(Users)?.routes).toHaveLength(1);
  });
});
