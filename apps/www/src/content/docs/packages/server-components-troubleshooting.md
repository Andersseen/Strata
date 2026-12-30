---
title: "Server Components troubleshooting"
description: "Symptoms and fixes, failed renders, refused islands and mixed deployments."
group: "Server Components"
order: 13
---

<!-- Generated from packages/server-components/README.md by apps/www/scripts/public-docs.ts. Do not edit. -->

## Troubleshooting

| Symptom                                                   | Cause and fix                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Server Component page is empty after clicking a link      | Router navigation. Use a plain `<a href>` or `/navigation`, and keep the guard on the route.                           |
| Island renders but does not react                         | Hydration refused the host. Read the `StrataBoundaryError` in the browser console; it names the boundary.              |
| SSR fails with a JIT compiler error                       | Add `ssr: { noExternal: ["tslib"] }`, and put `strataServerComponents()` before `analog()`.                            |
| Build error `[strata] … server-only`                      | Browser code imports a marked module. Follow the import chain in the message.                                          |
| Every request answers 500 `StrataSsrIntegrationError`     | One half of the [`/ssr` contract](#opt-in-ssr-failure-contract-ssr) is missing, or two package copies exist.           |
| Failed render answers HTTP 200                            | Neither half of the `/ssr` contract is installed. That is Angular's native behaviour.                                  |
| An unknown URL answers a bare "This page does not exist." | Add a `[...not-found].page.ts` that sets status 404. Without one, the SSR failure contract answers its own static 404. |
| Build warns that nothing imports `/ssr`                   | Opt in to the [`/ssr` contract](#opt-in-ssr-failure-contract-ssr), or set `ssrFailureContract: "ignore"`.              |
| `build-mismatch` in the console after a deployment        | The document and scripts come from different releases. See [Deployment compatibility](#deployment-compatibility).      |

## Failure and recovery

Tested with **buffered SSR, document navigation and `[strataClient]` hydration**, on Nitro
`node-server` and local workerd ([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-failure-recovery.md),
[expected service failures](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-ssr-response.md)):

| Case                          | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Server render error**       | Without the opt-in [`/ssr` contract](#opt-in-ssr-failure-contract-ssr): Angular and Analog's behaviour, not Strata's. A Server Component that throws while Angular renders it (constructor, injected provider, template) is reported to the server's `ErrorHandler` once. The response is **HTTP 200**: an empty router outlet when construction fails, a half-rendered component (no `data-strata-*` attribute on its boundary host) when a template binding fails. **HTTP 200 plus an empty shell is the current Angular/Analog buffered failure behaviour, not a Strata success response.** The browser then shows the page around an empty component, or the inert half-rendered DOM. Opting into the `/ssr` entry turns it into a generic HTTP 500 before the response is written (below); Strata never installs that implicitly. |
| **Expected service recovery** | Application-owned code may catch a typed, expected repository/domain failure before it reaches Angular, use Analog's public `RESPONSE` token to set an honest status, and render generic fallback HTML. The fixture proves 503 plus `cache-control: no-store` on Node and local workerd. This is not a package API and does not change the unexpected render-error contract.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Serialization error**       | `[strataClient]` rejects a class instance, nested object, `NaN`, … at SSR: one `StrataBoundaryError` to the server `ErrorHandler`, the value is never written, HTTP 200 with the rest of the component. The boundary host keeps `data-strata-client` and `data-strata-protocol` and has **no** `data-strata-props`; the browser refuses it at preflight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Boundary preflight**        | Per host, before anything exists: all boundaries valid or none. A validation failure reports the boundary position and reason; a host budget refusal reports the safe applicable limit with category `resource-limit`. In either case the failing host is inert (including its otherwise valid boundaries), its SSR DOM stays (same nodes), and one `StrataBoundaryError` goes to `ErrorHandler`. No props, DOM or payload are included.                                                                                                                                                                                                                                                                                                                                                                                               |
| **Hydration commit rollback** | `createComponent`, `setInput` or the first change detection (`ngOnInit`, template) throws: every island that host's commit created is destroyed (views detached), the SSR host elements are put back (same objects, same position), no `data-strata-hydrated`, and the component's own error goes to `ErrorHandler` once, unchanged (not relabelled).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Sibling-host isolation**    | One Server Component host is one hydration transaction. All-or-nothing is **per host**, not per page: host B failing leaves A and C hydrated and interactive.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Errors after hydration**    | After `data-strata-hydrated` an island is an ordinary Angular component. A throwing handler is Angular's and the application's; Strata does not roll back, destroy the host, retry or wrap it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Where errors are reported.** Strata registers no `ErrorHandler` and never replaces yours, unless the
server config opts into `provideStrataSsrFailureHandler` (below). A Strata-owned
hydration failure is thrown from the host's `afterNextRender` callback; Angular catches it per callback,
hands it to the application's `ErrorHandler` exactly once and does not rethrow (so Angular's default
handler logs it; it is neither silent nor an unhandled rejection or `window` error). An `ErrorHandler`
that itself throws is your decision.

**Optional host observations.** An application can observe the terminal result of each host transaction
without replacing `ErrorHandler`:

```ts
import { provideStrataHydrationObserver } from "@strata-sc/server-components";

providers: [
  provideStrataHydrationObserver((event) => {
    if (event.outcome === "committed") console.info("Server Component committed", event);
    else console.warn("Server Component hydration refused", event);
  }),
];
```

The frozen event contains the public host selector, `committed` / `preflight-refused` /
`commit-failed`, discovered and committed boundary counts, an optional existing boundary category,
confirmed build-mismatch and recovery facts, and `elapsedMs`. Time covers Strata's boundary scan,
preflight and component commit (including rollback on failure); it is not network latency or a claim
that later change detection or Angular `@defer` has completed. Empty hosts report `committed` with
zero counts. A destroyed host whose scheduled attempt has not started reports nothing. Callback throws,
rejected promises and rejected thenables are consumed; notifications are synchronous and never awaited.
The event contains no props, URL, request data, DOM reference or exception. A reload begun by
`provideSkewRecovery({ reload: true })` can navigate before an observer's side effects complete, so
external delivery is not guaranteed. This observes only Strata's host commit transaction.

**Retry.** None. Hydration is attempted once per host lifecycle: no timer or retry. The optional
observation callback does not reschedule hydration.
Destroying the host after a failure is safe and reports nothing more. A new document is a new lifecycle
with one fresh attempt.

**Document navigation.** A plain-anchor navigation into a failing route is a new request and a new
realm with the same server contract; the old page's islands and DOM are gone. Back and re-entry are fresh
lifecycles (observed in Chromium as a new document, `back_forward`; no stale failed-host state, one report
per lifecycle). Angular Router navigation into a Server Component subtree remains unsupported.

**Version skew.** `data-strata-protocol` different from the browser runtime's: that host is inert with
its SSR DOM, one `StrataBoundaryError` (category `protocol`), sibling hosts hydrate. A protocol number
says nothing about the _application_: for a document and a script from different deployments, opt in to
the [build identity](#deployment-compatibility) below. Without it nothing recovers automatically.

**Streaming.** Unsupported and not qualified. Strata Server Components are qualified with buffered SSR
only; Analog's experimental streaming (`experimental.streaming`, `renderStream`) is not, and Strata does
not detect it. No failure-after-headers behaviour is defined.

There is no general `ErrorBoundary`, fallback template, `retry()` or other package recovery API yet.
Expected service recovery is application-owned and must catch only explicitly expected failures;
without the opt-in contract below, unexpected Angular render errors remain the HTTP 200 behavior above.

### Opt-in SSR failure contract (`/ssr`)

Experimental, **opt-in**, buffered SSR only ([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/ssr-failure-contract.md)).
Angular buffers a server render: the whole document exists before Analog writes a byte. The `/ssr`
entry uses that window. Two public seams, both required:

1. an application-level Angular `ErrorHandler` that records an error on **its own request's** response
   object, read through the host's public `RESPONSE` token, which you pass in;
2. a wrapper around the `render()` function your `main.server.ts` already exports. After the render
   settles, and before anything is committed, a recorded error or a rejected render replaces the
   document with a static HTTP 500 page.

The entry imports only `@angular/core`; it has no Analog, Nitro or H3 dependency and is never in the
browser graph. An application that does not import it renders exactly as before.

A production build prints one warning when its SSR graph contains Server Components and no module
in it imports this entry. The warning describes imports, which is all a build can see: it does not
know whether you handle render failures another way, and an import does not prove both halves are
wired (the runtime check below does that, per request). It never fails a build. If you keep the
host's behaviour on purpose, pass `ssrFailureContract: "ignore"` to `strataServerComponents()`.

```ts
// src/app/app.config.server.ts
import { mergeApplicationConfig } from "@angular/core";
import type { ApplicationConfig } from "@angular/core";
import { provideServerRendering } from "@angular/platform-server";
import { RESPONSE } from "@analogjs/router/tokens";
import { provideStrataSsrFailureHandler } from "@strata-sc/server-components/ssr";

import { appConfig } from "./app.config";

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(), provideStrataSsrFailureHandler(RESPONSE)],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

```ts
// src/main.server.ts
import "@angular/platform-server/init";
import { render } from "@analogjs/router/server";
import { withStrataSsrFailureContract } from "@strata-sc/server-components/ssr";

import { App } from "./app/app";
import { config } from "./app/app.config.server";

export default withStrataSsrFailureContract(render(App, config), {
  // Optional. The default writes one line per failed request with class names only:
  // [strata:ssr] unexpected render failure (TypeError; render); answered HTTP 500
  report: ({ phase, errorNames }) => logger.error({ phase, errorNames }, "ssr render failed"),
});
```

| Request                                                               | Response                                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Healthy render                                                        | unchanged: your status (200, or a 404 your not-found page sets), headers and complete HTML              |
| Error handled by your own code (`try`/`catch`, fallback markup)       | unchanged: it never reaches `ErrorHandler`                                                              |
| Unexpected error reaching `ErrorHandler` during the render            | **500**, `cache-control: no-store`, `STRATA_SSR_FAILURE_DOCUMENT` (or your static `failureDocument`)    |
| No route matches the URL, and nothing else failed                     | **404**, `cache-control: no-store`, `STRATA_SSR_NOT_FOUND_DOCUMENT` (or your static `notFoundDocument`) |
| Render rejection (bootstrap, `provideAppInitializer`, `render` threw) | the same 500                                                                                            |
| Broken integration (see below), healthy-looking or not                | the same 500, on **every** request, with a `[strata:ssr]` log line naming the fix                       |

On a failure the partial document, its hydration state (`ng-state`, `ngh`) and every Strata boundary
are discarded. Headers the failed render **added** are removed and headers it **changed** are restored,
so nothing it wrote (a tenant header, a cookie, a cacheable `cache-control`) is sent. The report
callback runs once per failed request; `errorNames` is safe to log, `errors` holds the original values
and is private (it may carry request or tenant data). A throwing reporter is ignored. A 404 is reported with
phase `not-found`; the default report does not log it.

Failure state is a non-enumerable slot on the response object, created when the wrapper starts and
removed before it returns: concurrent requests cannot see or clear each other's failure, and a failed
request does not affect the next one. Outside a wrapped render (in the browser, or an error after the
response was chosen) the handler keeps Angular's native behaviour.

The two halves prove they met on every render, so a broken integration fails loudly on the first
request instead of answering HTTP 200 for a failed page in production:

| Composition                                                                                 | Result                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Two copies of the package, this protocol (a shared library, a peer variant)                 | works: both halves use the request's own slot              |
| Wrapper without the provider, or the provider given the wrong token                         | refused: HTTP 500, phase `integration`                     |
| Provider without the wrapper                                                                | refused: the bootstrap rejects, the host answers its error |
| An application `ErrorHandler` registered after the provider in the server config            | refused: HTTP 500, phase `integration`                     |
| A copy older than this protocol (`@strata-sc/server-components` ≤ 0.16) next to a newer one | refused: HTTP 500                                          |

A copy that loads its own second `@angular/core` (a library left external to the SSR bundle) cannot reach
your application's `ErrorHandler`, so it also counts as a missing provider and is refused. Put such a
library in `ssr.noExternal`.

Two copies that are **both** ≤ 0.16 cannot be detected and answer HTTP 200 for a failed render: upgrade.
The inner function of `withStrataSsrFailureContract` must be a real Angular render; wrapping a cache of
finished documents counts as a render no handler took part in.

Not covered: streaming SSR (`renderStream`) and anything after the response is committed; errors after
hydration in the browser (they are Angular's and yours, as above); build-time server-only violations
(the build fails, nothing is served); an expected HTTP error, which stays your status.

An application `ErrorHandler` given **before** the provider is replaced by it; given **after**, it would
replace the provider, so every render is refused instead (`1.0.0-rc.0` and 0.15.x answered HTTP 200 for a
failed render there). Keep your `ErrorHandler` in the browser config and receive server failures through
`withStrataSsrFailureContract(render, { report })`. The production build also warns when the SSR build
imports only one of the two halves; it reads named imports of the entry, so a namespace import is not
seen.

## Deployment compatibility

Server Components are safe across a deployment only when the document and the browser script come from
the same application build. The boundary protocol (`1`/`2`) cannot tell: two different builds can speak
the same protocol while a client component's inputs, implementation or registry have changed. The
opt-in **build identity** closes that gap and nothing more. It is a deployment label chosen by you, not
a package version, not a content fingerprint and not a security boundary; it is public (it is written
into the document) and proves nothing about who produced the markup.

```ts
// vite.config.ts — one value per release, the same for the whole build
strataServerComponents({
  root: import.meta.dirname,
  sourceDir: "src/app",
  generatedDir: "src/generated/server-components",
  buildId: process.env["RELEASE_ID"], // e.g. "rel-2026.10.2": 1–64 chars of A–Z a–z 0–9 . _ : + -
});
```

```ts
// app.config.ts — optional; without it a mismatch is only reported
import { provideSkewRecovery } from "@strata-sc/server-components";

provideSkewRecovery({
  reload: true, // opt in to ONE bounded document reload per tab and window
  onMismatch: ({ browserBuildId, serverBuildId }) => report(browserBuildId, serverBuildId),
});
```

**How both artifacts get the same identity.** `buildId` becomes the compile-time constant
`__STRATA_BUILD_ID__` through Vite `define`, for every environment of that one build (client, `ssr`,
Nitro). There is no runtime lookup, no request state, no global and no generated server module. The
server writes it as `data-strata-build` on each client boundary host; the browser compares it
with its own before creating any `ComponentRef`. Your CI/CD must give **each distinct build its own
value** and must build the client and server artifacts of a release in one `vite build` (or pass the
same value to every part of a split build). Reusing a value for different code defeats the check: a
Git SHA alone is not enough if the same commit is built with different configuration, so combine it
with whatever else varies (`${GIT_SHA}-${CONFIG_HASH}`). It must never be a secret, a credential, a
request or user id.

**What the browser decides, per Server Component host (before anything is created):**

| Situation                                                   | Error (`category`)                                              | Hydrates    | Reload (if opted in) |
| ----------------------------------------------------------- | --------------------------------------------------------------- | ----------- | -------------------- |
| Same identity                                               | none                                                            | yes         | no                   |
| Browser has no identity (option off)                        | none: the attribute is ignored                                  | as before   | no                   |
| Both well-formed, **different**                             | `StrataBuildMismatchError` (`build-mismatch`)                   | no          | **yes, bounded**     |
| Browser has an identity, the host has none                  | `StrataBoundaryError` (`build-identity`)                        | no          | no                   |
| Host attribute empty, too long or not an identifier         | `StrataBoundaryError` (`build-identity`)                        | no          | no                   |
| Identity fine, protocol unsupported                         | `StrataBoundaryError` (`protocol`)                              | no          | no                   |
| Identity fine, bad props / unknown selector / unknown input | `StrataBoundaryError` (`props`/`reference`/`inputs`/`metadata`) | no          | no                   |
| A component constructor or `setInput` throws                | that error, unchanged                                           | rolled back | no                   |

Only a mismatch between two **well-formed** identities is treated as a deployment, and it is checked
first because in a mixed deployment the registry, the inputs and the protocol are exactly what cannot be
trusted to agree. A missing or malformed identity is reported, never acted on. Per-host all-or-nothing,
sibling isolation, rollback and the SSR DOM staying in place are unchanged; the error goes to your
`ErrorHandler` whether or not recovery ran (`error.recovery` says what happened: `disabled`,
`reloading`, `exhausted` or `storage-unavailable`). A diagnostic names the category and the two public
build ids, and never props, markup, paths or secrets.

**Recovery is off unless you ask.** With `provideSkewRecovery({ reload: true })` a confirmed mismatch
calls `location.reload()` of the current document, nothing else: the same URL, never a computed
redirect, no fetch, no patching. Because that replaces the whole document, every healthy island and any
unsaved state in it is lost, which is why it is opt-in. It is bounded by a counter in the tab's
`sessionStorage` (`strata:skew-recovery`: `{count, since}` only; no URL, no build id): by default one
reload per tab per five minutes (`maxReloads` 1–3, `windowSeconds` 30–3600), recorded before the reload
is requested and read back. Several refused hosts schedule one reload. If storage is blocked, does not
persist a write, or holds an implausible value, there is **no** reload (`storage-unavailable` /
`exhausted`) and the page stays in its inert server-rendered state. A reload that lands on the same
mismatch stops: the second document reports `exhausted`. An unrelated user reload inside the window
does not earn another automatic one.

**Deploying without breaking open documents.**

1. Give the release a new `buildId` and publish its hashed assets **before** its documents; keep the
   previous release's assets until old documents have aged out. Hashed asset names (the default) make a
   mixed pair unlikely; a stable entry URL, a cache that holds an old document, or a rolling deployment
   with a shared asset path make it real.
2. A document and its script from different builds: an open tab keeps its old script, and its next
   _document_ navigation is a new document with its own scripts. The check matters when those two
   disagree: it turns "a half-working page" into "an inert, correct server-rendered page, one
   error, and optionally one reload".
3. Rollback is a release like any other: roll back to a build **that was deployed with an identity**
   and keep that release's assets published. A rollback to a pre-identity build leaves open tabs with
   no way to tell (see below).
4. Watch `onMismatch`/the `ErrorHandler` rate during a rollout; a persistent rate means the CDN is not
   converging.

**What it cannot do.** A browser script built **before** `buildId` existed (including every script
already open when you first deploy this feature) does not read the attribute and behaves exactly as it
did: the first deployment cannot repair old clients. A newer document with an old script is not detected
by that old script, and an older document (no stamp) with a new script is refused as `build-identity`.
Reload is a full navigation: there is no partial patch, no service worker, no cross-tab coordination.
The attribute is editable client-side; the worst a tampered value achieves is one bounded reload of the
user's own document per window, no different from the user pressing reload.

This is tested with two releases of one application, serving the document of one with the script of
the other, on Nitro Node and local workerd
([report](https://github.com/Andersseen/Strata/blob/main/docs/archive/research/server-component-deployment-skew-v08.md)).
