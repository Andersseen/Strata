# Final audit closure and RC2 qualification (2026-12-09)

Branch `stabilize/rc2-final-audit-closure`, base `14ce786` (`main` after #231, Version Packages, manifests
`1.0.0-rc.2`). Follows the [pre-1.0 audit remediation](pre-1.0-audit-remediation.md). No new audit score is
claimed. Nothing was published, deployed or merged, no workflow that publishes or deploys was dispatched, no
repository setting was changed, and ForgeCMS was only read.

## Release state, as found

| Fact                                | Value                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| On npm                              | `1.0.0-rc.0` only (`next`, `rc`); `latest` is still core 0.2.2, analog 0.13.0, server-components 0.17.0                  |
| `1.0.0-rc.1`                        | Versioned by #222, **never published**                                                                                   |
| `1.0.0-rc.2`                        | Versioned by #231 on `main`, **not published**: Release run 48106693219 stopped at "Authorize release candidate" (NO-GO) |
| Why that run stopped                | The ledger names `1.0.0-rc.0` and candidate `97d4029`; the manifests name `1.0.0-rc.2` (stale ledger, wrong version)     |
| After this branch                   | Two new changesets: the next Version Packages PR proposes **`1.0.0-rc.3`**, not rc.2                                     |
| `pnpm release:state` on this branch | `VERSION_REQUIRED`                                                                                                       |

"RC2" in this report is the next published candidate. Its version will be whatever the Version Packages PR
produces (`1.0.0-rc.3` if nothing else lands); `1.0.0-rc.1` and `1.0.0-rc.2` stay unpublished numbers.
Changesets cannot reuse a number without a manual version edit, which this work does not make.

## Findings

Dispositions: RESOLVED, PARTIALLY RESOLVED, MAINTAINER DECISION REQUIRED, OPERATIONAL ACTION REQUIRED,
UPSTREAM-BLOCKED, NOT REPRODUCED.

