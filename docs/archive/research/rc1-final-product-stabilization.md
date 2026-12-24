---
type: research
---

# RC1 final product stabilization (2026-12-08, branch `stabilize/rc1-final-product-stabilization`)

Finishes what [#221](rc1-product-runtime-excellence.md) left open before an RC1 can be qualified. Base: `main`
at `1e50430`. Nothing was published, deployed or merged. `1.0.0-rc.0`, its frozen locks and the RC0 contract are
untouched. GA stays **NO-GO**. Items that were not completed are listed under [Not done](#not-done).

## What changed

| Area            | Change                                                                                                    | Evidence                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Dependencies    | Dependabot #223–#229 integrated in grouped commits and closed; fixtures on the proposed tuple             | [tuple](../../COMPATIBILITY.md#proposed-rc1-framework-tuple)    |
| Security        | `tar` and `minimatch` raised to the patched release of their current major                                | [Dependency security](#dependency-security)                     |
| Controllers     | A Node client disconnect ends a `streamResponse()` body; nothing else is cancelled                        | `client-disconnect.test.ts`, real sockets                       |
| Composition     | Boundaries forwarded into a boundary and unreadable package slots are refused at build time               | `projection.test.ts`, `package-template.test.ts`                |
| SSR integration | The build warns when Server Components exist and `/ssr` is never imported; `ssrFailureContract: "ignore"` | `plugin.test.ts`; www and Relay now adopt the contract          |
| Adoption        | Three paths (Controllers, Server Components, both) verified from packed tarballs                          | `pnpm test:adoption-paths`                                      |
| Website         | Five demonstrations under `/demos`                                                                        | `apps/www/e2e/demos.spec.ts`, `pnpm test:www:server-components` |
| Website         | A smooth section scroll is no longer cancelled in WebKit                                                  | `landing.spec.ts`, five Playwright projects                     |
| Release tooling | Extended rehearses the artifact transfer; publish-time verification refuses an unrecorded tarball         | `artifact-equivalence.test.ts`                                  |
| Pages redirect  | Upload and deploy run in separate jobs                                                                    | not verifiable before it runs on `main`                         |
| Measurement     | Island timing adds three islands, a real click and a published-tarball lane                               | [Hydration timing](#hydration-timing)                           |

## Disposition of the items #221 left open

| #221 item                                                | Disposition                                                                                                                                   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Cancellation and timeout feasibility                     | **Done.** [Cancellation findings](#cancellation-findings). One fix shipped; no signal is exposed.                                             |
| Safer SSR integration                                    | **Done.** Build warning plus an explicit opt-out. The default render-failure behaviour is unchanged; that decision stays with the maintainer. |
| Further server-only diagnostics                          | **Not done.** No diagnostic changed. The existing suites pass on the proposed tuple.                                                          |
| Wider `@defer` matrix                                    | **Partly done.** The existing matrix was run again on the proposed tuple and passes. No new shape was characterized.                          |
| Signals, outputs and repeated-island classification      | **Done.** [Composition matrix](../../COMPATIBILITY.md#composition-matrix), exercised in a browser on the production site.                     |
| Remaining request-lifecycle scenarios                    | **Done** for client disconnect in every stage and for replayed invocations on workerd. Timeouts stay the application's.                       |
| Angular 22.3 qualification                               | **Partly done.** Every local suite runs on 22.3.2. Hosted Extended, the frozen capture and a deployed run have not run on it.                 |
| Website demonstrations                                   | **Done.** Controllers playground, Server Components showcase with the composition page, security, recovery and performance.                   |
| Three-path adoption example                              | **Done.** `examples/full-stack-recipe/paths/`.                                                                                                |
| Hydration lanes A and C, workerd timing                  | **Partly done.** Lanes B and C on Node. Lane A (RC0 on its original toolchain) and workerd timing were not measured.                          |
| GA decision write-ups                                    | **Done as proposals.** [GA contract proposals](#ga-contract-proposals). None is accepted.                                                     |
| Release rehearsal and RC-gate runs                       | **Done.** [Release state](#release-state).                                                                                                    |
| Build-input manifest review                              | **Done.** The verification now refuses a tarball that was packed but never recorded.                                                          |
| Governance preflight                                     | **Done, report only.** [Governance](#governance-preflight).                                                                                   |
| Local Cloudflare routing verification                    | **Done.** [Cloudflare routing](#cloudflare-routing).                                                                                          |
| Entwine verification                                     | **Done.** `entwine check` 0.5.1 passes on this branch.                                                                                        |
| Mobile WebKit `the navigation marks where the reader is` | **Fixed.** The smooth scroll was cancelled by a focus call; the test passes on all five projects in two consecutive full runs.                |

## Dependency security

`pnpm audit --prod`: no known vulnerabilities, before and after.

Full tree, before (on `e1505e7`, #221): 25 findings (20 high, 4 moderate, 1 low). After: 25 findings (21 high, 3
moderate, 1 low). The count did not fall because every remaining advisory is fixed only in a later major:

| Package     | Installed | Fixed in | Reached through                            | Disposition                                                                                                                                                   |
| ----------- | --------- | -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tar`       | 7.5.24    | 8.0.0    | Nitro → `@vercel/nft` (build time)         | Raised to the last 7.x. 8.x is outside Nitro's range; extraction of untrusted archives is not a path Strata or a build exercises. Accepted until Nitro moves. |
| `minimatch` | 10.2.6    | 11.0.x   | Nitro, ESLint (build and lint time)        | Raised to the last 10.x. Patterns come from the repository's own configuration. Accepted.                                                                     |
| `esbuild`   | 0.27.7    | 0.28.1   | Analog's Nitro plugin (development server) | Part of the pinned Analog tuple. The advisory concerns the development server. Accepted.                                                                      |

None of these packages is a dependency of a published Strata package, and none runs in a deployed application.

## Cancellation findings

Measured with raw sockets against `node:http` and H3's Node listener, the stack Nitro's `node-server` mounts.

- Of the events Node offers, only the **response closing before it finished** identifies a disconnect. The
  request's own `close` also fires when a body was read to its end.
- A disconnect during a guard, the factory, an interceptor or the handler cancels nothing: every stage runs to
  completion and cleanups run once, last registered first. Strata adds no listener beyond what a native H3 route
  has, and concurrent requests are not disturbed.
- **Fixed:** a `streamResponse()` body used to keep producing after the client left. It now stops at the
  producer's next `yield` and runs its cleanups once. `onRequestSettled` reports it as `cancelled`.
- A producer blocked in an `await` is not interrupted. No `AbortSignal` is exposed.
- workerd reports no disconnect to the Worker, so a body must be finite there.
- Wrangler 4.171.0's local proxy runs one more invocation of a failing `GET` than it reports (4 for a reported
  3); 4.161.0 ran exactly the reported number. The per-invocation invariant is unchanged and exact; the reported
  attempts are now treated as a lower bound. This is local tooling behaviour, not a statement about Cloudflare's
  network.

## SSR integration

- The plugin warns at the end of a server build that contains Server Components and never loads
  `@strata-sc/server-components/ssr`. It reports imports only: it cannot tell whether the application handles
  failures another way, and an import does not prove both halves are wired (that is still refused at runtime).
- `ssrFailureContract: "ignore"` states the choice to keep the host behaviour.
- The documented recipe is verified behind a caching reverse proxy: a failed render answers 500 with `no-store`
  and is never cached, and a cacheable response is (`pnpm test:adoption-recipe`, published RC0).
- The website and Relay adopt the contract. The fixture that measures the host default opts out explicitly.
- A trap found while building the playground is now documented: an Analog application without a file under
  `src/server/routes/api` forwards `/api` requests with the prefix stripped, so a controller registered at
  `/api/...` answers 404. One native route makes Nitro own the prefix.

## Hydration timing

One Apple M4 developer machine, Chromium through Playwright 1.65.2, Node 22.23.1, the proposed RC1 toolchain,
21 cold-context samples per variant after one discarded warm-up. No threshold is derived from any time.

Lane B compares the **published `1.0.0-rc.0` tarball**, fetched with `npm pack` and checked against the
registry's `sha512` integrity, with the candidate packed from this branch, in the same fixture and toolchain
(`STRATA_PUBLISHED_TARBALL`). Lane C is the candidate alone. Two alternating repetitions of each.

Ranges are the two repetitions. "Window" is the observer's host preflight plus commit. "Interactive" is the
page's clock when a real click on the last interactive island was answered by that island's own output.

| Variant    | Window median ms, RC0 | Window median ms, candidate | Window p90, RC0 | Window p90, candidate | Interactive median ms, RC0 | Interactive median ms, candidate | Interactive p90, RC0 | Interactive p90, candidate |
| ---------- | --------------------- | --------------------------- | --------------- | --------------------- | -------------------------- | -------------------------------- | -------------------- | -------------------------- |
| local-1    | 0.8                   | 0.9                         | 0.9             | 1.0                   | 105–127                    | 106–126                          | 119–224              | 130–135                    |
| local-3    | 1.0–1.1               | 1.1                         | 1.1             | 1.2                   | 104–160                    | 104–121                          | 106–192              | 128–129                    |
| local-8    | 1.3                   | 1.5                         | 1.4             | 1.6–1.8               | 101–126                    | 104–122                          | 103–150              | 126–147                    |
| local-32   | 2.4–2.5               | 3.0–3.1                     | 2.6–2.7         | 3.5–3.9               | 102–103                    | 107–123                          | 105–126              | 133–138                    |
| package-1  | 0.8–0.9               | 1.3                         | 0.9             | 1.5–1.6               | 102–103                    | 108–123                          | 104–107              | 129–134                    |
| package-3  | 1.1                   | 1.6–1.7                     | 1.2             | 1.7–2.1               | 102–104                    | 105–120                          | 105–121              | 124–138                    |
| package-8  | 1.5                   | 2.1–2.3                     | 1.6–1.7         | 2.2–2.5               | 113–115                    | 112–144                          | 136–139              | 117–168                    |
| package-32 | 2.9–3.0               | 3.9–4.3                     | 3.5–3.7         | 4.3–4.6               | 123–133                    | 115–130                          | 149–160              | 142–154                    |
| mixed-32   | 3.0–3.5               | 3.7–4.4                     | 3.7–4.0         | 4.1–5.0               | 117–144                    | 117–142                          | 151–161              | 138–159                    |

Page JavaScript for these fixtures is about 330 B gzip smaller on the candidate (92,264 against 92,596 B for
`local-1`).

**What this shows.** The observed window is longer on the candidate: 0.1 to 0.6 ms for local islands and 0.4
to 1.3 ms for installed-package islands, growing with island count. Time to a confirmed interaction does not
move with it: the candidate's ranges overlap RC0's in every variant, and the spread between two repetitions of
the same build (up to 56 ms at the median) is far larger than the window difference.

**What it does not show.** A real click through the browser driver costs about 60 ms by itself, so this method
cannot resolve a sub-millisecond difference. The explanation that the first change detection moved inside the
window is consistent with these numbers and is still not proven: the eight lifecycle phases were not timed
separately. Lane A, workerd and tail percentiles beyond p90 were not measured.

No optimization was made, and the atomic first change detection was kept.

## Browser size

Full-stack performance harness, one island and one controller, proposed RC1 tuple:

| Measure                          | Published RC0 (Angular 22.2.7) | #221 candidate (22.2.7) | This candidate (22.3.2) | Budget  |
| -------------------------------- | ------------------------------ | ----------------------- | ----------------------- | ------- |
| Server Components overhead, gzip | 4,623 B                        | 3,725 B                 | 3,710 B                 | 5,120 B |
| Controllers overhead, browser    | 0 B                            | 0 B                     | 0 B                     | 0 B     |

The three columns were built with different framework versions, so the last step (3,725 → 3,710 B) is not
attributed to a Strata change. The run packed the tree before the build warning was added; that change is
server-side build code and cannot reach a browser bundle. The final run on the committed head is recorded under
[Local verification](#local-verification).

## Adoption paths

`pnpm test:adoption-paths` assembles each path outside the workspace from the documented recipe plus an
overlay, installs the packed candidate with npm on the proposed tuple, and checks installed packages, types,
the production build, server rendering, HTTP behaviour and one browser interaction.

| Path                   | Installed           | Not installed       | Result |
| ---------------------- | ------------------- | ------------------- | ------ |
| Controllers only       | `core`, `analog`    | `server-components` | PASS   |
| Server Components only | `server-components` | `core`, `analog`    | PASS   |
| Both                   | all three           | —                   | PASS   |

Without Strata's API boundary, Analog on this tuple answers a `POST` to an unknown `/api` path with 500, not 404. That is the host's behaviour and one reason the recipe declares the boundary.

## Website demonstrations

| Demonstration     | What is real                                                                                        | Browser tests |
| ----------------- | --------------------------------------------------------------------------------------------------- | ------------- |
| Controllers       | Real controllers on an in-memory sandbox per visitor: validation, guards, lifecycle order, cleanups | 7             |
| Server Components | Server-rendered document, five islands, DOM node reuse, document navigation, composition matrix     | 5             |
| Security          | The diagnostic is produced by three real Vite builds in a unit test; the page is a Server Component | 1 (+3 builds) |
| SSR and recovery  | Evidence recorded from the isolated fixture, never from the documentation application               | 1             |
| Performance       | The measured candidate's sizes and latencies, generated from the harness report                     | 1             |

The playground holds no authentication and no private data, and its sandboxes are bounded and expire. The
recovery page shows a recording: failure scenarios run only in `apps/analog-fixture`. The performance page
shows local measurements from one machine and says so; it is not production telemetry.

**The site's own leak gate failed on the first version of this area**, and was not relaxed. Two islands
produced browser chunks named like server-only modules, and the security page shipped the plugin's diagnostic
text in browser JavaScript. The islands were renamed, the example became a Server Component, and the gate now
also covers the demonstration modules and their canary (154 checks, Node and local workerd).

The Volt UI MCP server was unreachable during this work, so component inputs were taken from the installed
package's type declarations.

## Cross-browser

`STRATA_ALL_BROWSERS=1`, production build, 265 tests on Chromium, Firefox, WebKit, Pixel 7 and iPhone 15
profiles: no failure. Before the accessibility cases were extended to the demonstrations the suite had 185 tests: 183
passed and 2 skipped, twice in a row. The extended accessibility file passes 118 of 120 with the same 2 skips.
The two skips are an existing WebKit exclusion in
`accessibility.spec.ts`. Every demonstration is also checked in light and dark themes with reduced motion requested (named
controls, one main heading, no horizontal overflow), and the playground has a keyboard-only test.

This is Playwright's WebKit and device emulation. It is not a claim about Safari, a physical device or a screen
reader.

## Cloudflare routing

- `apps/www`, `BUILD_PRESET=cloudflare-pages`, Nitro 2.14.0: `_routes.json` is written **inside** the deployed
  directory (`dist/analog/public`), 1 include and 41 excludes (limit 100). Excluded: the prerendered documents
  (`/`, `/docs/**`) and static assets. Every `/demos/**` document and `/api/**` request reaches the Worker.
- `apps/analog-fixture` still gets the file beside the deployed directory; `pages-routing.ts` accepts either
  and requires dynamic requests to stay on the Worker in both.
- Verified on Wrangler 4.171.0's local Pages runtime (workerd 1.20261201.1): server rendering and the full
  browser suite, 37 tests. **This is local workerd, not deployed evidence.**
- The Pages redirect failure (run 47558156284): the artifact was finalized, and the deploy step listed no
  artifact 0.7 s later in the same job. Upload and deploy are now separate jobs. The fix cannot be confirmed
  until the workflow runs on `main`.

## GA contract proposals

Proposals for the maintainer, based on what is implemented and tested. **None is an accepted decision**, no
existing GA requirement is removed, and each still needs a merged PR with a `GA-Decision:` line.

| Decision                       | Proposal                                                                                                                                                                                                                                       | Evidence                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Stable public API              | Core decorators and definitions; `registerControllers` with its options and request, guard, interceptor, factory and error types; `ServerComponent`, `StrataClientBoundary`, `provideClientReferences`, the Vite plugin, `/navigation`, `/ssr` | `tools/package-consumer/public-api.json`                                              |
| Experimental public API        | `streamResponse` and its types, the request and hydration observers, skew recovery, `ssrFailureContract`                                                                                                                                       | changesets; each is marked experimental in its README                                 |
| Angular compatibility          | One qualified minor per release line; the declared range stays an installation range. Narrow it only when a defect ties Strata to a version                                                                                                    | 22.2.7 and 22.3.2 both pass every local suite                                         |
| Native H3 coexistence          | Supported with a declared API boundary and listed native routes; H3 v2 stays unsupported                                                                                                                                                       | adoption recipe, `/api` trap above                                                    |
| Composition shapes             | Promise only the rows marked supported in the matrix; keep projection into islands experimental                                                                                                                                                | [matrix](../../COMPATIBILITY.md#composition-matrix)                                   |
| `@defer`                       | Supported inside an island's own template; hydrate triggers around an island experimental; refused in server-owned templates                                                                                                                   | `test:server-component-defer`                                                         |
| Serialization protocol         | Freeze v1 and v2 as they are; no v3. A change of wire format is a major                                                                                                                                                                        | no defect found in #221; differential test                                            |
| Server-only confidentiality    | Promise it for modules that carry the assertion and for Server Component classes. Unmarked modules stay outside the promise                                                                                                                    | `test:server-component-server-only`, security suites                                  |
| SSR failure integration        | Keep the contract opt-in for 1.0 with the build warning. Making it the default changes behaviour and belongs in a major                                                                                                                        | `test:server-component-ssr-response`, recipe                                          |
| Request cancellation           | No cancellation signal in 1.0. A disconnect ends a stream body on Node only                                                                                                                                                                    | [findings](#cancellation-findings)                                                    |
| Finite streaming               | Bodies must be finite; keep `streamResponse` experimental                                                                                                                                                                                      | `stream-lifecycle.test.ts`, workerd replay                                            |
| Cloudflare resource guarantees | Promise deterministic browser-size budgets only. No CPU, memory or cold-start guarantee                                                                                                                                                        | performance harness; no deployed telemetry                                            |
| Post-1.0 SemVer                | A new build-time refusal of a composition that already misbehaved is a patch; a refusal of something that worked is a major; experimental API may change in a minor                                                                            | the RC1 changesets are this policy applied                                            |
| Migration and deprecation      | Deprecate for one minor with a diagnostic before removal; every behaviour correction ships with a changeset and a migration row                                                                                                                | [migration guide](../../COMPATIBILITY.md#migrating-from-100-rc0-to-the-rc1-candidate) |

## Release state

| Command                                  | Result                                                                                                                                                                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release:state`                          | `VERSION_REQUIRED`: 3 pending changesets follow the Version Packages flow                                                                                                                                                                                                  |
| `release:verify`                         | PASS before the merge of `main` (`1.0.0-rc.0` on npm). After it the manifests say `1.0.0-rc.1`, which is not published, so the command waits for the registry and was stopped                                                                                              |
| `release:rc:rehearse`                    | Every rehearsal check passes, before and after the merge of `main`: `next` moves, `latest` is never touched, stable 1.0 is blocked without authorization and a GA GO. Verdict **NO-GO** for this head, as required: the ledger belongs to RC0 and the source is unreleased |
| `release:rc:check --phase=post`          | **GO** for the published RC0 candidate `97d4029`                                                                                                                                                                                                                           |
| `release:ga:report`, `release:ga:check`  | **NO-GO**: PASS 7, PARTIAL 25. First blockers: 268 build inputs and the package source differ from RC0                                                                                                                                                                     |
| `changeset version` (throwaway worktree) | `1.0.0-rc.1` before the merge of `main`; **`1.0.0-rc.2`** after it. Prerelease mode stays `rc`                                                                                                                                                                             |

**The version changed under this branch.** While this work was in progress the maintainer merged Version
Packages #222 into `main` (`9f8f649`), and `main` is merged into this branch. The effect:

- The manifests on `main` and here say `1.0.0-rc.1`. That version was built from #221's five changesets only
  and is **not published**: npm still serves `1.0.0-rc.0` on `next`.
- This branch carries three more changesets (stream disconnect, projection forwarding, SSR contract warning),
  all `patch`. The next Version Packages PR will therefore propose **`1.0.0-rc.2`**, not `rc.1`.
- So the requirement that the candidate stay `1.0.0-rc.1` can no longer hold with this branch's package changes
  included. The maintainer has to choose: publish `rc.1` as it is on `main` and ship this branch as `rc.2`, or
  never publish `rc.1` and let the first published candidate after RC0 be `rc.2`. Reverting #222 to recover the
  number is possible but rewrites the release history of `main`, and is not recommended. No version was edited
  by hand.

The [migration guide](../../COMPATIBILITY.md#migrating-from-100-rc0-to-the-rc1-candidate) lists what can break
across all eight corrections, whichever number carries them.

**Pipeline requalification.** Release-pipeline paths (`tools/release/**`, `release.yml`) changed after RC0's
publication in #215, #218 and #220, and again here: the Changesets CLI moved to 3.1.0, the artifact transfer
actions were upgraded, and `tools/release/artifacts.ts` now refuses unrecorded tarballs. SPEC-004 accepts one
such change per qualification, so the maintainer must decide the requalification path before RC1. The PR
description does not carry the maintainer-only acceptance marker.

## Governance preflight

Report only; no setting was changed. All ten items are **not configured**: a pull-request rule on `main`, the
required `Verify` check, force-push and deletion protection, bypass restrictions, the `npm-publish` environment
and its reviewers and branch policy, `NPM_TOKEN` as an environment secret instead of a repository secret, and
private vulnerability reporting. [Settings](../../REPOSITORY.md#release-governance).

## Local verification

No single local run covers every suite on the final head: the full sequential run was stopped when `main`
moved, and its results before that point are kept below with the commit they ran on. The hosted runs on the
pushed head are the complete record.

| Commit                       | Passed                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| After merging `main`         | `format:check`, `lint`, `typecheck`, `build`, `test` (includes `test:release`, `test:ga`, `test:performance-tools`, `test:ci`), `release:state`, `release:rc:rehearse`                                                                                                                                                                 |
| `3a1202d`                    | `test:package-consumer`, `test:analog` and its streaming, headers, forms, correlation and observability suites, `test:analog-packed-di-consumer`, `test:server-components`, and the navigation, defer, server-only, security, request-context, authorization, failures and SSR-response suites                                         |
| `9ff170c`                    | `test:consumer:types` (TypeScript 6.0 and 5.9), `actionlint`, `entwine check`                                                                                                                                                                                                                                                          |
| Earlier heads of this branch | deployment skew, optimized dependencies, the Server Components package consumer, installed islands, the full-stack package consumer, multi-isolate, adversarial security (smoke), `test:www:server-components` (Node and local workerd), `test:adoption-paths`, `test:full-stack-performance`, the website on five Playwright projects |

Not run locally: `test:full-stack-registry-consumer`, `test:full-stack-registry-upgrade-rollback`,
`test:adoption-recipe`, `test:node-production`, `test:persistent-node`, `test:full-stack-frozen-candidate`,
`test:server-component-ssr-duplicate-install`, `test:server-component-dev`, `test:server-components:cloudflare`
and `test:relay:server-components`. Hosted Verify and Extended run them.

`pnpm test:consumer` is the M1 experiment, blocked since September and outside CI. It still reports BLOCKED and
is not part of this verification.

## Hosted verification

Draft PR #230. Two kinds of run: `Verify` on the pull request, and a manual `Extended` (`suite=all`) dispatch
on the branch, which holds no secret and deploys nothing.

**Extended run 48045210931** (commit `5f9dbf1`): 12 jobs passed, 6 failed.

| Job                                                                          | Result | Reading                                                                                                                                  |
| ---------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Release artifact transfer rehearsal: pack, record, upload                    | PASS   | The real hosted round trip with the upgraded actions                                                                                     |
| Release artifact transfer rehearsal: download, verify, negative controls     | PASS   | Changed, missing, unrecorded and unplanned artifacts are refused                                                                         |
| RC readiness report and prerelease rehearsal; GA readiness report            | PASS   | Reports only                                                                                                                             |
| Full-stack performance baseline; controller scaling                          | PASS   | Size budgets hold on hosted Linux                                                                                                        |
| Source-mutated security qualification                                        | PASS   |                                                                                                                                          |
| Node production process (source-packed candidate)                            | PASS   |                                                                                                                                          |
| Production SSR integrity; SSR contract with a duplicated installation        | PASS   |                                                                                                                                          |
| Published package on Cloudflare Pages (build and local workerd rehearsal)    | PASS   | Not a deployment                                                                                                                         |
| Consumer type-closure                                                        | PASS   |                                                                                                                                          |
| Published full-stack tuple; published A/B upgrade and rollback               | FAIL   | **Defect of this branch, fixed in `3a1202d`.** The streaming check required the new disconnect behaviour from the published `1.0.0-rc.0` |
| Angular compatibility lane                                                   | FAIL   | **Defect of this branch, fixed in `3a1202d`.** The lane asked npm for `@angular/build@22.3.2`, which does not exist                      |
| Frozen release candidate; Node production (frozen); persistent Node (frozen) | FAIL   | **By design, not fixed.** See below                                                                                                      |

**The frozen RC0 lanes cannot pass on this branch.** They reinstall the RC0 capture and require the fixture and
the workspace tools to match it. This branch moves both on purpose (Angular 22.3.2, Playwright 1.65.2, Wrangler
4.171.0), and the checks answer exactly as written: recapture, never reuse a stale candidate. The capture was
not rewritten and the checks were not relaxed. RC0's own qualification is unaffected: its hosted evidence is
recorded, and `release:rc:check --phase=post` still answers GO. The lanes turn green again when a candidate is
captured for the next published candidate. Until then these three jobs, and the weekly schedule
that runs them, stay red on `main` after this merge.

**Verify on the pull request** (first push): 11 of 13 jobs passed. The two failures were ordering mistakes in
this branch's own pushes, not product defects: the public documentation had not been synced, and documents
linked to this report before it was committed.

**After the fixes and the merge of `main`** (commit `8d8494f`):

- `Verify` on the pull request: all 14 jobs pass (2 are skipped by design: the website deployment and the
  Pages redirect).
- Extended run 48091155884: the published A/B upgrade and rollback now passes, which confirms the streaming
  fix on hosted Linux. The three frozen RC0 lanes fail as described above.
- The published full-stack tuple and the Angular compatibility lane now stop with **NOT AVAILABLE** (exit 3),
  for a new reason that is not a defect: with #222 merged the manifests name `1.0.0-rc.1`, and that version is
  not on npm. The same jobs answer the same way on `main`. Both were run locally against the published
  `1.0.0-rc.0` instead (`STRATA_REGISTRY_*_VERSION`), with Angular 22.3.2 and `@angular/build` 22.3.0: 0 failing
  checks, which confirms the lane fix. Because that job stops early, its `test:adoption-recipe` and
  `test:adoption-paths` steps have not run hosted; `test:adoption-paths` passes locally.

## Not done

- Server-only diagnostics and graph performance: no import-chain improvement and no traversal measurement.
- `@defer`: no new shape beyond the existing matrix.
- Hydration: the eight phases timed separately, lane A, workerd timing and a stress profile.
- Physical Safari, real devices and screen readers.
- A deployed Cloudflare run, and a frozen capture on the proposed tuple (needs the published RC1).
- A regenerated `analog-integration-baseline` report.

## Before publishing RC1

1. Maintainer: configure repository protection and the `npm-publish` environment, and move `NPM_TOKEN` into it.
2. Maintainer: review and merge this PR. Decide how `release-pipeline-observed` is requalified: #215, #218,
   #220 and this branch all changed release-pipeline paths after RC0's publication.
3. On the merged commit: hosted `Verify` and Extended (`all`). Expect the three frozen RC0 lanes to fail until
   step 6. Confirm the artifact rehearsal and the Pages redirect.
4. Decide the version question under [Release state](#release-state). Then let the Version Packages PR
   regenerate (it will propose `1.0.0-rc.2`) and merge it. Do not edit versions by hand, and stay in
   prerelease mode.
5. Publish through `release.yml` with the RC authorization, then run `release:rc:check --phase=post` and the
   registry and deployed qualifications on the published tuple.
6. Capture the frozen candidate for the published version on the proposed tuple, which turns the frozen lanes green
   again, and record the RC1 contract in `COMPATIBILITY.md` only then.
