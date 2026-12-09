# RC3 final performance qualification (2026-12-09)

Branch `stabilize/rc3-final-performance-qualification`, base `4d0bcb3` (`main` after #232, manifests
`1.0.0-rc.2`). Follows the [final audit closure](final-audit-closure-rc2.md). The original independent audit
(2026-12-04, findings F1–F13, 7.3/10) is the reference; no new score is claimed. Nothing was published,
deployed or merged; no repository setting was changed; ForgeCMS was only read.

## Release state, as found and as proposed

| Fact                           | Value                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| On npm (all three packages)    | `1.0.0-rc.0` only, tagged `next` and `rc`; `latest` stays 0.2.2 / 0.13.0 / 0.17.0                             |
| `1.0.0-rc.1`, `-rc.2`, `-rc.3` | Not on npm (404). rc.1 was versioned by #222, rc.2 by #231; neither is ever to be published                   |
| Release run 48106693219        | Stopped at "Authorize release candidate", correctly: the ledger names RC0, the manifests name rc.2            |
| Pending changesets             | Three `@strata-sc/server-components` patches (two from #232, one from this branch)                            |
| Version rehearsal (this head)  | `changeset version` in a throwaway worktree: core, analog and server-components all `1.0.0-rc.3`              |
| `pnpm release:state`           | `VERSION_REQUIRED`                                                                                            |
| `pnpm release:lanes`           | source-packed RUN, current published NOT AVAILABLE, current frozen NOT AVAILABLE, historical RC0 RUN          |
| Release pipeline on this head  | Byte-identical to `main` (`tools/release/**` except the ledger, `release.yml`): this PR is no pipeline change |

The transition is RC0 (published) → rc.1, rc.2 (never published) → **rc.3** (the candidate). The next Version
Packages PR must stay unmerged until the RC3 pre-publication evidence and the pipeline acceptances below exist.

## Findings

| #   | Finding                               | This branch                                                                              | Disposition                                                       |
| --- | ------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| F1  | Repository and release governance     | Preflight re-run authenticated; a test now binds it to `release.yml`'s environment       | OPERATIONAL ACTION REQUIRED (9 NOT CONFIGURED, 1 UNVERIFIABLE)    |
| F2  | Artifact equivalence                  | Version rehearsal re-run; no package artifact changed except the server-components patch | RESOLVED (check); RC3 artifacts are produced only by its publish  |
| F3  | GA records bound to a running service | `release:ga:check` re-run authenticated: 7/7 verified PASS, 25 PARTIAL                   | RESOLVED (check)                                                  |
| F4  | No production operation or rollback   | ForgeCMS read-only; RC0→RC3 handoff below                                                | OPERATIONAL ACTION REQUIRED                                       |
| F5  | SSR failure safety                    | Response integrity re-run (Node, workerd); decision record prepared                      | PARTIALLY RESOLVED; `render-failure-default` decision pending     |
| F6  | Controller contracts                  | Unchanged                                                                                | RESOLVED                                                          |
| F7  | Server-only diagnostics, graph cost   | **Defect found and fixed** in #232's fast path (below); differential tests               | RESOLVED                                                          |
| F8  | Pipeline hardening                    | Ordered acceptance sequence re-derived; the two missing rehearsals run (success)         | RESOLVED (mechanism); acceptance markers are the maintainer's     |
| F9  | Dependency upgrades                   | No compatible fix exists for any remaining advisory                                      | RESOLVED (dispositions); risk acceptance pending                  |
| F10 | Performance gaps                      | **8-, 32- and 128-island profiles implemented and run**                                  | RESOLVED for the local harness; hosted runs listed below          |
| F11 | Adoption and website                  | Canonical host aligned; adoption and site suites re-run                                  | PARTIALLY RESOLVED (manual Safari, device, screen reader NOT RUN) |
| F12 | Dependency advisories                 | Production audit clean                                                                   | RESOLVED                                                          |
| F13 | Documentation consistency             | `strata.andersseen.dev` is canonical across metadata, sitemap, redirect, README and docs | RESOLVED                                                          |

## Performance profiles (F10)

`STRATA_PERF_ISLANDS` accepts 1, 3, 8, 32 and 128. 8 and 32 are representative grids; **128 is the bounded
stress profile: exactly `MAX_CLIENT_BOUNDARIES_PER_HOST`**, the protocol's per-host limit, which is unchanged
(a test reads the constant). A grid profile is the three distinct islands of the three-island profile plus:

- repeated **local** tiles (one component, many instances): signal inputs `sku` and `label`, a child component's
  `output()` handled inside the island, one public request each to its own path;
- repeated **installed-library** counters from `tests/full-stack-performance/perf-widgets`, partial-compiled by
  ngc and npm-installed from a tarball in **all four arms** (not Strata): signal inputs, local state only.

8 = 3 + 3 tiles + 2 counters, 32 = 3 + 15 + 14, 128 = 3 + 63 + 62. All four arms (A native, B controllers,
C Server Components, D both) render the same page; only Strata differs.

**Correctness, per arm and runtime (Node `node-server`, local workerd):** every instance rendered exactly once
in SSR with its own initial state; Strata boundary identities counted exactly (a repeated component as often as
it is rendered, a distinct one once); no private canary in HTML, props, API bodies or the hydrated DOM; each
click has exactly one effect on its own instance and no other; early clicks are replayed exactly once each;
SSR nodes are the hydrated nodes; `ApplicationRef.destroy()` runs each probed island's `DestroyRef` exactly
once and a destroyed island issues no request. New negative controls (arm D) must be rejected: a click on one
tile (or library counter) that also activates its sibling instance.

**Hydration phases** come from fixture probes (constructor, `afterNextRender`, effect, `DestroyRef`), identical
in all arms; the Strata runtime is not instrumented. Strata's preflight and client-reference resolution are
not separable without instrumenting it; they lie between "entry scripts loaded" and "first island
constructed". Local workerd is not deployed Cloudflare.

**Run:** `STRATA_PERF_ISLANDS=8|32|128 pnpm test:full-stack-performance`, 3 repetitions per arm and runtime,
3 hydration samples per repetition (n = 9 per cell), current source-packed candidate on the RC3 tuple, one
local Apple-silicon machine, Node 22. Every arm and runtime PASSES correctness in all three profiles; every
negative control, including the two new cross-instance ones, is rejected.

| Profile | Controllers browser bytes | Strata browser gzip (C − A) | Budget 5,120 B | Node SSR p50 A / D | workerd SSR p50 A / D |
| ------- | ------------------------- | --------------------------- | -------------- | ------------------ | --------------------- |
| 8       | 0 B (PASS)                | 1.6 KiB                     | PASS           | 5.66 / 6.47 ms     | 8.64 / 8.35 ms        |
| 32      | 0 B (PASS)                | 1.6 KiB                     | PASS           | 6.07 / 6.14 ms     | 7.86 / 8.04 ms        |
| 128     | 0 B (PASS)                | 1.6 KiB                     | PASS           | 6.58 / 6.84 ms     | 8.46 / 8.95 ms        |

The Strata browser cost does not grow with the island count: the runtime is fixed, and identities travel in
the HTML.

Hydration phases, median (p90), ms. "Last island rendered" is since navigation start; the others are from the
action:

| Profile | Runtime | Arm | Last island rendered | Strata commit | Click → effect | Replay (2 effects) | `destroy()` |
| ------- | ------- | --- | -------------------- | ------------- | -------------- | ------------------ | ----------- |
| 8       | Node    | A   | 32.2 (40.0)          | —             | 15.8 (17.9)    | 27.7 (41.4)        | 0.6 (1.0)   |
| 8       | Node    | D   | 32.6 (37.6)          | 32.8 (37.6)   | 15.2 (17.2)    | 27.4 (28.2)        | 0.7 (0.8)   |
| 8       | workerd | A   | 50.8 (305)           | —             | 16.3 (53.8)    | 42.9 (171)         | 0.6 (0.7)   |
| 8       | workerd | D   | 53.0 (121)           | 53.1 (121)    | 16.0 (17.8)    | 41.9 (77.7)        | 0.7 (0.7)   |
| 32      | Node    | A   | 29.6 (30.7)          | —             | 16.2 (16.4)    | 25.1 (27.2)        | 0.7 (0.8)   |
| 32      | Node    | D   | 31.2 (32.7)          | 31.3 (32.7)   | 16.2 (16.3)    | 25.3 (26.8)        | 0.8 (0.9)   |
| 32      | workerd | A   | 43.6 (52.9)          | —             | 16.4 (16.6)    | 35.7 (37.2)        | 0.7 (0.7)   |
| 32      | workerd | D   | 47.0 (51.7)          | 47.1 (51.7)   | 16.3 (18.3)    | 36.5 (41.1)        | 0.8 (0.9)   |
| 128     | Node    | A   | 33.7 (34.0)          | —             | 16.5 (17.8)    | 25.4 (27.6)        | 0.9 (1.8)   |
| 128     | Node    | D   | 36.2 (37.4)          | 36.2 (37.5)   | 16.3 (16.5)    | 27.2 (27.7)        | 1.4 (1.5)   |
| 128     | workerd | A   | 46.6 (60.5)          | —             | 16.5 (17.2)    | 37.2 (41.7)        | 0.9 (1.0)   |
| 128     | workerd | D   | 49.3 (67.8)          | 49.4 (67.9)   | 16.2 (18.3)    | 38.4 (42.0)        | 1.3 (1.4)   |

At 128 islands the full Strata arm renders its last island about 2.5 ms (Node) to 2.7 ms (workerd) after the
native baseline, and its host commit follows that render by under 0.1 ms; click and replay latency do not
change with the profile. The 8-island workerd tails (p90 to 305 ms, in A as well as C and D) are first-sample
outliers of the local workerd process, not a Strata cost. Arms B and C are in the per-profile reports.
**No latency gate exists or is claimed**; these are one machine's measurements.

**Comparisons not run for the grid profiles:** published `1.0.0-rc.0` cannot run them (its harness has no grid
fixture or installed-library islands, and its historical lane is pinned to its own harness `857fa82`), so the
RC0 comparison remains the 1- and 3-island one in the [audit-closure report](final-audit-closure-rc2.md). The
hosted Extended `performance` job still runs the 1- and 3-island profiles; the grid profiles are local only
until a maintainer adds them to Extended (a workflow change, not made here).

## Server-only fast path (F7): defect found and fixed

#232 parses a module only when it may contain a side-effect import or an export list. Differential testing
against the TypeScript parser found that the fast path ended a `//` comment between tokens only at LF. A
comment ended by **CR, U+2028 or U+2029** (all ECMAScript line terminators), or an `import`/`export` keyword
written with a Unicode escape, hid a real assertion or re-export, and the module was not parsed. A loaded module
was still refused when it resolved the assertion, but a `?raw` or `?url` import of it, which relies on the scan
alone, was not. Fixed in `16f8088` with a changeset (server-components patch).

| Check                                                                                                   | Result                                    |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Matrix: 19 separators × 10 forms × 5 contexts, fast path vs parser                                      | no module skipped (failed before the fix) |
| Scan set vs a scan that parses every module (CR, LS, PS, escaped keyword, type-only, strings, comments) | identical                                 |
| Hostile comment runs                                                                                    | linear (no backtracking blow-up)          |
| Development edit adds an assertion                                                                      | seen on the next scan (no verdict cache)  |
| Parses on the synthetic 150 / 2,000 / 8,000-module apps                                                 | 8 / 100 / 400, unchanged                  |
| Median scan, before → after the fix (local, 15 runs)                                                    | 2.3 → 2.4 ms, 32 → 31 ms, 133 → 130 ms    |

The fast path's other shapes (whitespace incl. NBSP and BOM, block comments, CRLF, escaped specifiers, aliased
and multi-line export lists, `export * as`, `export { default }`) were already correct. Installed packages use
the same function, so the fix covers them. Vite's optimizer path matches the resolved specifier, not text.