| #   | Finding (short)                            | What this branch did                                                                                                                                                  | Evidence                                                                 | Disposition                                                      |
| --- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| F1  | Repository and release governance          | Read-only preflight, authenticated                                                                                                                                    | [Governance](#governance-preflight-f1): 10 of 10 controls NOT CONFIGURED | OPERATIONAL ACTION REQUIRED                                      |
| F2  | Artifact equivalence                       | Re-ran the equivalence and pack checks on this head                                                                                                                   | [Artifacts](#artifacts-and-rehearsal-f2-f8)                              | RESOLVED (check); a real publish from pack is still unobserved   |
| F3  | GA records bound to a running service      | No change; GA check re-run authenticated                                                                                                                              | `release:ga:check`: 7/7 verified PASS, 25 PARTIAL                        | RESOLVED (check)                                                 |
| F4  | No production operation or rollback        | ForgeCMS read-only handoff                                                                                                                                            | [ForgeCMS](#forgecms-handoff-f3-f4)                                      | OPERATIONAL ACTION REQUIRED                                      |
| F5  | SSR failure safety                         | Fixed a real defect (an application `ErrorHandler` silently disabled the contract); half-wiring build warning; warnings made visible under Analog; GA options A and B | [SSR](#ssr-failure-contract-f5)                                          | PARTIALLY RESOLVED; the default is MAINTAINER DECISION REQUIRED  |
| F6  | Controller contracts                       | Unchanged since the remediation                                                                                                                                       | Existing adapter tests                                                   | RESOLVED (documentation)                                         |
| F7  | Server-only diagnostics and graph cost     | Whole import chain in the diagnostic, deterministic; source scan parses about one module in twenty                                                                    | [Server-only](#server-only-diagnostics-and-graph-cost-f7)                | RESOLVED                                                         |
| F8  | Pipeline hardening                         | Lanes separated so hosted evidence names what it ran                                                                                                                  | [Lanes](#qualification-lanes)                                            | RESOLVED; acceptance of the pipeline changes is the maintainer's |
| F9  | Dependency upgrades and brittle assertions | Dispositions for every remaining advisory                                                                                                                             | [Dependencies](#dependencies-f9-f12)                                     | RESOLVED                                                         |
| F10 | Performance gaps                           | 1- and 3-island lanes re-run on this head; 8, 32 and stress not built                                                                                                 | [Performance](#performance-f10)                                          | PARTIALLY RESOLVED                                               |
| F11 | Adoption and website                       | Adoption paths and the website journey re-run                                                                                                                         | [Adoption](#adoption-and-website-f11)                                    | PARTIALLY RESOLVED (no physical Safari, no screen reader)        |
| F12 | Dependency advisories                      | `pnpm audit --prod` clean; dev-only advisories dispositioned                                                                                                          | [Dependencies](#dependencies-f9-f12)                                     | RESOLVED                                                         |
| F13 | Documentation consistency                  | State, roadmap, risks, compatibility and this report updated; one hostname inconsistency recorded                                                                     | [Website hosts](#website-hosts-and-the-github-pages-redirect)            | RESOLVED, one maintainer decision recorded                       |

## SSR failure contract (F5)

**Defect found and fixed.** In a server application config, an application `ErrorHandler` registered **after**
`provideStrataSsrFailureHandler(RESPONSE)` replaces it (Angular's last provider wins). The contract then never
saw a failed render, and the page answered **HTTP 200** with an incomplete document. The real-build negative
control reproduces this against the published `1.0.0-rc.0` (arm `application-error-handler-negative-control`).
The provider's environment initializer now checks that the injected `ErrorHandler` is its own and otherwise
refuses: every request answers a generic 500 (`no-store`) reported as `StrataSsrIntegrationError`
(arm `application-error-handler-after-provider`). An application handler given **before** the provider is
replaced by it, as documented.

**Build warning for one half.** The plugin reads named imports and re-exports of
`@strata-sc/server-components/ssr` in the SSR build and warns when only the wrapper or only the provider is
imported. A namespace, default, dynamic or `export *` use makes no claim, so the warning cannot fire on code
it cannot read. Both halves missing keeps the existing warning.

**Warnings were invisible under Analog.** Analog 2.9.8's `clearClientPageEndpointsPlugin` installs a
`build.rollupOptions.onwarn` that never forwards to the default handler, so every plugin `this.warn` of an
Analog production build is dropped. The RC1 "no module imports `/ssr`" warning had only ever been unit-tested
and never reached a terminal. Both warnings now go through Vite's logger. Upstream: worth reporting to Analog;
not patched here.

| Scenario                                       | Result on this head                                  | Evidence                                      |
| ---------------------------------------------- | ---------------------------------------------------- | --------------------------------------------- |
| Both halves, one copy                          | healthy 200; failures 500 `no-store`; recovery       | `test:server-component-ssr-duplicate-install` |
| Wrapper without provider                       | 500 on every request; build warns "provider" missing | same, real build                              |
| Provider without wrapper                       | bootstrap refused; build warns "wrapper" missing     | same, real build                              |
| Neither half                                   | host behaviour (Analog: 200); build warns            | unit test; same logger path                   |
| Two copies, same protocol (Node, workerd)      | works                                                | duplicate-install arms                        |
| Old and new copies mixed                       | refused, 500                                         | duplicate-install arms                        |
| Application `ErrorHandler` after the provider  | refused, 500 (was 200 in `1.0.0-rc.0`)               | new arms, with negative control               |
| Application `ErrorHandler` before the provider | contract works                                       | unit test                                     |
| Constructor and template failures, concurrency | 500 per failed request, healthy requests unaffected  | `failure-contract.test.ts`, duplicate-install |
| Caching proxy                                  | failed render not cached                             | `test:adoption-recipe`                        |

**GA options for the maintainer** (not decided here; record with `GA-Decision: failure-behavior`):

| Option                                      | Behaviour                                                                                                                                            | Breaking?                                                               |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **A. Opt-in, enforced when used** (current) | Applications without `/ssr` keep the host's response and get a build warning; partial or overridden wiring is refused at runtime and warned at build | No                                                                      |
| **B. Required at build time**               | An SSR build with Server Components and no complete wiring **fails**, unless `ssrFailureContract: "ignore"` is set                                   | Yes, for builds that ignore today's warning; no runtime ownership taken |

Option C from the [earlier decision note](ssr-fail-closed-decision.md) (the plugin owns the render and the
`ErrorHandler`) stays out of 1.0: it needs a host seam Analog does not offer. ForgeCMS is unaffected by the
fix: its server config adds only the Strata provider, after the browser config.

## Server-only diagnostics and graph cost (F7)

Commit `4cf9b7e`. A refused browser import now prints the whole chain as numbered steps from a build entry,
with the edge kind (`import`, `dynamic import`, `re-export`), the specifier as written, alias use, and a
`Boundary to correct:` line. The chain is the shortest reported, ties broken by module id, so the same build
prints byte-identical output (checked in `test:server-component-server-only`, 13 illegal shapes, 90 checks).

The source scan now parses only modules that contain a side-effect import or an export list.

| Modules | Scan before | Scan after | Parses before → after |
| ------- | ----------- | ---------- | --------------------- |
| 150     | 6.5 ms      | 2.3 ms     | 150 → 8               |
| 2,000   | 74 ms       | 31 ms      | 2,000 → 100           |
| 8,000   | 303 ms      | 153 ms     | 8,000 → 400           |

Median of five alternating runs, darwin-arm64, Node 22.23.1 (`STRATA_GRAPH_PROFILE=1`). The package walk is
unchanged (about 1.6 ms cold for 66 modules). The dev server keeps no walk cache on purpose: a stale cache
would be a stale confidentiality decision.

## Qualification lanes

Commit `972714e`. `pnpm release:lanes` decides which lanes can run and Extended follows it:

| Lane                   | On this head  | Why                                                                                    |
| ---------------------- | ------------- | -------------------------------------------------------------------------------------- |
| Current source-packed  | RUN           | packed from the commit; never fetched from npm                                         |
| Current published      | NOT AVAILABLE | pending changesets: the next version is not decided                                    |
| Current frozen capture | NOT AVAILABLE | the frozen capture `2fc5213b0a046580` is of `1.0.0-rc.0`                               |
| Historical published   | RUN           | `1.0.0-rc.0` by its own harness `857fa82` (local: both frozen suites PASS, 0 failures) |

The lanes plan reports `1.0.0-rc.1` as never published, refuses a lockfile that does not resolve
`tools/release/rc-tuple.json`, and keeps the catalog-bound Extended job names unchanged. 16 regression tests.

## Pipeline acceptance sequence

Release pipeline paths (`tools/release/**` except the ledger, `.github/workflows/release.yml`) changed in
these merges since the observed publish `3f6cd0b`:

| PR      | Merge     | Merged by  | `RC-Pipeline-Change: accepted` | Non-publishing rehearsal on that pipeline |
| ------- | --------- | ---------- | ------------------------------ | ----------------------------------------- |
| #208    | `857fa82` | Andersseen | absent                         | Extended 46057150465, success             |
| #215    | `9a58727` | Andersseen | absent                         | none found                                |
| #218    | `88ceed5` | Andersseen | absent                         | Extended 46443980075 (schedule), success  |
| #220    | `e1505e7` | Andersseen | absent                         | none found                                |
| #230    | `17a0407` | Andersseen | absent                         | none found                                |
| this PR | —         | —          | —                              | —                                         |

The RC gate accepts an ordered sequence only when every change records the marker and has its own rehearsal.
The marker is the maintainer's to add; this branch adds none. Either the maintainer records each change and
runs the missing rehearsals, or the next publish is observed as a new baseline.

## Performance (F10)

`pnpm test:full-stack-performance` on this head, local darwin-arm64, Node 22.23.1, Nitro `node-server` and
Wrangler 4.171.0's local workerd. Four arms (A native, B controllers, C Server Components, D both), three builds
and three measured repetitions each. Correctness PASS on every arm and runtime.

| Profile   | Strata browser gzip (C − A) | Budget 5,120 B | Controllers browser bytes | workerd SSR p50 A / D (sequential) | Node SSR p50 A / D (sequential) |
| --------- | --------------------------- | -------------- | ------------------------- | ---------------------------------- | ------------------------------- |
| 1 island  | 3,710 B                     | PASS           | 0 B (PASS)                | 7.39 / 7.31 ms                     | 5.51 / 5.32 ms                  |
| 3 islands | 3,504 B                     | PASS           | 0 B (PASS)                | 7.33 / 7.37 ms                     | 5.53 / 5.53 ms                  |

Latency differences between arms are inside the run-to-run range; the harness enforces no latency threshold, only
the byte budgets. Local workerd is not Cloudflare: cold start, CPU and memory on the platform stay unmeasured.

**NOT RUN: 8 and 32 islands and the stress profile.** The harness supports only the two hand-verified profiles
(`ISLAND_COUNTS = [1, 3]`); each island has its own correctness contract (rendered once, initial state, server
evidence, interaction). Larger profiles need new islands and contracts, not a parameter. Proposed for the next
RC's performance work. Hydration lane A (RC0 on its own toolchain) ran as the historical frozen suites above; lane
B is this source-packed run; lane C (the next published RC, `STRATA_PERF_PUBLISHED`) is NOT AVAILABLE until it is
published.

## Defer and composition matrix

The [composition matrix](../../COMPATIBILITY.md#composition-matrix) is unchanged: no shape changed status.
`pnpm test:server-component-defer` on this head (production build, Nitro `node-server`, Chromium): PASS, 0
failing checks.

| Measured                                        | Result |
| ----------------------------------------------- | ------ |
| Deferred code only in lazy chunks               | GO     |
| SSR renders and dehydrates deferred content     | GO     |
| Strata hydrates island roots                    | GO     |
| Hydrate on interaction, with event replay       | GO     |
| Hydrate on viewport                             | GO     |
| No hydration or console error, no server leak   | GO     |
| Protocol v1 gates the island owning the block   | GO     |
| `@defer` in a server-owned template fails build | GO     |

Classification stays: `@defer` inside an island's own template SUPPORTED; hydrate triggers around an island
EXPERIMENTAL; `@defer` in a server-owned template REJECTED (build error); a server-owned subtree updated by SPA
navigation UPSTREAM-BLOCKED. The browser rows of the matrix were re-run with the website suite (below).

## Artifacts and rehearsal (F2, F8)

| Check                                                                   | Result                                                                                                                                                                       |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm release:artifacts reproduce` (rebuild `3f6cd0b` in a worktree)    | REPRODUCED: the package contents of `1.0.0-rc.0` equal the tarballs npm serves                                                                                               |
| `pnpm release:artifacts inputs` on `16cd71e`                            | 274 build inputs differ from the qualified `1.0.0-rc.0`: a new RC must be published and qualified                                                                            |
| `pnpm release:rc:rehearse` (throwaway clone, no remote, no credentials) | `changeset version` from rc.2 gives all three at `1.0.0-rc.3`; a later fix supersedes the tuple (rc.4); dist-tags move `next`, never `latest`; `pre exit` would give `1.0.0` |
| Negative controls                                                       | The equivalence and lanes tests refuse drifted inputs, a wrong tuple, an unpublished frozen capture and a mismatched ledger                                                  |

Publication from the recorded pack is still unobserved in a real publish; the next RC is its first observation.

## Adoption and website (F11)

| Suite                                                                                        | Result                                                        |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm test:adoption-paths` (Controllers only, Server Components only, both; packed tarballs) | PASS, 0 failing                                               |
| `pnpm test:adoption-recipe` (Node, local workerd, caching proxy)                             | PASS, 0 failing                                               |
| Website, `STRATA_ALL_BROWSERS=1` (Chromium, Firefox, WebKit, Pixel 7, iPhone 15 viewports)   | 263 passed, 2 skipped (WebKit's default Tab order, by design) |
| `pnpm test:www:server-components` (leak gate, Node and local workerd)                        | PASS, 0 failing                                               |

The first website run failed one test on every project: it still expected the former one-line import chain.
The demonstration already showed the new build output; the assertion now checks the numbered chain and the
boundary line. The Firefox `Animation.commitStyles` error from the previous audit did not occur.
**NOT RUN:** physical Safari, physical devices and a screen reader (not available). Playwright WebKit is not
Safari; the browser checks are focused accessibility checks, not a WCAG claim.

## Dependencies (F9, F12)

`pnpm audit --prod`: no known vulnerabilities. Full audit: 25 (1 low, 3 moderate, 21 high), all development
tooling, none installed by a consumer of the Strata packages.

| Package   | Installed | Reached through                                      | Why it stays                                                                 | Exposure                                                                                          |
| --------- | --------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| tar       | 7.5.24    | nitropack › @vercel/nft › @mapbox/node-pre-gyp 2.0.3 | latest node-pre-gyp requires `tar ^7.4.0`; the fixes are in 8.x              | nft only locates pre-built bindings; tar runs only in node-pre-gyp's install and package commands |
| minimatch | 10.2.6    | nitropack › archiver 8.0.0 › readdir-glob 3.0.0      | readdir-glob 4 needs minimatch 11; archiver (latest) requires readdir-glob 3 | archiver loads only for Nitro's Azure preset                                                      |
| esbuild   | 0.27.7    | @analogjs/vite-plugin-nitro 2.9.8 (`^0.27.3`)        | the fix is 0.28.1, outside Analog's range                                    | the advisory is the dev server's file read on Windows; Analog uses only `buildSync`               |

None has a compatible fix; an override would install a major the dependent does not declare.

## Governance preflight (F1)

`pnpm governance:preflight`, authenticated, read-only:

| Control                               | Status                             |
| ------------------------------------- | ---------------------------------- |
| Pull request rule on `main`           | NOT CONFIGURED                     |
| Required check `Verify`               | NOT CONFIGURED                     |
| No force push on `main`               | NOT CONFIGURED                     |
| No deletion of `main`                 | NOT CONFIGURED                     |
| Active ruleset without bypass         | NOT CONFIGURED                     |
| `npm` environment reviewers           | NOT CONFIGURED                     |
| `npm` environment `main` only         | NOT CONFIGURED                     |
| `npm` environment admin bypass        | NOT CONFIGURED                     |
| `NPM_TOKEN` scoped to the environment | NOT CONFIGURED (repository secret) |
| Private vulnerability reporting       | NOT CONFIGURED                     |

Unauthenticated, the token row reads UNVERIFIABLE (401). Settings were not changed.

## ForgeCMS handoff (F3, F4)

Read only. `consumers/strata-editorial` pins `1.0.0-rc.0` with Angular 22.2.7 and Analog 2.9.7 and wires both
`/ssr` halves. The `ErrorHandler` fix does not change it. Still open: a deployment, an A → B → A rollback on it,
and the observation period ([handoff](pre-1.0-operational-handoff.md)). Adopting the next RC means moving to
the proposed tuple in one step.

## Website hosts and the GitHub Pages redirect

| URL                                                           | Result                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------- |
| `andersseen.github.io/Strata/`                                | 200, redirect page to `strata-www.pages.dev/docs`                 |
| `andersseen.github.io/Strata/GETTING-STARTED`                 | 404 status with the same redirect page (by design, as `404.html`) |
| `strata.andersseen.dev/docs/…`, `strata-www.pages.dev/docs/…` | 200 after the trailing-slash 308                                  |

Redirect run on `main`: 48106692757, success. Two hosts serve the site. The canonical link, sitemap, OG tags,
repository docs and the redirect name `strata-www.pages.dev`; the core and analog READMEs name
`strata.andersseen.dev`. Choosing one canonical host is a maintainer decision.

## Maintainer actions

1. Decide F5: option A or B, recorded with `GA-Decision: failure-behavior`.
2. Configure the governance controls above.
3. Accept or re-baseline the pipeline sequence (#208, #215, #218, #220, #230 and this PR).
4. Merge this PR, then the Version Packages PR (`1.0.0-rc.3`), then publish and qualify it.
5. Choose the canonical website host.
6. Report the Analog `onwarn` behaviour upstream.
