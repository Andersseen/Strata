---
title: "Controller contracts"
description: "Validation, registration, ordering, lifetimes, cancellation and timeouts."
group: "Controllers"
order: 22
---

<!-- Generated from docs/CONTROLLER-CONTRACTS.md by apps/www/scripts/public-docs.ts. Do not edit. -->

What `registerControllers()` guarantees, what it leaves to your application, and what it cannot do. It
describes the published `1.0.0-rc.6`; [Compatibility](/docs/compatibility) stays authoritative. The runnable
application is the one in [Getting started](/docs/getting-started).

## Standard decorators and type-checking

Controllers use **standard** decorators. Angular code in the same project uses `experimentalDecorators`, so
server code needs its own tsconfig. Two files keep both honest:

- [`tsconfig.server.json`](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/tsconfig.server.json): controllers, `strict`,
  `experimentalDecorators: false`, `skipLibCheck: false`, TypeScript 6.0.3 or 5.9.2.
- [`tsconfig.nitro.json`](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/tsconfig.nitro.json): Nitro plugins and routes with
  `skipLibCheck: true`. `nitropack/runtime`'s own declarations (through `unstorage` and others) do not
  type-check without it; this is not a Strata declaration.

H3 v1's published types name the service-worker `FetchEvent`, which a Node-only `lib` lacks. Add the
[ambient shape](https://github.com/Andersseen/Strata/blob/main/examples/full-stack-recipe/src/types/h3-fetch-event.d.ts).

## Input: typing is not validation

| Reader                                                         | What it checks                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `readValidatedJson(schema)`                                    | content type (`415`), the byte limit (`413`), JSON syntax and your schema (`400`)             |
| `readValidatedForm(schema)`                                    | form content type, byte and field limits, your schema                                         |
| `validateParams`, `validateQuery`, `validateHeaders`           | your schema                                                                                   |
| `readJson<T>()`, `readBody()`, `readText()`, `params`, `query` | **nothing about shape**. `T` is a compile-time assertion; only the byte limit (`413`) applies |

Use a validated reader for anything a client controls. It must be the first body reader of the request.
The byte limit is 1 MiB unless `maxBodyBytes` says otherwise. The client gets a generic error; to log or answer the
failing fields, see [`onInputRejected`](/docs/packages/analog#rejected-input).

## Registration

- The whole batch is validated before the router is touched. A configuration error registers nothing.
- Duplicate or structurally ambiguous routes are detected **between Strata registrations on one router only**.
  Native Nitro and Analog routes are invisible to Strata; declare native routes in `apiBoundary.nativeRoutes`.
- If the router itself throws while routes are being added, the error propagates and the routes it already
  accepted **stay registered**. Treat it as fatal: let server start-up fail, do not catch and continue.
- Native Nitro routes beside controllers are supported and are served by Nitro without Strata guards,
  interceptors or factory. Put namespace-wide policy in Nitro middleware.

## One request, in order

1. Guards, sequentially, in array order. A refusal (`401`/`403`) stops before the factory and handler.
2. Interceptors, entered in array order and left in reverse. Each must call `next()` exactly once and await it.
3. `controllerFactory`, then the handler. A new controller instance per request; Strata caches nothing.
4. Cleanups registered with `onCleanup`, last registered first, each awaited, on success and on failure.

Guards run before the factory, so a refused request creates no request-scoped dependency. Anything shared
between requests (a module-level pool, a singleton service your factory returns) is your lifetime to manage.
The API boundary's own `404`, `405` and `OPTIONS` answers run none of these.

## Streaming

A plain `Response` over a stream outlives its cleanups: they run when the handler settles. Return
`streamResponse()` to keep request-scoped resources open until the body completes, fails or is cancelled.
`streamResponse()` is experimental ([package reference](/docs/packages/analog#streaming-responses)).

## Cancellation, timeouts and budgets are yours

- `StrataAnalogRequest` exposes **no `AbortSignal`**. A client disconnect does not cancel a guard, factory,
  interceptor or handler; they run to completion, then cleanups run. The only cancellation Strata observes is
  of a `streamResponse()` body.
- On a Node server a client disconnect ends a `streamResponse()` body: the producer stops at its next `yield`
  and cleanups run once ([evidence](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/client-disconnect.test.ts)). A
  producer blocked in an `await` is not interrupted. Cloudflare Workers report no disconnect, so a body must
  be finite there.
- Strata applies no handler timeout, concurrency limit or rate limit.
- Bound your own outbound work, for example `fetch(url, { signal: AbortSignal.timeout(5_000) })`, and set
  request and header timeouts at your host or proxy. A `Promise.race` timeout answers the client but does not
  stop the work that lost the race.

## Evidence

These behaviours are covered by the adapter's tests:
[registration contract](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/registration-contract.test.ts),
[ordering and denial](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/register-controllers.test.ts),
[lifecycle](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/controller-lifecycle.test.ts),
[cleanup](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/request-cleanup.test.ts) and
[streaming](https://github.com/Andersseen/Strata/blob/main/packages/analog/src/stream-lifecycle.test.ts); input success and rejection, and native route
coexistence, by `pnpm test:adoption-recipe` against the published packages.