## SSR failure contract (F5)

Re-run on this head: `test:server-component-ssr-response` PASS on Nitro Node and Wrangler/workerd (generic
HTTP 500, `no-store`, no repository error or private value, recovery 200, explicit 400 for missing context).
`test:server-component-ssr-duplicate-install` PASS, 162 checks, 0 failing: single copy, duplicated source installs (Node and workerd), mixed wrapper/provider versions, one-sided wiring, an application `ErrorHandler` before and after the provider, and the published-RC0 duplicate negative controls (which must, and do, fail open).

The build warnings are import detection only. They are not proof that a running server is wired; the runtime
refusal of an `ErrorHandler` replacement and of a half-wired contract is the proof, and it fails closed.

**Recommended stable contract (Option A), prepared for `GA-Decision: render-failure-default`:** opt-in, and
enforced when used. Without `@strata-sc/server-components/ssr` an application keeps Angular/Analog's behaviour
(HTTP 200 for a failed render); missing or one-sided wiring warns at build time and is refused per request at
runtime; an application `ErrorHandler` that replaces the provider is refused; the complete integration gives
buffered fail-closed SSR (generic 500, `no-store`, redacted diagnostics). No breaking default in this line.

**Analog `onwarn` (upstream, not filed):** Analog 2.9.8 installs `build.rollupOptions.onwarn` that drops every
plugin warning (`this.warn`) in the SSR build. Reproduction: an Analog 2.9.8 app with any Vite plugin whose
`buildEnd` calls `this.warn("x")`; `vite build` prints nothing, while the same plugin through
`this.environment.logger.warn` prints. Strata already writes through the logger, so its warnings appear.

