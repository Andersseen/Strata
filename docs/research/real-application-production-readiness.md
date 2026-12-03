---
type: research
---

# Real application and production readiness after RC0

Started 2026-11-30 on `main` at `a8b42c7346e6e2920c88c9a80841752a31a2bc89` (the merge of #210). Branch
`stabilize/real-application-production-readiness`. It follows the
[RC0 published qualification](rc0-published-qualification.md) and works through its finite GA roadmap.
Real adoption, a persistent deployment and two maintainer decisions are still missing, and this report says so
item by item.

**Verdict.**

- No Strata runtime defect was found. Package source on `main` is byte-identical to the published `1.0.0-rc.0`,
  and **RC1 is not technically necessary**.
- The real consumer (ForgeCMS's editorial desk) passes every one of its suites on the published RC, on
  Angular 22.2.7 and on 22.3.0. This was run out of tree: it is not adoption.
- The persistent-Node recipe is implemented and rehearsed locally. No persistent target was authorized, so
  persistent-node stays NOT RUN.
- All five issue #117 transitions now have hosted evidence.
- The GA matrix moves from PASS 1 / PARTIAL 27 / NOT RUN 4 to **PASS 7 / PARTIAL 22 / NOT RUN 3**, by closing
  audit-only criteria. No real-application criterion closes.

## Starting point (verified, not assumed)

| Fact                            | Value                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `main` = `origin/main`          | `a8b42c7` before branching; branch created with no upstream                                                 |
| Registry                        | core/analog/server-components `1.0.0-rc.0` on `next` and `rc`; `latest` 0.2.2 / 0.13.0 / 0.17.0; h3 private |
| `pnpm release:state`            | `ALREADY_PUBLISHED`                                                                                         |
| `pnpm release:verify`           | PASS                                                                                                        |
| `release:rc:check --phase=post` | **GO**, re-read live; the four accepted GA items stay NOT RUN                                               |
| Package source since RC0        | `git diff 3f6cd0b..a8b42c7 -- packages/`: only `server-components` devDependencies (Angular `^22.3.0`)      |
| CI of #210 on `main`            | 46375822506 success (12 min); Release 46377356360 then authorized and found nothing to publish              |

RC0's evidence is untouched: the frozen tuple `2fc5213b0a046580`, its harness `857fa82` and the post-phase runs
describe immutable npm artifacts. Nothing here rewrites them or binds them to current `main`.

**Update 2026-12-03.** ForgeCMS has since adopted `1.0.0-rc.0` ([adoption](#forgecms-adoption-2026-12-03)). The
sections below describe the state on 2026-11-30 and are kept as the record of that day.

## Dependencies

#210 moved the workspace (`apps/*`, `server-components` devDependencies) to Angular 22.3.0. The qualification
fixture (`tests/full-stack-package-consumer/fixture`) still pins 22.2.7, so the frozen RC tuple was not
contaminated. Two evidence lanes are kept apart:

- **Lane A, the RC tuple:** exactly the frozen candidate on Angular 22.2.7.
- **Lane B, development compatibility:** the published RC installed from npm and built with Angular 22.3.0, run
  with `STRATA_COMPAT_ANGULAR=22.3.0 pnpm test:full-stack-registry-consumer`. The installer
  ([`compat-lane.ts`](../../tools/server-components/lib/compat-lane.ts)) moves every `@angular/*` package
  together, and refuses to run in `--frozen` mode, in capture mode, or with source-packed tarballs.

**Rebuilding the library on 22.3.0.** Rebuilding `@strata-sc/server-components` from `main` changes five files
compared with the published tarball (`client-boundary`, `islands`, `navigation/link`, `navigation/navigator`,
`skew-recovery`). Each differs only in the partial-compilation `version` stamp (`22.2.7` → `22.3.0`). `minVersion`
is unchanged (12.0.0 / 17.1.0), so linker compatibility for consumers is the same. A future release built from
`main` would differ from rc.0 in these stamps only.

Open Dependabot pull requests (2026-11-30):

| PR   | Content                                                                                                                                                      | CI                                      | Decision                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #211 | dev group: Analog platform/plugin 3.0.0, Nitro 2.14.0, Vite 8.4.0, Wrangler 4.168.0, `@types/node` 26, Playwright 1.65.1, vitest 5.1.2, eslint, turbo, jsdom | Verify **failure** (lint/unit, website) | **Defer.** Analog 3 is its own compatibility project; `@types/node` 26 breaks the Node 22 type baseline; Vite, Nitro and Wrangler are tuple members and need a requalification. |
| #213 | `@analogjs/router` 3.0.0                                                                                                                                     | Verify **failure**                      | **Defer** (Analog 3)                                                                                                                                                            |
| #212 | `@tailwindcss/vite` 4.3.5                                                                                                                                    | Verify success                          | Harmless: website only, outside every tuple                                                                                                                                     |
| #214 | `tailwindcss` 4.3.5                                                                                                                                          | Verify success                          | Harmless: website only                                                                                                                                                          |

`.github/dependabot.yml` now ignores `@analogjs/*` and `@types/node` major updates, with the reasons inline.
Other dev updates keep flowing, so a harmless bump is no longer blocked behind Analog 3. Peer ranges are
unchanged.

## Angular 22.3.0 compatibility

| Check                                                                                                                                                | Lane A (22.2.7)                                 | Lane B (22.3.0), published RC                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Full registry consumer: Node production, workerd, Chromium islands, `/ssr`, graph confidentiality, API inventory, TS 6.0 and 5.9 strict declarations | frozen: Extended 46057150465; local this branch | **PASS, 475 checks, 0 failing** (local, 2026-11-30)                                      |
| Template AST integration (R21) and `ngh` hydration annotations                                                                                       | qualified                                       | exercised by the same run (`ngh`-annotated boundary, DOM reuse, no leftover `ngh`)       |
| Partial compilation and linker                                                                                                                       | qualified                                       | output differs only in `version` stamps; library islands run source-packed in CI on #210 |
| Event replay, hydration observer, library islands                                                                                                    | qualified                                       | **source-packed only** (CI #210 packed jobs); not on the published RC with 22.3.0        |
| Real consumer (ForgeCMS editorial), every suite                                                                                                      | PASS (below)                                    | **PASS** (below)                                                                         |

Strict TypeScript consumers pass on both lanes. Lane B is **compatibility evidence, not qualification**. 22.3.0
has no frozen capture, no hosted Extended run and no deployed run, so it stays outside the RC contract
(`NO-OTHER`).

## The real consumer: ForgeCMS editorial desk

**What exists.** ForgeCMS (`Andersseen/ForgeCMS`, `main` at `9486e86657f682edf0377d497bcfa7853be7055c`) contains
`consumers/strata-editorial`. It was merged as ForgeCMS #125 (spec 102). It is an editorial desk on ForgeCMS's
published server packages (`@forge-cms/*` 1.0.0):

- authenticated sessions, and ForgeCMS access rules evaluated before any read;
- a controller-backed content API with a CSRF guard;
- a strict Server Component that renders stored posts through a server-only repository;
- two islands, one of which publishes and unpublishes through the API;
- explicit document navigation and both `/ssr` halves;
- libSQL on Node and D1 on Pages;
- a per-release `buildId`.

It is still pinned to the **0.x baseline** (core 0.2.2, analog 0.12.1, server-components 0.17.0; Angular 22.2.3)
and has never been deployed. Its own report lists S-1 and S-2, both fixed in analog 0.13.0 and therefore in
rc.0.

**What was run.** This milestone authorizes changes in Strata only, so ForgeCMS was not modified. The consumer
was exported from ForgeCMS `main` with `git archive` into a scratch directory. There, the three Strata pins and
the framework tuple were moved to the exact RC tuple (Angular 22.2.7, Analog 2.9.7 / router 2.8.1, Vite 8.3.8,
Nitro 2.13.6, Wrangler 4.161.0, Playwright 1.65.0). The lockfile was then resolved from npm. Strata integrities
in the lock equal npm's and the frozen candidate's:

- core `sha512-bWVi…tFEMA==`
- analog `sha512-Ngcm…7LFw==`
- server-components `sha512-WuZY…TyyHA==`

The consumer's own `verify:tuple` prints `RC TUPLE: 1.0.0-rc.0`.

| Suite (consumer's own, unchanged unless noted) | RC0, Angular 22.2.7                     | RC0, Angular 22.3.0       |
| ---------------------------------------------- | --------------------------------------- | ------------------------- |
| `typecheck` (app + standard-decorator server)  | pass                                    | pass                      |
| `test` (policy matrix, S-1 pin)                | 6/7: the S-1 pin flips, as designed     | 6/7, same                 |
| `qualify:leaks` (incl. positive control)       | 6/6                                     | 6/6                       |
| `qualify:node` (Node production, libSQL)       | 44/44, RSS 151→170→171 MB, SIGTERM 6 ms | 44/44, RSS 149→162→164 MB |
| `e2e` Chromium on Node                         | 9/9                                     | 9/9                       |
| `qualify:upgrade` (A → B → retained A)         | 12/12                                   | 12/12                     |
| `build:cloudflare` + `qualify:workerd` (D1)    | 35/35                                   | 35/35                     |
| `e2e:workerd`                                  | 9/9                                     | 9/9                       |

**Migration to the RC contract.** The S-1 pin asserted `http://localhost`. On rc.0 the transport origin is the
checked `Host` (`http://editorial.example:8443`), which is the documented behaviour. The consumer had worked
around S-1 by rebuilding the origin from `Host` and `X-Forwarded-Proto`, so it trusted a client-supplied header.
In the scratch copy it was migrated:

- `registerControllers(..., { publicOrigin: process.env.EDITORIAL_PUBLIC_ORIGIN })`;
- ForgeCMS's `assertCsrfSafe` now receives `request.url`;
- without the variable, cookie-authenticated mutations are refused;
- the S-1 test now pins the RC contract;
- three harness entry points set the variable.

That is 6 files (+17/−15). On top of it: typecheck, 7/7 unit, 44/44 Node, 9/9 Chromium and 12/12 upgrade.

**Behind a TLS-terminating proxy** (the local TLS edge below, `publicOrigin = https://editorial.strata-qualification.example`), 7/7:

- sign-in through TLS;
- the owner's draft renders with `private, no-store`;
- another user's request for that draft gets a 404 with no canary;
- a same-origin publish succeeds even with a spoofed `X-Forwarded-Host`;
- a missing Origin, a cross-site Origin with `X-Forwarded-Host` set to the public name, the proxy's own address,
  the plain-`http` public origin and a `Forwarded` spoof are all refused with 403 before the service;
- ForgeCMS authorization still refuses a cross-user write after CSRF passes;
- a request that bypasses the proxy with the transport origin is refused.

**Handoff to ForgeCMS** (a separate, ForgeCMS-authorized pull request; nothing here assumes it):

1. Switch the three pins to `1.0.0-rc.0` and the framework tuple to the RC tuple; update `verify-strata-tuple.mjs`.
2. Apply the `publicOrigin` migration above. On Pages, the origin has to be embedded at build time or the
   transport origin accepted explicitly (see Deploying on Node, Configuration).
3. Re-run every suite, locally and in ForgeCMS's hosted workflow.
4. Deploy to an authorized, isolated target. Then run the observation period that `OPERATIONAL-OBSERVATION.md`
   defines: real editors, 7 days minimum, with the abort criteria it lists.

### Integration findings

| Id  | Finding                                                                                                                                                                                                                    | Class | Disposition                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------------- |
| I-1 | The documented RC contract (`publicOrigin`, Host-based transport origin) differs from the 0.12.1 placeholder the consumer pinned; its workaround trusted `X-Forwarded-Proto`                                               | D     | consumer migration (handoff); Strata behaviour is as documented                    |
| I-2 | Analog's template sets `experimentalDecorators: true`; Strata needs standard decorators, so server code needs a second tsconfig. Getting Started did not say so, although every Strata fixture does it                     | B     | **fixed**: Getting Started step 3 and two troubleshooting rows                     |
| I-3 | A controller compiled with legacy decorators fails with `Cannot read properties of undefined (reading 'metadata')` (`@Controller`) or the misleading `@Get() can only decorate methods with a string name.`                | C     | **deferred**, documented; see below                                                |
| I-4 | No guidance on supplying a per-deployment `publicOrigin` where `registerControllers()` runs before any request (Pages bindings are per request)                                                                            | B     | **fixed**: Deploying on Node, Configuration                                        |
| I-5 | Nitro `node-server` serves only its own build's assets, so open tabs lose chunks after a deployment (ForgeCMS R-1)                                                                                                         | B     | **fixed**: retained-asset layout, proxy templates, rehearsal with positive control |
| I-6 | The consumer report says the Worker has no `node:` imports, but it has some (`node:buffer`, `node:async_hooks`, …). They come from Nitro, libSQL and Analog's renderer, not Strata, and workerd accepts them with no flags | D     | ForgeCMS documentation; no Strata action                                           |
| I-7 | Every hop into a Server Component route is a document load (`NO-SPA`)                                                                                                                                                      | F     | accepted product limitation                                                        |

I-3 is real but harmless: the build fails at class definition, before serving anything. The fix would be a
legacy-call check in `@strata-sc/core`'s decorators, with a message naming `experimentalDecorators`. It is **not
made here**:

- It changes published package code, so stable 1.0 could no longer be cut from the qualified rc.0 source.
- A diagnostic alone does not justify forcing an rc.1 requalification.

Batch it into the next authorized RC if one becomes necessary for another reason.

## Persistent Node

There is **no authorized persistent target**: no VPS, Raspberry Pi, Coolify instance or Cloudflare project was
named. Nothing was created or exposed, and **persistent-node stays NOT RUN**. What exists now:

- **Recipe:** [Deploying on Node](../DEPLOYMENT-NODE.md).
- **Templates:** [`tools/deploy/node/`](../../tools/deploy/node/README.md): a systemd unit, Caddyfile, nginx config,
  environment example and `release.ts`.
- **Release layout:** [`node-deployment.ts`](../../tools/server-components/lib/node-deployment.ts), with 18 unit
  tests. Releases are immutable and digest-checked, hashed assets are retained and refused on conflict, and links
  switch atomically for rollback.
- **Rehearsal:** `pnpm test:persistent-node`.

**Rehearsal on the frozen RC** (`2fc5213b0a046580`, harness on this branch, macOS arm64, Node 22.23.1): **PASS,
108 checks, 0 failing.**

- **Releases.** Two builds of one source (`persistent-a-2026.11.30`, `persistent-b-2026.11.30`) are installed as
  immutable releases with distinct entry assets.
- **Process.** A supervisor with systemd's on-failure semantics runs the release; JSON-line events are recorded.
  Cold start to healthy took 128 ms; the first SSR through TLS 184 ms at 85 MB RSS.
- **Proxy.** A local TLS edge routes like the Caddyfile: retained `/assets/*`, overwritten `X-Forwarded-*`.
- **Crash.** SIGKILL, then a restart under a new pid, healthy again in 363 ms on the same release. Authorization
  is still correct afterwards.
- **Upgrade A → B** with a Chromium tab open on A (graceful restart 111 ms):
  - new documents are B;
  - the A tab's island request is answered by B;
  - all A-only assets are still served through the proxy;
  - B's own process answers 404 for them (positive control for R-1);
  - a new tab hydrates B.
- **Rollback to the retained A** with the B tab open (108 ms):
  - `current` = A and `previous` = B;
  - the B tab's island request is answered by A;
  - authorization is correct.
- **Tabs.** Each tab loaded its document exactly once (a reload is detected, positive control). No page errors
  and no failed assets.
- **Stop.** SIGTERM exits with code 0 in 4 ms, and a requested stop is not restarted.
- **Logs.** No credential, canary or private error text in the process log.

**Declared workload** (controlled load, not real use): 4 rounds × 600 requests at concurrency 12, through TLS
with keep-alive. The mix is SSR, controller, protected, cross-tenant, unauthenticated, an SSR failure and a 404
asset. Every response was correct in every round (per round: 258 × 200, 86 × 401, 86 × 403, 85 × 404, 85 × 500).

| Round | Wall   | RSS         | CPU   | SSR p50 / p95 / max   | API p50 / p95 |
| ----- | ------ | ----------- | ----- | --------------------- | ------------- |
| 1     | 327 ms | 128,928 KiB | 124 % | 12.6 / 21.8 / 27.4 ms | 4.1 / 8.3 ms  |
| 2     | 259 ms | 147,120 KiB | 152 % | 10.6 / 16.5 / 37.1 ms | 2.6 / 6.8 ms  |
| 3     | 340 ms | 149,408 KiB | 152 % | 10.1 / 42.7 / 53.3 ms | 2.9 / 12.1 ms |
| 4     | 282 ms | 150,688 KiB | 135 % | 10.8 / 20.8 / 28.4 ms | 2.8 / 7.0 ms  |

Late RSS growth was 1.01× (bound 1.25×). These are one developer machine's numbers, with the load generator on
the same host. They are not an SLO, and they are not production evidence.

**To run it for real** (maintainer action):

- An isolated Linux host with Node 22, systemd, Caddy or nginx and a DNS name.
- An unprivileged service user and an SSH deploy key.
- Deploy the qualification fixture with `publicOrigin = https://consumer.strata-qualification.example`, or use a
  name the harness is pointed at.
- Run `pnpm test:persistent-node -- --external=https://<host>`, then repeat it with
  `STRATA_PERSISTENT_NODE_OBSERVE_MINUTES` over the agreed interval.

The preferred target is the ForgeCMS consumer itself, after its handoff. No cost or exposure is incurred until a
maintainer names the target.

## Reverse proxy (`NO-PROXY`)

Evidence level: **local TLS terminator, not Caddy or nginx.** Downloading the Caddy release binary was refused
in this session's environment, and no container runtime was running. The edge in
[`node-operations.ts`](../../tools/server-components/lib/node-operations.ts) reproduces the templates'
routing and header policy. Results on the frozen RC, through TLS:

| Probe                                                                                          | Result                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `publicOrigin` is `request.url`'s origin; path and exact query (`?q=a%20b&x=1&x=2`) kept       | pass                                                                                                              |
| Client `X-Forwarded-Host`, `-Proto`, `-Port`, `Forwarded` and all of them together             | identity unchanged, on an overwriting **and** a passthrough (misconfigured) proxy                                 |
| Without `publicOrigin`, the origin is the proxy's `http://` hop, not the public `https` origin | pass: why `publicOrigin` is required behind a proxy                                                               |
| Forwarding headers never reach the transport origin                                            | pass                                                                                                              |
| Same-origin mutation from the public origin                                                    | 204 (positive control)                                                                                            |
| Missing Origin, proxy address, cross-site Origin with forged XFH, `null`, plain-`http` origin  | 403 each                                                                                                          |
| Absolute-form target through TLS                                                               | normalized to origin form, identity unchanged                                                                     |
| Absolute-form target straight to Nitro                                                         | H3's router answers 404 before any handler; H3's default body echoes the target URL (consumer-owned error format) |
| Malformed `Host` straight to Nitro                                                             | refused or `http://strata.invalid`; `publicOrigin` never displaced                                                |

The same boundary held for the real consumer (7/7, above). **Conclusion:** the evidence supports a maintainer
decision to move `NO-PROXY` to supported **with `publicOrigin` required**. That decision should follow one run
behind a real Caddy or nginx; the run needs no Strata change, only `--external`. The contract is not changed
here.

## Production security

Each item below has evidence from the RC tuple, on the frozen fixture through the proxy, on the real consumer, or
both. Canaries are synthetic, and no real credential or personal data was used.

| Guarantee                                                             | Evidence                                                                                                                                  |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Unauthenticated and cross-tenant requests fail **before data access** | read receipts: 0 protected reads on every refusal (fixture, through TLS, before/after restart and after rollback); consumer policy matrix |
| Authorized requests reach only their tenant's data                    | receipt lists only `alpha*` resources; consumer 300 interleaved requests, 0 crossings                                                     |
| Protected responses not shared-cacheable                              | `no-store` / `private` on every protected response and refusal (fixture); `private, no-store` + `Vary: Cookie` (consumer)                 |
| SSR failure answers the safe response, both `/ssr` halves             | generic 500 `no-store`, no partial render (fixture through TLS; consumer DB outage)                                                       |
| Private implementation absent from browser assets                     | every asset as served by the proxy, plus hidden maps in the consumer; positive controls detect planted markers                            |
| Logs reveal no secret or private error                                | process log scans (fixture, consumer)                                                                                                     |
| No hydration across builds; recovery without unsafe partial render    | consumer stale-document check (fail-safe, no cross-build hydration); fixture A/B tabs                                                     |
| Concurrent isolation, request-scoped cleanup                          | consumer 0 crossings; RC registry consumer lifecycle checks                                                                               |

## Observability

The persistent-Node guide maps each signal to an existing hook: `onRequestSettled`, `requestCorrelation`,
interceptors, the `/ssr` handler, `provideStrataHydrationObserver()`, the process manager and the application's
own health route. No tracing framework was added. The rehearsal's supervisor records structured events
(`start`, `ready`, `exit`, `restart`, `stop`, `gave-up`).

## Cloudflare cold start and memory: decision proposal

Not accepted on the maintainer's behalf.

- **Measured today.** Deployed request latency, status codes, error rates and deployment behaviour come from
  the deployed runs (registry 46057154593, upgrade-rollback 46057670068), seen from the client.
- **Probably measurable, not yet measured.** Workers analytics expose per-invocation CPU time and invocation
  outcomes, including resource-limit failures, for a project. That has to be confirmed on the qualification
  account before it is claimed. Measuring it is a separate, authorized run.
- **Not measurable.** Per-isolate cold-start time and per-isolate memory have no supported metric. Any number
  would be invented.
- **Supportable.** Correctness and confidentiality on the deployed preset; request-level latency and errors; and
  absence of resource-limit failures, observed from outcomes.
- **To disclose.** Cold start and isolate memory are uncharacterized on Cloudflare.
- **Proposal.** Accept #20 for Cloudflare at the request level, with this disclosure, plus one analytics read of
  CPU time and outcomes after a deployed run. Keep the Node half of #20 tied to the persistent deployment.

## Issue #117

The authorizer is unchanged. The new read-only audit, `pnpm release:transitions`
([lib](../../tools/release/lib/release-transitions.ts), 6 unit tests), pairs each Release run with the main CI
completion that triggered it, using hosted metadata, and reads the authorizer's refusal from the log.

| Transition | Hosted evidence                                                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| success    | 48 Release runs since 2026-10-28, including the RC0 publish 46026262608                                                                                                                                                                                                              |
| failure    | 5 paired (for example CI 45977782002 → Release 45979881324)                                                                                                                                                                                                                          |
| cancelled  | **3**: CI 40763270679 → Release 40763388710, CI 41420196713 → 41421263824, CI 42041343959 → 42043634935; each `source CI run did not complete successfully`, `Version or publish` **skipped**                                                                                        |
| stale-main | 2: Release 42199881807, 45982468969                                                                                                                                                                                                                                                  |
| pending    | **observed live**: main CI 46375822506 ran 07:42:39–07:54:36; at 07:50:53 no Release existed for `a8b42c7`; Release 46377356360 was created at 07:54:38, 2 s after completion. Release triggers only on `completed`, and the audit finds 0 Release runs started for a pending source |

Three Release runs are unpaired: re-run attempts of CI 45638575614 (the API reports only the last attempt's
completion), and a second trigger for `c0d9bf7`. All three were blocked and skipped publishing.

**Across every run, no Release reached `Version or publish` without an authorized, successful source.** The
audit never dispatches anything and no npm credential is involved, so nothing was manufactured on `main`. With
these observations every transition the issue names has hosted evidence. The pull request references
`Closes #117`, so the maintainer's merge decides the closure.

## Release and security operations

The RC0 incidents keep live regression coverage:

- the pre-mode tag and version policy (`package-boundary.test.ts`);
- the prerelease inspector cases (`packages.test.ts`);
- `pipelineChange` acceptance (`rc-readiness.test.ts`);
- per-instance Wrangler state (`wrangler.ts`).

The work-in-progress incident is prevented by procedure: this branch was created `--no-track` and is pushed only
to an explicit `refs/heads/` destination. Bot-triggered runs still need approval under `first_time_contributors`;
that is a repository setting, unchanged.

**Security reporting.** GitHub private vulnerability reporting is **disabled** (`{"enabled":false}`), so the
advisory link in SECURITY.md works only for maintainers. SECURITY.md was corrected (supported versions now name
the RC line; the reporting text names private vulnerability reporting). **Maintainer action:** enable it under
Settings → Code security → Private vulnerability reporting, or run
`gh api -X PUT repos/Andersseen/Strata/private-vulnerability-reporting`. Until then, outside reporters have no
private channel.

## Compatibility and versioning decisions (proposals)

**Angular range.** `^22.1.7` is declared, 22.2.7 is qualified, and 22.3.0 now has lane-B evidence on the
published RC plus the real consumer. Options:

1. Keep `^22.1.7` declared, with the 22.2.7 tuple as the only supported one (today).
2. Support several specifically qualified versions: add 22.3.0 only after a frozen capture on it, Extended and a
   deployed run.
3. Narrow the range in a superseding RC.

**Recommended: option 2 at GA, option 1 until then.** Option 3 moves package code and forces an RC; nothing
observed requires it. Analog 3 is not part of any option.

**API and SemVer.**

- The installed inventory (`public-api.json`) is the supported surface, and entry points marked experimental
  in COMPATIBILITY stay experimental at GA.
- Protocol v1/v2 and build-identity semantics are the serialization and skew contract.
- The pre-1.0 versioning policy in COMPATIBILITY needs one maintainer review to become the post-1.0 policy.

No breaking change is proposed before GA.

## RC1

**Not necessary.** No Strata contract defect was found. Package source is identical to rc.0, and every change
on this branch is documentation, tooling or qualification. Per repository convention there is one empty
Changeset. Pre mode stays entered, and nothing is published.

## GA traceability (reassessed)

The 32 criteria of [RELEASE-1.0](../RELEASE-1.0.md). A criterion closes only where its full wording is met by
evidence on the published RC; "stronger" means new evidence was added without closing.

| #   | Criterion (abridged)                                | Status   | New evidence (this report)                                                                                                                                                                                                                       | Why it stays open / why it closes                                       |
| --- | --------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| 1   | Stable documented public API                        | PARTIAL  | inventory unchanged; lane B declarations                                                                                                                                                                                                         | the stability promise is a GA decision                                  |
| 2   | Controllers, validation, authorization in real apps | PARTIAL  | real consumer on RC: guard, controller, authorization, 44/44 Node                                                                                                                                                                                | out of tree, not deployed, not in use                                   |
| 3   | Angular/Analog integration dev + prod               | PARTIAL  | real consumer on 22.2.7 and 22.3.0                                                                                                                                                                                                               | workerd JIT (upstream); deployed real app                               |
| 4   | No legacy decorators; compiler coexistence          | **PASS** | audit of the published tarballs: no `reflect-metadata`, `emitDecoratorMetadata`, `__decorate`/`__metadata`/`__param` in runtime code; standard and Angular decorator projects type-check side by side (TS 6.0, 5.9; registry consumer, ForgeCMS) | closes                                                                  |
| 5   | Core independent; owned responsibilities            | **PASS** | published core: no dependencies, no external import; analog: core + `@standard-schema/spec` only; server-components: Angular at runtime only                                                                                                     | closes                                                                  |
| 6   | Native H3 and `serverFn` coexist                    | PARTIAL  | consumer native H3 routes beside Strata                                                                                                                                                                                                          | `serverFn` on workerd (upstream)                                        |
| 7   | Server/client graph split                           | **PASS** | frozen, registry and lane B graph checks; consumer leak scan with positive control                                                                                                                                                               | closes on RC evidence                                                   |
| 8   | Server code out of browser chunks and maps          | **PASS** | same, plus every asset as served by the proxy, plus hidden maps                                                                                                                                                                                  | closes on RC evidence                                                   |
| 9   | Server-only dependencies fail closed                | PARTIAL  | —                                                                                                                                                                                                                                                | `NO-UNMARKED` needs a maintainer disposition                            |
| 10  | Interactive descendants hydrate                     | PARTIAL  | real consumer, 9/9 Chromium on Node and workerd                                                                                                                                                                                                  | real deployed application                                               |
| 11  | SSR, direct URL, request isolation                  | PARTIAL  | consumer 0 crossings; fixture through TLS                                                                                                                                                                                                        | production tenant and cache isolation in a deployment                   |
| 12  | One production-safe navigation strategy             | PARTIAL  | consumer document navigation, 9/9                                                                                                                                                                                                                | production use                                                          |
| 13  | Hydration and `@defer` composition                  | PARTIAL  | —                                                                                                                                                                                                                                                | experimental shapes                                                     |
| 14  | Serialization, limits, version skew                 | PARTIAL  | A/B tabs across upgrade and rollback (Node rehearsal)                                                                                                                                                                                            | protocol stability promise at GA                                        |
| 15  | Failure behaviour safe                              | PARTIAL  | `/ssr` in a real consumer (DB outage), fixture through TLS                                                                                                                                                                                       | opt-in; no real deployment                                              |
| 16  | Authorization, isolation, leak negatives            | PARTIAL  | read receipts through TLS; consumer CSRF behind a proxy                                                                                                                                                                                          | production auth, log redaction in a real deployment                     |
| 17  | Production fixture deployed                         | PARTIAL  | —                                                                                                                                                                                                                                                | a real application deployed                                             |
| 18  | Supported Node version and entry                    | PARTIAL  | persistent-Node rehearsal, 108 checks                                                                                                                                                                                                            | a persistent deployment (NOT RUN)                                       |
| 19  | Cloudflare complete path                            | PARTIAL  | consumer on local workerd + D1 (bindings), 35/35                                                                                                                                                                                                 | deployed bindings; JIT NO-GO                                            |
| 20  | Resources, cold start, cancellation                 | PARTIAL  | Node rehearsal workload, RSS/CPU                                                                                                                                                                                                                 | Cloudflare decision (proposal above); persistent Node; `NO-DISCONNECT`  |
| 21  | Release and rollback incl. older assets             | PARTIAL  | consumer A→B→A (12/12); Node A→B→A with tabs and retained assets                                                                                                                                                                                 | a real consumer, deployed                                               |
| 22  | Test suites pass                                    | **PASS** | candidate CI 45981200362, Extended 45981218495 and 46057150465; `main` CI 46375822506; local matrix below                                                                                                                                        | closes for rc.0                                                         |
| 23  | Bundle assertions with positive controls            | **PASS** | positive controls in the registry consumer (both lanes), consumer leak scan, rehearsal                                                                                                                                                           | closes                                                                  |
| 24  | Explicit compatibility matrix                       | PARTIAL  | lane B results                                                                                                                                                                                                                                   | Angular range decision                                                  |
| 25  | Published candidate installs cleanly                | PASS     | —                                                                                                                                                                                                                                                | (unchanged)                                                             |
| 26  | SemVer, prerelease, migration; upgrades             | PARTIAL  | consumer migration exercised (S-1 contract)                                                                                                                                                                                                      | policy review for post-1.0                                              |
| 27  | Docs, examples, diagnostics                         | PARTIAL  | I-2, I-4, I-5 fixed; Deploying on Node                                                                                                                                                                                                           | I-3 diagnostic deferred; package README corrections need a release      |
| 28  | RISKS dispositions                                  | PARTIAL  | —                                                                                                                                                                                                                                                | R13, R21, cancellation, render-200 default need maintainer dispositions |
| 29  | A real application on the production path           | NOT RUN  | rehearsal only (out of tree)                                                                                                                                                                                                                     | adoption inside ForgeCMS, deployed, in use                              |
| 30  | ForgeCMS or an equivalent                           | PARTIAL  | ForgeCMS selected; its consumer passes on the RC; Strata has no ForgeCMS dependency                                                                                                                                                              | the adoption itself                                                     |
| 31  | Consumer revision, deployment, observations         | NOT RUN  | —                                                                                                                                                                                                                                                | deployment and the observation period                                   |
| 32  | Consumer migration and rollback                     | NOT RUN  | migration and A→B→A rehearsed out of tree                                                                                                                                                                                                        | in the consumer's repository, deployed                                  |

**Totals: PASS 7, PARTIAL 22, BLOCKED 0, NOT RUN 3** (was 1 / 27 / 0 / 4). The six new PASS items are release-audit
criteria (#4, #5, #7, #8, #22, #23; #25 was already PASS), closed on published-RC evidence. Moving #30 to PARTIAL
records a choice that has been made and verified. No real-application, deployment or resource criterion closed.

## Remaining work before stable 1.0

1. **ForgeCMS adoption** (ForgeCMS-authorized): apply the handoff, deploy to an isolated target, and run the
   observation period with real editors. This closes #29–#32 and supplies real-application evidence for #2,
   #10–#12, #15–#17 and #21.
2. **A persistent Node target** (maintainer-named): run `--external` and an observation interval, ideally behind
   real Caddy or nginx. This addresses #18, the Node half of #20, and the `NO-PROXY` decision.
3. **Maintainer decisions:**
   - Cloudflare cold start and memory (#20);
   - the Angular range (#24);
   - `NO-UNMARKED` (#9);
   - the RISKS dispositions (#28);
   - the post-1.0 SemVer policy (#26) and the API stability promise (#1, #14);
   - `NO-PROXY`.
4. **Enable private vulnerability reporting.**
5. Then the separately authorized stable release, from source identical to the qualified RC or from a superseding
   RC that is qualified again.

## Verification

Local: macOS arm64, Node 22.23.1, run sequentially on the branch.

| Command                                                                                                     | Result                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `install --frozen-lockfile`, `format:check`, `lint`, `typecheck`, `build`                                   | pass                                                                                      |
| `test` (turbo units, `test:release` 351, `test:performance-tools` 187, `test:ci` coverage)                  | pass (rerun after `www:docs:sync`; the first run failed only on the stale generated docs) |
| `test:consumer:types`, `test:package-consumer`, `test:analog-packed-di-consumer`                            | pass                                                                                      |
| `test:full-stack-package-consumer`, `test:full-stack-registry-consumer`, `test:full-stack-frozen-candidate` | pass                                                                                      |
| `test:full-stack-registry-upgrade-rollback` (0.x → RC)                                                      | pass                                                                                      |
| `test:node-production:frozen`, `test:node-production`                                                       | pass                                                                                      |
| `test:full-stack-multi-isolate`, `test:full-stack-adversarial-security`                                     | pass                                                                                      |
| `test:server-component-ssr-duplicate-install`, `-installed-island`, `-deployment-skew`, `-optimized-deps`   | pass                                                                                      |
| `STRATA_COMPAT_ANGULAR=22.3.0 test:full-stack-registry-consumer` (lane B)                                   | pass, 475 checks                                                                          |
| `test:persistent-node` (frozen RC)                                                                          | pass, 108 checks                                                                          |
| `release:state` / `release:verify` / `release:rc:check --phase=post`                                        | `ALREADY_PUBLISHED` / PASS / GO                                                           |
| `release:transitions`                                                                                       | 0 unsafe, 0 started for a pending source                                                  |
| `www:docs:sync`, `www` tests (15), Entwine 0.5.1 `check`, `actionlint`                                      | pass (one pre-existing shellcheck style note in `server-component-registry.yml`)          |

Not run locally, with the reason: `release:rc:rehearse` (the RC is published, and the post phase is the gate that
applies); `www:build:cloudflare`, `www:test:e2e`, `test:www:server-components` and the Relay suites (covered by the
hosted "Website and Relay" job, which passed); the performance profiles (no budget-relevant change; Extended
weekly). The real-consumer suites ran in a scratch copy of ForgeCMS, as described above.

Hosted, on `036fffe`:

- CI 46380821975: success, including aggregate Verify and every packed-consumer, runtime, graph and website job.
- Registry verification 46380822062 and Entwine 46380821977: success.
- Extended `production` 46380830834: success.
  - Persistent Node rehearsal on GitHub-hosted Linux: 0 failing. Cold start 129 ms; RSS 135 → 164 MB over four
    rounds; SSR p95 30–42 ms.
  - Angular compatibility lane: 0 failing.

Hosted Linux is a short-lived runner, not a deployment.

## ForgeCMS adoption (2026-12-03)

Re-read from GitHub and recorded in `tools/ga/ga-evidence.json`. Strata changed; ForgeCMS was only read.

| Proof             | Value                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| consumer-adoption | `Andersseen/ForgeCMS` #130, merged into `main` by `Andersseen` at `067154e60521cf7fd82d87773e1b60183a2b2628`                |
| adopted revision  | `067154e60521cf7fd82d87773e1b60183a2b2628`                                                                                  |
| consumer-lockfile | `consumers/strata-editorial/pnpm-lock.yaml` at that revision                                                                |
| installed tuple   | `@strata-sc/core`, `analog`, `server-components` `1.0.0-rc.0` from npm; the three SHA-512 integrities equal the candidate's |
| consumer-ci       | `Strata editorial consumer`, run 46967782518: push to `main`, same SHA, every job `success`                                 |

ForgeCMS's general `CI` run 46967782493 on the same commit is not consumer evidence: it does not qualify the
editorial app, and the gate now accepts only `.github/workflows/strata-editorial.yml`. ForgeCMS's server packages
stay at 1.1.0. Its release workflow succeeded after maintainer approval and published no new version.

**Matrix:** PASS 7, PARTIAL 25, BLOCKED 0, NOT RUN 0. #29, #31 and #32 move from NOT RUN to PARTIAL; #2, #3 and
#30 gain proofs and stay PARTIAL. #30 is ticked only by a later, dedicated maintainer-merged change.

**Not claimed:** the application is not deployed, nobody is using it, no observation has started and no deployed
rollback or maintainer acceptance exists.

### What ForgeCMS has to set up

1. **A GitHub environment `production-editorial`**, deployable from `main` only, with the maintainer as required
   reviewer. `production` already records the public website and demos and does not count. Strata changes no
   repository settings.
2. **Deployment records that keep `success`.** GitHub appends `inactive` to a superseded deployment by default
   (seen on ForgeCMS's own `production` records). The gate requires the latest status of every recorded deployment
   to be `success`, so the editorial deploy has to post success statuses with `auto_inactive: false`, and nothing
   else may post a superseding status with the default. A deploy job that only declares `environment:` does not
   control this.
3. **A real A → B → A**: three deployment records in that environment, same HTTPS URL, in order, B being the
   adopted revision. If the deploy tooling lands as a new commit and that commit is what gets deployed, the
   adopted revision, lockfile and consumer CI proofs must be re-recorded for it.

`strata-editorial-rollback.yml` cannot satisfy the rollback: it classifies its own result as `rehearsal`,
`deployed: false`. The slot now takes only a `deployment-sequence` proof.

### Persistent Node

`.github/workflows/persistent-node-external.yml` (dispatch only, read-only) probes the target configured in the
protected environment `persistent-node-production`: health, served build identity, the request-URL boundary
behind the proxy, authorization, SSR failure behavior and a sampled workload. It deploys nothing, does not
upgrade or roll back, and cannot read which packages the operator installed; the run title names the candidate
version the dispatcher declared, checked against the ledger. It has not been dispatched: no target is authorized.

Still open: the target decision, an external qualification run, a real upgrade and rollback (its workflow,
`persistent-node-external-rollback.yml`, does not exist), and at least 7 days of observation. The Extended
`persistent-node` job stays a rehearsal.
