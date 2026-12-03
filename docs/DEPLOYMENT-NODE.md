---
type: guide
---

# Deploying a Strata application on Node

This guide is for teams that run a Strata application as a long-lived Node 22 process behind a reverse proxy.
It covers the release layout, configuration, the proxy, upgrades and rollback, and what to watch in operation.
The templates it refers to are in [`tools/deploy/node/`](../tools/deploy/node/README.md).

**Support level.** Node 22 with Nitro `node-server` is supported for RC evaluation (`SC-NODE` in
[Compatibility](COMPATIBILITY.md#rc0-support-contract)). This recipe has been rehearsed end to end on one machine,
against the published `1.0.0-rc.0`, with a local TLS terminator standing in for the proxy. It has not yet run on
a persistent deployed host or behind Caddy or nginx themselves. Until it has, a TLS-terminating proxy in front of
Node stays outside the support contract (`NO-PROXY`), and the rules below are the documented expectation.

## What you deploy

A Nitro `node-server` build (`vite build`) produces `dist/analog/server/index.mjs` and `dist/analog/public/`.
Deploy that output as one immutable release per build, never by editing files in place:

```text
/srv/<app>/releases/<buildId>/server/index.mjs   one build, never modified
/srv/<app>/releases/<buildId>/public/            its browser files
/srv/<app>/releases/<buildId>/release.json       build id and file digests
/srv/<app>/assets/                               hashed /assets files of every retained release
/srv/<app>/current  -> releases/<buildId>        what the service runs
/srv/<app>/previous -> releases/<buildId>        the rollback target
```

[`tools/deploy/node/release.ts`](../tools/deploy/node/release.ts) creates and switches this layout:

```sh
node --experimental-strip-types tools/deploy/node/release.ts install  --root /srv/app --dist dist/analog --build-id app-2026.12.01
node --experimental-strip-types tools/deploy/node/release.ts activate --root /srv/app --build-id app-2026.12.01
sudo systemctl restart app
```

`install` refuses an existing build id, a build without the server entry, and an asset whose hashed name already
exists with different bytes. `activate` checks the release's digests first, so a modified release is not started.
Both links are switched by an atomic rename.

## Build identity

Give every build a distinct `buildId` at build time:

```ts
strataServerComponents({ buildId: process.env["APP_BUILD_ID"] });
```

Use the same value as the release directory name. Strata stamps it into the document and refuses to hydrate a
page with an island from another build (`SC-BUILD-IDENTITY`). It is a label: it must not contain a package
version or anything secret.

## Configuration

The service reads its configuration from an environment file the operator owns
([`app.env.example`](../tools/deploy/node/app.env.example)). Nothing in it is read by Strata itself; the
application passes what it needs.

- **`publicOrigin`.** Read your public origin from the environment once at startup and pass it to
  `registerControllers(..., { publicOrigin })`. It is the only origin a same-origin or CSRF check may compare
  with. Behind a TLS-terminating proxy, the origin Strata sees without it is the proxy's plain `http://` hop.
  Strata never reads `X-Forwarded-*` or `Forwarded`, so a misconfigured proxy cannot change it either.
- **Missing `publicOrigin`.** Make the application refuse cookie-authenticated mutations rather than fall back to
  the `Host` header.
- **Secrets.** Database URLs, session secrets and similar values belong in this file (mode `0600`), never in the
  release, the repository or a log line.

On Cloudflare Pages there is no process environment when `registerControllers()` runs: bindings exist per
request. There, either embed the public origin at build time (as with `buildId`) or rely on the transport origin,
which on Pages is the URL Cloudflare received. Decide this explicitly.

## Process manager

[`strata-node.service`](../tools/deploy/node/strata-node.service) is a systemd unit:

- it runs `current/server/index.mjs` on `127.0.0.1` only;
- `Restart=on-failure` restarts after a crash, and a requested stop is not restarted;
- `StartLimitBurst=5` in 60 s stops a crash loop instead of hiding it;
- `SIGTERM` is the stop signal (Nitro exits on it), and `TimeoutStopSec=15` bounds the wait for in-flight
  requests.

**Health and readiness belong to the application.** Expose a route such as `GET /api/health` that answers 200 only
when the application can serve, for example after it has reached its database. The proxy and your monitoring
probe it. Strata adds no health endpoint.

## Reverse proxy

[`Caddyfile`](../tools/deploy/node/Caddyfile) and [`nginx.conf`](../tools/deploy/node/nginx.conf) terminate TLS
and route in two ways:

- `/assets/*` comes from `/srv/<app>/assets`, the retained hashed files of every release, as immutable files.
  Nitro serves only its own build's assets. Without this route, a tab opened before a deployment cannot load its
  chunks afterwards.
- Everything else goes to `127.0.0.1:<port>` with the client's `Host`. The proxy sets `X-Forwarded-*` itself
  rather than appending the client's. Strata ignores these headers; the application may use them for logging.

Keep the application port unreachable from outside the host. A request that bypasses the proxy still cannot
change the deployment identity, because `publicOrigin` does not depend on the request.

## Upgrade and rollback

1. Build with a new `buildId`, `install` the release and `activate` it.
2. Restart the service. A request in flight during the restart can fail; retry it, or put two processes behind the
   proxy if that matters for you.
3. Watch the health check and error rate.

To roll back, run `release.ts rollback --root /srv/<app>` and restart. Rollback swaps `current` and `previous`,
so you can roll forward the same way.

**Open tabs.** A tab loaded before the upgrade keeps its own scripts. They still load from the retained assets,
and its island requests are answered by the new release, so keep controller APIs compatible across adjacent
releases. After a rollback the same holds in the other direction. A page whose document and scripts come from
different builds is refused by Strata and reloaded at most once.

**Data is separate.** Rolling back application code does not roll back a database or content schema. Make
schema changes backward compatible across the two retained releases, and treat a destructive migration as its own
deployment with its own backup.

## Operations

Strata provides hooks; the application decides what to record and where to send it.

| Signal                            | Source                                                | Notes                                                                          |
| --------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| Request outcome, duration, route  | `onRequestSettled` in `registerControllers()`         | once per controller request, after cleanup                                     |
| Request correlation               | `requestCorrelation` option                           | a random id per invocation, shared by guards, interceptors and the observation |
| Controller failure                | an interceptor that maps errors to a safe response    | log the error class, never its message                                         |
| SSR failure                       | `provideStrataSsrFailureHandler` (both `/ssr` halves) | a generic 500 with `no-store`; the handler sees the phase                      |
| Hydration refusal, build mismatch | `provideStrataHydrationObserver()`                    | browser side; send it to your own endpoint                                     |
| Process restarts                  | the process manager (journal)                         | a restart loop is an incident                                                  |
| Health                            | the application's own route                           | probe it from the proxy and from monitoring                                    |

What a log line must never contain is a credential, a session token, a request body, a private error message or a
secret.

## Troubleshooting

| Symptom                                                                  | Likely cause                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Every cookie-authenticated `POST` answers 403 behind the proxy           | `publicOrigin` is unset or differs from the browser's origin (scheme, host and port must all match)          |
| A same-origin check passes for a request from another site               | the check compares with `Host` or `X-Forwarded-Host` instead of `request.url.origin` with `publicOrigin` set |
| After a deployment, open tabs fail to load chunks (404 on `/assets/...`) | the proxy sends `/assets/*` to the application instead of the retained directory                             |
| `release.ts install` refuses an asset                                    | two builds produced the same hashed name with different bytes; rebuild, do not overwrite                     |
| The service restarts repeatedly, then stops                              | a startup failure (configuration, database); see the journal; `StartLimitBurst` stopped the loop             |
| `activate` says a release was modified                                   | someone changed files under `releases/`; install a fresh build instead                                       |

## Evidence

`pnpm test:persistent-node` runs this recipe against the frozen published RC (`2fc5213b0a046580`):
two immutable releases, a supervised process behind a local TLS edge, the request-URL boundary through an
overwriting and a passthrough proxy, authorization before data access, a crash and restart, an upgrade and a
rollback with browser tabs open across both, and a declared workload. With `--external=https://host`, it runs the
HTTP probes against an operator-deployed instance of the qualification fixture. It does not deploy, upgrade or
roll back that instance.

The GA gate takes the hosted form of those probes, `.github/workflows/persistent-node-external.yml`. To prepare it,
the maintainer creates the GitHub environment `persistent-node-production` (main only, required reviewer) with the
variables `STRATA_PERSISTENT_NODE_ORIGIN` and `STRATA_PERSISTENT_NODE_BUILD_ID`, deploys the fixture, and dispatches
the workflow on `main` with the candidate version.
Results: [real application and production readiness](research/real-application-production-readiness.md).
