---
type: research
---

# RC1 product and runtime excellence (2026-12-04, branch `stabilize/rc1-product-runtime-excellence`)

Partial delivery of the RC1 development brief. Nothing was published, deployed or merged, RC0 and its frozen
locks are untouched, and GA stays **NO-GO**. Base: `e1505e7`. Not every item was done; see
[Not done](#not-done).

## What changed

| Area                | Change                                                                                                               | Evidence                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Analog structure    | `register-controllers.ts` (about 1750 lines) split into internal modules; no new export                              | existing tests unchanged; same bundle size; no runtime import cycle                           |
| Analog registration | Unknown options, unregistrable paths, non-router and non-array arguments are refused; router failures name the route | `registration-diagnostics.test.ts`. Before: `{ guard: [...] }` registered the route unguarded |
| Core decorators     | Legacy, bare and misapplied decorators fail with an actionable `TypeError`                                           | `decorator-diagnostics.test.ts`                                                               |
| Composition         | Nested boundaries and conditional projection into local islands are refused at build time                            | `projection.test.ts`. Before: silently inert island, or lost content                          |
| Hydration           | A throwing first change detection rolls the host back                                                                | `test:server-component-failures`, `ngOnInit` case                                             |
| Browser size        | Smaller parsed-payload validator; skew recovery tree-shaken unless used                                              | `boundary-parse.test.ts` (differential, 20,000 payloads)                                      |
| Tooling             | Browser suites own their server and verify the application identity                                                  | `test-server-isolation.test.ts`                                                               |
| Website             | Firefox `commitStyles` error fixed locally                                                                           | [handoff](angular-movement-commitstyles-handoff.md), regression test                          |
| Packages            | READMEs rewritten for adopters and synced to the site                                                                | `www:docs:sync`                                                                               |

## Measurements

One Apple M4 developer machine. No threshold is derived from latency.

**Browser size**, full-stack performance harness, Angular 22.2.7 tuple, one island: Server Components overhead
**4,623 B gzip (published RC0) → 3,725 B (candidate)**, budget 5,120 B. Controllers add 0 B in both.

**Hydration**, `test:server-component-installed-island-performance`, 21 samples, Chromium, Angular 22.3.0, RC0
source `e1505e7` against the candidate, three alternating runs, median host preflight + commit in ms:

| Islands | Local RC0 | Local candidate | Package RC0 | Package candidate |
| ------- | --------- | --------------- | ----------- | ----------------- |
| 1       | 0.8       | 0.8–0.9         | 0.8–0.9     | 1.2–1.3           |
| 8       | 1.3–1.4   | 1.4–1.5         | 1.4–1.5     | 2.0–2.2           |
| 32      | 2.4–2.6   | 2.6–3.3         | 2.6–2.9     | 3.6–4.7           |

**The installed-package rows are higher on the candidate.** With the new `detectChanges()` removed they return
close to RC0 (0.9 and 1.4 ms at 1 and 8); restoring the old validator does not help. The likely reason is that
the first change detection now runs inside the measured window instead of after it. That is an inference: total
time to interactive was not measured separately. Not measured: three islands, workerd, deployed.

## Local verification

Passed: `format:check`, `lint`, `typecheck`, `test`, `build`, `test:ci`, `test:release`, `test:ga`,
`test:performance-tools`, `release:state`, `test:consumer:types`, the Server Component suites, `test:analog`,
`test:package-consumer`, the full-stack package and registry consumers, `test:full-stack-adversarial-security`,
`test:adoption-recipe` and `test:www:server-components` (Node and local workerd). `release:ga:check` prints NO-GO,
with `build-inputs` and `source-identity` first, as expected for changed sources.

Website, Chromium, Firefox, WebKit and two mobile viewports: one failure, `the navigation marks where the reader
is` on mobile WebKit. It is intermittent and **also fails on `e1505e7`** (2 of 6), so it predates this branch and
is unresolved. This is not a claim about Safari or devices.

`actionlint` reports one shellcheck style note (SC2129) in `server-component-registry.yml`, which this branch
does not change.

Not run: `test:full-stack-frozen-candidate`, `test:full-stack-registry-upgrade-rollback`, `test:persistent-node`,
`release:verify`, `release:rc:rehearse`, `release:rc:check`.

## Dependencies

`pnpm audit --prod`: no known vulnerabilities. The full tree has 25 findings (20 high, 4 moderate, 1 low), all
under development tooling: `tar` 7.5.23 (through nitropack → @vercel/nft; fixes need 8.x), `minimatch` and
`glob` (eslint, nft), `ws` 8.21.0 (Wrangler, part of the pinned tuple), `esbuild` 0.27.7. None was overridden:
each fix crosses a transitive major or moves the qualified tuple.

## API and migration

No public export was added or removed. Behavior corrections that can break a build or startup that used to pass:
refused registration configuration, refused decorator misuse, refused compositions, and an island whose first
change detection throws now failing its host. The changesets `.changeset/rc1-*.md` carry the steps.

Proposed classification for the maintainer, from `tools/package-consumer/public-api.json`: **stable candidates**
are the decorators and definitions of core, `registerControllers` with its options, request, guard, interceptor,
factory and error types, and `ServerComponent`, `StrataClientBoundary`, `provideClientReferences`, the `vite`
plugin, `./navigation` and `./ssr`. **Keep experimental**: `streamResponse` and its types, the request and
hydration observers, and skew recovery. This is a proposal, not an accepted decision.

## Findings without a code change

- Serialization protocol v1/v2: no defect found; no v3.
- Atomic registration is not possible: the H3 v1 router has no removal API.
- A missing `controllerFactory` cannot be detected reliably from constructor arity.
- Package-component slots are not inspected; a server wrapper's `<ng-content>` receiving an island from a parent
  is not detected.
- Cloudflare: the deployed directory has no `_routes.json`; `tools/server-components/lib/pages-routing.ts`
  already checks the routing semantics.

## Not done

- Cancellation and timeout feasibility experiments. No claim changes.
- A safer SSR integration (candidate: a build warning when the SSR graph never imports `./ssr`).
- Further server-only diagnostics, a wider `@defer` matrix, signals, outputs and repeated-island classification,
  and the remaining request-lifecycle scenarios.
- Angular 22.3.0 qualification: the evidence here is compatibility only.
- New website demonstrations, and the three-path adoption example.
- Hydration lanes A and C, and workerd hydration timing.
- GA decision write-ups beyond the classification above, release rehearsal, RC-gate runs, build-input manifest
  review, governance preflight, local Cloudflare routing verification, Entwine verification.

## Before RC1

Maintainer: review this branch, decide the classification, and decide how `release-pipeline-observed` is
requalified (SPEC-004). Engineering: the list above, then RC1 through the existing release process.