## Dependencies (F9, F12)

`pnpm audit --prod`: no known vulnerabilities. Full audit: 25 (21 high, 3 moderate, 1 low), all in build tooling
under `@analogjs/platform` 2.9.8, none shipped:

| Package   | Count           | Path                                                        | Fix needs                     | Compatible fix today                         |
| --------- | --------------- | ----------------------------------------------------------- | ----------------------------- | -------------------------------------------- |
| tar       | 21 high, 1 mod. | nitropack → @vercel/nft → @mapbox/node-pre-gyp → tar 7.5.24 | tar 8 (major)                 | none: node-pre-gyp 2.0.3 (latest) needs ^7.4 |
| minimatch | 2 moderate      | nitropack → archiver 8 → readdir-glob 3 → minimatch 10.2.6  | minimatch ≥ 11.0.8 (major)    | none: archiver 8 needs readdir-glob ^3 (^10) |
| esbuild   | 1 low           | @analogjs/vite-plugin-nitro 2.9.8 → esbuild 0.27.7          | 0.28.1 (0.x minor = breaking) | none within Analog 2.9.x                     |

Exposure: build machines extracting or globbing attacker-controlled archives or patterns, and the esbuild dev
server; the Strata packages and the deployed outputs contain none of them. Mitigation: build from the frozen
lockfile on CI, no untrusted archives in builds, no exposed dev server. Resolution condition: a Nitro/Analog
release on tar 8 and readdir-glob 4, or Analog 3 (out of scope). **Risk acceptance is proposed, not approved.**

