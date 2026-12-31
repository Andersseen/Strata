---
title: "Server Components limits"
description: "What is unsupported or experimental, the tested versions and the security model."
group: "Server Components"
order: 12
---

<!-- Generated from packages/server-components/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

## Limitations (read these first)

| Area                                                                            | Status                                                                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Document navigation into a Server Component page                                | supported                                                                                                    |
| Buffered SSR (Nitro `node-server`, Cloudflare Pages/workerd)                    | supported                                                                                                    |
| Angular Router navigation into a new Server Component subtree                   | **unsupported** (SPA hydration renders the empty surrogate; use the `/navigation` link, navigator and guard) |
| Streaming SSR                                                                   | **unsupported**                                                                                              |
| Explicitly registered standalone package components as `[strataClient]` islands | **experimental; bounded to the qualified package shape**                                                     |
| `NgComponentOutlet` / dynamic `createComponent` in analysis                     | **unsupported** (invisible to the plugin)                                                                    |
| Content projection into islands                                                 | static content only; see [Composition support](/docs/packages/server-components#composition-support-at-a-glance)                             |
| Request-scoped Server Component context                                         | experimental: Angular `REQUEST_CONTEXT`                                                                      |
| Module-level state shared between the SSR bundle and Nitro code                 | **separate bundles**: each evaluates its own copy                                                            |
| Unexpected Angular render error during SSR                                      | HTTP 200 natively; **opt-in** generic HTTP 500 with the `/ssr` entry (buffered SSR only)                     |

The full list is under [Experimental restrictions](#experimental-restrictions).

## Experimental restrictions

- One named `@ServerComponent()` class per module, stacked on `@Component({...})`.
- `selector` must be a string literal; `imports` entries must be plain identifiers bound by named
  imports.
- **Client references are explicit.** The plugin parses templates with `@angular/compiler`'s
  `parseTemplate`. Only a component on an element marked `[strataClient]` becomes a client
  reference (see Composition). Every other import (a server-only child component, a pipe, a
  directive, anything from a package) stays in the server graph.
- `template` must be a string literal, or `templateUrl` a relative path. A client component, or a
  local component composed under a Server Component, must have a single custom element selector
  and be declared in an app module imported by a relative specifier (`./x` → `./x.ts`).
  A package component is a client boundary only when registered in `clientComponents`.
- **Buffered SSR only.** Analog's experimental streaming is unsupported and not qualified (see
  [Failure and recovery](/docs/packages/server-components-troubleshooting#failure-and-recovery)).
- Recursive composition is not supported: a cycle fails the build.
- `@defer` in a server-owned template fails the build (see
  [Angular `@defer`](/docs/packages/server-components#angular-defer-and-incremental-hydration)); a client component's own
  `@defer` is Angular's.
- Dynamic rendering (`NgComponentOutlet`, `ViewContainerRef.createComponent`) is invisible to the
  analysis; such a component is server-owned and any boundary it renders has no client reference.
- An ordinary component is server-owned only where a Server Component renders it. Imported
  directly by a client page, it is an ordinary browser component, with everything it imports.
- **Module-level server state is not shared with Nitro code.** Analog builds the Angular SSR
  bundle separately from Nitro's server bundle, so a module imported by both a Server Component
  and a controller (or any Nitro plugin/route) is evaluated twice, each copy with its own state.
  Keep such state in one process-wide instance (`globalThis` keyed by `Symbol.for(...)`) or in
  external storage.
- Relies on undocumented Angular hydration behaviour (hydrating a root onto an `ngh`-annotated
  host) and on Analog's Vite environment names (`client`).
- Dev server (`vite`): see [Dev server](/docs/packages/server-components#dev-server-vite) for the measured contract. The plugin
  adds the runtime package to `optimizeDeps.include`, because Analog links partial-compiled
  Angular libraries in dev only while pre-bundling them, and to `ssr.noExternal`, so an installed
  (not linked) copy is linked by Analog for Node SSR instead of falling back to the JIT compiler.

## Compatibility

Tested on every change, inside the repository and in an application that installs the package:

- Angular **22.3.2**, Analog **2.9.8**, Nitro **2.14.0**, Vite **8.4.1** (since 2026-12-08)
- TypeScript **5.9.2** and **6.0.3** (declaration consumers)
- Node **22**, Nitro `node-server`, and Cloudflare/workerd (local, via wrangler 4.171.0)

Peer ranges only cover versions that were tested, not what might work:
`@angular/core` and `@angular/compiler` `^22.1.7`, `vite` `>=8.3.0 <9`, `typescript`
`^5.9.0 || ^6.0.0`. The lower bounds were tested earlier (Angular 22.1.7, Analog 2.7.2, Vite 8.3.0)
and no longer are: only the versions above are run today. Older Angular 22.0.x and Vite
8.0–8.2 were never tested: the hydration path and the Vite environment-aware `hotUpdate` dev
integration have only been tested on the versions named here.

## Qualification

The tests run production builds on Nitro `node-server` and local workerd (wrangler), in Chromium.
They cover what reaches the browser, hydration, navigation, failures and rollback, mixed
deployments, `@defer` in islands, server-only modules, the dev server and the installed package.
Safari, assistive technology and your hosting provider are not covered. The reports are in
`docs/archive/research/` of the repository.

## Security

```text
SERVER-OWNED DATA                          [strataClient] DATA
does not cross implicitly.                 is explicitly browser-public.
```

A value a Server Component reads or uses (a repository, a credential, a connection string) does not
reach any public browser surface merely because the Server Component used it. Everything the
developer passes on purpose through `[strataClient]` is public browser data: Strata protects
implicit crossings and cannot know that a primitive string you pass is a business secret.

Two mechanisms enforce it, and a test checks the result:

- **Server-only import assertion** (module confidentiality). `import
"@strata-sc/server-components/server-only"` makes the build reject any browser import of the
  module ([Server-only modules](/docs/packages/server-components-api#server-only-modules)). This keeps the _module_ out of the browser
  graph; it says nothing about what a server-side module returns.
- **Protocol runtime validation** (boundary confidentiality). `[strataClient]` keeps flat primitive
  props on v1 and uses v2 for bounded nested JSON data. A repository, service, class instance,
  function, signal or other unsupported value that a cast smuggles in is rejected with a
  `StrataBoundaryError` before anything is serialized. Diagnostics can identify a structural path
  and category, but never print the rejected value.
- **Leak test.** A Server Component reads a secret marker from a server-only repository and passes a
  public one through `[strataClient]`. The secret must be absent, in any encoding, from the HTML,
  response headers, island props, hydrated DOM, every network response, the public build output
  (source maps included) and the error output. The public marker must appear where it was passed, and
  the secret in the server build, so an empty search cannot pass by mistake. It runs on Nitro
  `node-server` and local workerd.

Errors. Strata adds no exception filter. In the measured production builds (Node and workerd) a
Server Component that throws a secret-bearing error (plain, `Error.cause`, `AggregateError`) leaves
the public response carrying neither the message nor a stack nor a path: Angular answers HTTP 200
with an empty outlet (or, for a template error, a half-rendered component), exactly pinned in
[Failure and recovery](/docs/packages/server-components-troubleshooting#failure-and-recovery); the status and log content are Angular's and Analog's. The server's own log does contain the
original error, because that is the operator's surface; redact it in your logging pipeline.

Not covered, and not claimed: production authentication, sessions, authorization APIs, tenant or
cache isolation, origin/CSRF rules, or a general request-scoped data API. The dev server's confidentiality beyond the
live firewall (see [Dev server](/docs/packages/server-components#dev-server-vite)), a real deployment, and secrets in logs or
third-party error reporters remain open. This is not a claim of complete application security.
Module-level state shared between Angular SSR and Nitro is a domain-state workaround, not request isolation, tenant isolation or a security boundary.
