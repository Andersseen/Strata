# @strata-sc/core

## 1.0.0-rc.6

No changes in this release.

## 1.0.0-rc.5

No changes in this release.

## 1.0.0-rc.4

No changes in this release.

## 1.0.0-rc.3

No changes in this release.

## 1.0.0-rc.2

No changes in this release.

## 1.0.0-rc.1

### Patch Changes

- a294dc3: Misconfigured decorators now fail with an actionable `TypeError` when the class is defined:

  - compiled as legacy (`experimentalDecorators`) decorators: previously an unrelated "string name" message or `Cannot read properties of undefined`;
  - written without parentheses (`@Get`, `@Controller`): previously silent, replacing the method or class;
  - applied to the wrong kind of target, such as `@Get()` on a field: previously recorded and only reported at registration;
  - compiled by a transform without decorator metadata.

  Correctly written standard decorators behave as before. Legacy decorators remain unsupported.

## 1.0.0-rc.0

### Major Changes

- a6ffa8e: First Strata 1.0 release candidate.
  See docs/COMPATIBILITY.md for the supported combinations and
  evaluation limitations.

## 0.2.2

### Patch Changes

- 4e8ce9c: Docs: install from npm without a dist-tag. Stable releases are now published on `latest`; release candidates go to `next`.

## 0.2.1

### Patch Changes

- fd99136: `STRATA_VERSION` now reports the published package version. It was still `"0.1.0"` in 0.2.0; the build now inlines it from `package.json`, so it can no longer drift on release.

## 0.2.0

### Minor Changes

- e2cf345: Add `@Post()`, `@Put()`, `@Patch()` and `@Delete()` next to `@Get()`. `HttpMethod` is now `"GET" | "POST" | "PUT" | "PATCH" | "DELETE"`; every decorator shares `@Get()`'s path normalization, class-local metadata, declaration order and member restrictions, and its errors name the decorator used. `@strata-sc/analog` registers and executes all five methods on the Nitro router through the same registration preflight (route identity stays HTTP method + final path) and request-scoped invocation.

  `StrataAnalogRequest` body readers now also work on Nitro's Cloudflare (workerd) presets, where the request body is attached to a non-streamable mock Node request instead of being streamed.

### Patch Changes

- 9090a52: Make controller metadata class-local. A subclass of a controller no longer inherits `@Controller()` or its `@Get()` routes (an undecorated subclass has no definition), and decorating a subclass no longer writes routes into its base class or siblings. `@Get()` now throws a `TypeError` at class definition when applied to a static or private method.

## 0.1.0

### Minor Changes

- 80341ea: Add the first `@strata-sc/core` primitive: `@Controller` and `@Get` standard
  decorators for declaring HTTP controllers and GET routes as framework-agnostic
  metadata, plus `getControllerDefinition` for reading that metadata back. This
  does not wire up any HTTP runtime (no H3 integration yet) — it only defines
  how Strata describes controllers and routes.