## Qualification lanes (F9 of the brief)

`pnpm release:lanes` on this head gives state A correctly. New tests in `tools/ci/lib/qualification-lanes-rc3.test.ts`
(outside the pipeline tree on purpose) pin the RC3 transition: A (RC0 published, rc.2 manifests, changesets
pending), B (rc.3 versioned, unpublished: source-packed only, rc.1 and rc.2 reported skipped), C (rc.3
published, no capture: published lane runs, frozen does not), D (rc.3 captured: frozen lane runs, RC0 stays
historical). Registry errors other than 404 throw (fail closed); a skipped job is NOT AVAILABLE, never PASS.

## Pipeline acceptance sequence (F8)

RC0 was published by Release run **46026262608** on `3f6cd0b` (#203, Version Packages). The ledger's observed
publish is still run 45694359277 on `36dbd4c`; the intervals after it up to `3f6cd0b` are #204 (reverted by
#205) and #206, already accepted in the RC0 evidence. Since `3f6cd0b`, the first-parent merges that change
`RELEASE_PIPELINE_PATHS` are, in order:

| PR   | Merge     | Base      | Merged by  | `RC-Pipeline-Change: accepted` | Non-publishing rehearsal on exactly that pipeline                                                                                                      |
| ---- | --------- | --------- | ---------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #208 | `857fa82` | `3f6cd0b` | Andersseen | absent                         | Extended 46057150465 (dispatch, `main`): job success                                                                                                   |
| #215 | `9a58727` | `a8b42c7` | Andersseen | absent                         | Extended 48391887252 (dispatch 2026-12-09, suite `rc0`, on `9a58727` itself via the temporary ref `rehearsal/pipeline-215-9a58727`): job success (new) |
| #218 | `88ceed5` | `9a58727` | Andersseen | absent                         | Extended 46443980075 (schedule, `main`): job success                                                                                                   |
| #220 | `e1505e7` | `d498162` | Andersseen | absent                         | Extended 47844811123 (schedule, `main` `1e50430`): job success (new finding)                                                                           |
| #230 | `17a0407` | `9f8f649` | Andersseen | absent                         | Extended 48091155884 (dispatch, PR head `8d8494f`): job success, run failed elsewhere                                                                  |
| #232 | `4d0bcb3` | `14ce786` | Andersseen | absent                         | Extended 48391892608 (dispatch 2026-12-09, suite `rc0`, this branch at `1276f06`, pipeline identical to `4d0bcb3`): job success (new)                  |

Pipelines were matched by a fingerprint of the pipeline paths (the verifier's own rule: no pipeline path
differs between the merge and the run's head). The verifier requires the job, not the whole run, to succeed.
**This PR changes no pipeline path**, so it adds no interval.

Using the RC0 publication as the observed run is an existing ledger edit (it is a real, completed publish).
It is not the next publication, so it is not circular. Whether to move the observed proof to 46026262608
(dropping #204–#206 from the sequence) is the maintainer's choice; either way every row above needs its marker.

## Website and adoption (F11, F13)

`https://strata.andersseen.dev` serves the same document as `strata-www.pages.dev` (checked 2026-12-09). It is
now the canonical host in the site's canonical link, Open Graph, JSON-LD, sitemap, robots, the GitHub Pages
redirect target, the root README and repository docs. `strata-www.pages.dev` keeps working; `ci.yml`'s
deployment-environment URL is unchanged (a workflow edit). No package README named the old host, so no npm
artifact changes for this.

| Suite                                                                                        | Result                                                                                                                                         |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:adoption-paths` (Controllers only, Server Components only, both; packed tarballs) | PASS, 47 checks, 0 failing                                                                                                                     |
| Site e2e, `STRATA_ALL_BROWSERS=1` (Chromium, Firefox, WebKit, Pixel 7, iPhone 15 emulation)  | 263 passed, 0 failed; 2 skipped: the Tab-focus test on both WebKit projects (WebKit tabs past links, like Safari without full keyboard access) |
| Physical Safari, physical mobile devices, screen readers                                     | NOT RUN (no device or assistive technology available here)                                                                                     |

Playwright WebKit and device emulation are not Safari or a phone.

## Governance (F1)

`pnpm governance:preflight` (authenticated): 9 NOT CONFIGURED, 1 UNVERIFIABLE (`npm-token-scope`: listing the
environment's secrets answered 401 for this token). The preflight inspects `npm-publish`, which is the only
environment of `release.yml` and the one its credential-bearing job (`Version or publish`) uses; a new test now
fails if they diverge. Maintainer checklist (GitHub settings, none changed here):

1. Ruleset on `main`: require pull requests; require the `Verify` status check; block force pushes; block
   deletion; no bypass actors (administrators included, or an explicit, recorded exception).
2. Environment `npm-publish`: required reviewer (the maintainer); deployment branches `main` only;
   administrators cannot bypass.
3. Move `NPM_TOKEN` from repository to `npm-publish` environment secrets; npm granular token, publish only,
   `@strata-sc/*` only, with an expiry.
4. Enable private vulnerability reporting.
5. Re-run `pnpm governance:preflight` with a token that can read environment secrets.

## Maintainer decision record

Ready for approval (each needs a PR whose description records `GA-Decision: <scope>`; none is accepted here):

| Scope                                                   | Recommendation                                                                               | Evidence level                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------ |
| `render-failure-default`                                | Option A: opt-in, enforced when used; host behaviour without it                              | Runtime-tested (Node, workerd) |
| `api-stability-promise`                                 | Narrow stable API: the installed inventory as is; standard TS decorators; no new surface     | Inventory test                 |
| `protocol-stability-promise`                            | Freeze boundary protocols v1 and v2 and the build identity; limits as published              | Protocol and skew tests        |
| `defer-composition-rules`                               | Only the qualified composition and `@defer` shapes; everything else refused at build         | Composition matrix             |
| `navigation-strategy`                                   | Document navigation only; SPA navigation into a new Server Component stays unsupported       | Navigation no-go report        |
| `no-disconnect`                                         | Cancellation outside the stable contract; Node stream disconnect ends the body               | Disconnect tests               |
| `cloudflare-cold-start-memory`                          | No Cloudflare memory, CPU or cold-start guarantee                                            | Platform does not measure      |
| `no-unmarked`                                           | Explicit server-only marking only; unmarked package code is the application's responsibility | Graph tests                    |
| `angular-range`                                         | The qualified tuple only (rc-tuple.json); widen by evidence later                            | Tuple check                    |
| `post-1.0-semver-policy`                                | The published SemVer/deprecation policy, unchanged                                           | COMPATIBILITY.md               |
| `workerd-jit-limitation`, `serverfn-workerd-limitation` | Documented upstream limitations                                                              | Upstream                       |
| `risk-dispositions`, `documentation-complete`           | Review of RISKS and docs at the RC3 candidate                                                | This report                    |

Needing more evidence: the RC3 frozen capture, published-tuple Node and deployed runs, consumer migration.
Needing production operation: `persistent-node-deployment`, `cloudflare-complete-path`,
`observation-objectives`, `consumer-migration-rollback`. Streaming stays experimental.

## RC3 pre-publication evidence

Candidate identity is fixed only after this PR merges and `main` CI passes on its merge commit (Phase 3). Rows
and what exists now:

| Row                       | Binding / artifact              | Available now                                                                |
| ------------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| ci-verify                 | candidate                       | after merge (main CI on the merge SHA)                                       |
| release-pipeline-observed | pipeline + sequence above       | a successful rehearsal exists for all 6 intervals; all 6 markers missing     |
| baseline-frozen           | baseline registry (RC0 harness) | historical lane on RC0 runs; the binding is to RC0's harness, not RC3        |
| baseline-deployed         | baseline registry               | needs the approved isolated Cloudflare target (not run)                      |
| baseline-upgrade-rollback | baseline registry               | Extended `registry` on the candidate                                         |
| island-interaction        | candidate                       | Extended `performance` islands=both on the candidate                         |
| performance-scaling       | candidate                       | Extended `performance-scaling` on the candidate; the grid profiles are local |
| ssr-duplicate-install     | candidate                       | Extended `rc0` on the candidate                                              |
| node-production-source    | candidate                       | Extended `rc0` on the candidate                                              |
| adversarial-security      | candidate                       | Extended `adversarial` on the candidate                                      |
| deployed-source-packed    | candidate                       | needs the approved isolated Cloudflare target (not run)                      |
| prerelease-rehearsal      | candidate                       | Extended `rc0` on the candidate                                              |
| support-contract-review   | maintainer decision             | the decision record above                                                    |

Post-publication rows stay NOT RUN until RC3 is published: `rc-publication` (the Release run), `rc-frozen`
(capture `tests/full-stack-candidate` from the published rc.3, then Extended `registry`), `rc-node-production`
(`pnpm test:node-production:frozen` in Extended `rc0`), `rc-deployed`, `rc-upgrade-rollback`. Source-packed
evidence does not prove published-artifact behaviour, and RC0 rows are never relabelled.

## Ordering to publication

1. Merge this PR (maintainer). 2. Main CI on the merge SHA. 3. Dispatch Extended `all` on `main`. 4. Evidence
   PR: candidate identity, rows, pipeline sequence; maintainer adds `RC-Pipeline-Change: accepted` to #208, #215,
   #218, #220, #230, #232 (or a recorded ledger decision) and merges. 5. `pnpm release:rc:check --phase=pre`
   GO. 6. Only then merge the Version Packages PR (rc.3). 7. Release rechecks with `--phase=pre --publishing` and
   publishes. 8. Post-phase rows.

## ForgeCMS handoff (F3, F4)

ForgeCMS #130 (merged `067154e`) adopted RC0; `consumers/strata-editorial` pins `1.0.0-rc.0` with Angular
22.2.7, Analog 2.9.7, Nitro 2.13.6, Vite 8.3.8, Wrangler 4.161.0. Migration to RC3 (future, in ForgeCMS):
the three packages at `1.0.0-rc.3` exactly; Angular 22.3.2, Analog 2.9.8, Nitro 2.14.0, Vite 8.4.1, Wrangler
4.171.0, H3 1.15.11; controller registration now diagnoses undecorated or misordered decorators at startup;
a Node client disconnect ends a `streamResponse()` body; boundaries forwarded into a boundary and conditional
projection into islands are refused at build; the `/ssr` contract refuses a replacing `ErrorHandler` and
one-sided wiring; verify `npm ci` integrity against the published tarballs; re-run its packed SSR journey,
`qualify:operations` and `qualify:performance`.

The next operational milestone (not engineering here): an authorized persistent Node target, immutable
artifacts, real service activation and identity check, a real A → B → A rollback, structured observation
records, seven days of persistent Node and fourteen days of real consumer observation. The external rollback
workflow (`persistent-node-external.yml`) exists but has never run against a real target.

## Verification

Local, on this branch (Apple M4, Node 22.23.1, 2026-12-09):

| Check                                                                      | Result                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `pnpm install --frozen-lockfile`, `format:check`, `typecheck`, `build`     | PASS                                                    |
| `pnpm lint`                                                                | 0 errors; 3 warnings, all also on `main` (import order) |
| `pnpm test` (packages, release 421, GA 179, performance tools 212, CI 149) | PASS                                                    |
| Server-components unit suite                                               | 533 passed                                              |
| `test:server-component-ssr-response`, `-ssr-duplicate-install`             | PASS, 0 failing                                         |
| `test:adoption-paths`; site e2e on five browser projects                   | PASS (47 checks); 263 passed, 2 skipped, 0 failed       |
| Public docs sync (`apps/www/scripts/public-docs.ts --check`)               | in sync                                                 |
| Full-stack performance 8 / 32 / 128 islands, 3 repetitions                 | PASS                                                    |
| `release:state`, `release:lanes`, version rehearsal, `release:ga:check`    | as reported above                                       |

Hosted: Extended `rc0` on this branch (48391892608) passed its rehearsal, lanes, artifact-transfer and GA
report jobs; the PR's CI result is recorded on the PR. `test:consumer` was not run (frozen RC0 lanes are red by
design). NOT RUN: deployment, physical Safari and devices, screen readers, any publication.
