---
title: "Core"
description: "Standard-decorator controllers and route metadata."
group: "Controllers"
order: 20
---

<!-- Generated from packages/core/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

`@Controller` and HTTP method decorators that record routing metadata, using standard ECMAScript
decorators. It has no HTTP runtime, no dependencies and no `reflect-metadata`.

> **Pre-1.0.** The 1.0 line is available only as release candidates, for evaluation. A release
> candidate is not a stable release.

## When to use it, and when not

Use it with [`@strata-sc/analog`](https://www.npmjs.com/package/@strata-sc/analog) to structure
server APIs in an Analog application, or on its own to write another adapter. On its own it serves
no requests. It is not a framework, DI container or validation library.

## Install

Pin an exact version; the `latest` dist-tag still points to the older 0.x line.

```bash
pnpm view @strata-sc/core dist-tags
pnpm add -E @strata-sc/core@<version>
```

Requires Node.js 22 or newer, ESM, and TypeScript 5.9 or 6.0 (the versions its declarations are
checked with).

## TypeScript configuration

Standard decorators are TypeScript's default. For the tsconfig that compiles your server code:

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "esnext.decorators"],
    // no "experimentalDecorators", no "emitDecoratorMetadata"
  },
}
```

Angular's own tsconfig may need `experimentalDecorators`; keep server controllers in a separate
tsconfig. If your bundler transforms TypeScript itself, it must emit standard decorators with
decorator metadata.

## Usage

```ts
import {
  Controller,
  Delete,
  Get,
  getControllerDefinition,
  Patch,
  Post,
  Put,
} from "@strata-sc/core";

@Controller("/api/posts")
class PostsController {
  @Get()
  list() {}

  @Post()
  create() {}

  @Put("/:id")
  replace() {}

  @Patch("/:id")
  update() {}

  @Delete("/:id")
  remove() {}
}

getControllerDefinition(PostsController);
// {
//   path: "/api/posts",
//   routes: [
//     { method: "GET", path: "/", handler: "list" },
//     { method: "POST", path: "/", handler: "create" },
//     { method: "PUT", path: "/:id", handler: "replace" },
//     { method: "PATCH", path: "/:id", handler: "update" },
//     { method: "DELETE", path: "/:id", handler: "remove" },
//   ],
// }
```

`Get`, `Post`, `Put`, `Patch` and `Delete` share one contract: routes are
recorded in declaration order, paths are normalized the same way, and each
accepts public or protected instance methods with a string name; static,
private (`#name`) and symbol-named methods throw a `TypeError` when the class
is defined. `HEAD`, `OPTIONS` and other methods have no decorator yet.

Controller metadata is class-local. Extending a controller does not implicitly
inherit `@Controller()` or route decorators. Decorate the subclass and its
routes explicitly.

## Public API

| Export                                                  | Purpose                                           |
| ------------------------------------------------------- | ------------------------------------------------- |
| `Controller(path?)`                                     | Marks a class and records its route prefix        |
| `Get`, `Post`, `Put`, `Patch`, `Delete`                 | Record a route on a method                        |
| `getControllerDefinition(class)`                        | Reads a frozen `{ path, routes }`, or `undefined` |
| `ControllerDefinition`, `RouteDefinition`, `HttpMethod` | Types                                             |
| `STRATA_VERSION`                                        | The package version string                        |

## Security

The decorators only record metadata. Authentication, authorization and input validation belong to
your application and to the adapter's guards and validated readers.

## Troubleshooting

| Error                                                  | Fix                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| `... was invoked as a legacy (experimental) decorator` | Remove `experimentalDecorators` for the server tsconfig      |
| `... expects an optional string path`                  | Write `@Get()`, with parentheses                             |
| `... decorates a method, but was applied to the field` | Declare the handler as a method, not an arrow-function field |
| `... received no decorator metadata`                   | Use a transform that implements decorator metadata           |
| Adapter says the class `is not a Strata controller`    | Add `@Controller()`; subclasses do not inherit it            |

Documentation: <https://strata.andersseen.dev/docs>. License: MIT.
