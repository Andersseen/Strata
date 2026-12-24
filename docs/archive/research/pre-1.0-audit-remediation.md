# Pre-1.0 independent audit remediation (2026-12-04)

Branch `stabilize/pre-1.0-independent-audit-remediation`, base `d4981623367aaedd2567a1c3fa7bb6a621579007`.
Audit score at the time: 7.3/10. No new score is claimed here. Nothing was published, deployed or dispatched,
and no repository setting was changed.

## Findings

| #   | Sev. | Verified status                                                                                  | Implementation and files                                                                                                         | Tests and evidence                                           | Remaining limitation                                               | Disposition                                                           |
| --- | ---- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| F1  | P1   | Confirmed: `main` unprotected, ruleset disabled, `NPM_TOKEN` a repository secret, no environment | Privilege split in `release.yml`, `CODEOWNERS`, `tools/governance/`, [required settings](../../REPOSITORY.md#release-governance) | `workflow-hardening.test.ts`, `governance-preflight.test.ts` | Settings are unchanged; one maintainer, so no independent approval | OPERATIONAL ACTION REQUIRED                                           |
| F2  | P1   | Confirmed: inputs could drift unnoticed; current `server-components` output differs from RC0     | [SPEC-006](../specs/006-stable-artifact-equivalence.md), `tools/release/`                                                        | `artifact-equivalence.test.ts`; RC0 contents reproduced      | Publish-from-pack unexercised in a real publish                    | RESOLVED (check); RC1 required                                        |
| F3  | P1   | Confirmed: records did not bind to a running service                                             | GA ledger schema 2, `tools/ga/`                                                                                                  | `ga-readiness.test.ts`, `external-target.test.ts`            | Persistent Node activation rests on records; no origin approved    | RESOLVED                                                              |
| F4  | P1   | Confirmed: no production operation or rollback exists                                            | [Handoff](pre-1.0-operational-handoff.md)                                                                                        | none possible                                                | Needs real deployments and time                                    | OPERATIONAL ACTION REQUIRED                                           |
| F5  | P1   | Confirmed as the default without `/ssr`                                                          | Recipe wires both halves; [Getting started](../../GETTING-STARTED.md)                                                            | `pnpm test:adoption-recipe` (Node, workerd, caching proxy)   | Still opt-in                                                       | MAINTAINER DECISION REQUIRED ([options](ssr-fail-closed-decision.md)) |
| F6  | P2   | Confirmed as a documentation gap; no runtime defect found                                        | [Controller contracts](../../CONTROLLER-CONTRACTS.md), recipe                                                                    | Existing adapter tests; recipe input success and rejection   | No `AbortSignal`; partial router failure is not rolled back        | RESOLVED (documentation)                                              |
| F7  | P2   | Confirmed: some site and README wording was absolute                                             | README, website, Getting started                                                                                                 | Recipe confidentiality scan with deliberate-leak controls    | Unmarked modules stay unprotected by design                        | RESOLVED                                                              |
| F8  | P2   | Confirmed                                                                                        | Actions pinned to SHAs                                                                                                           | `workflow-hardening.test.ts`                                 | Pins need maintenance                                              | RESOLVED                                                              |
| F9  | P2   | Confirmed with Nitro 2.14.0 (#216)                                                               | Semantic artifact checks in `tools/analog/lib/`, `tools/server-components/lib/pages-routing.ts`                                  | `semantic-artifacts.test.ts`                                 | The 16 upgrades themselves are not taken                           | RESOLVED (assertions); upgrades DEFERRED                              |
| F10 | P2   | Confirmed gaps                                                                                   | `STRATA_PERF_PUBLISHED` lane                                                                                                     | [Reassessment](rc0-performance-reassessment.md)              | Cloudflare cold start and memory unmeasured                        | PARTIALLY RESOLVED                                                    |
| F11 | P2   | Confirmed: README said `0.x`; Entwine described as the public docs                               | README, website, Getting started, `examples/full-stack-recipe`                                                                   | `adoption-recipe-docs.test.ts`, browser suite                | Package READMEs still say what RC0 shipped                         | RESOLVED outside published artifacts                                  |
| F12 | P2   | Confirmed: Terser 5.51.2, GHSA-6jpm-p5cq-9q44                                                    | Scoped floors in `pnpm-workspace.yaml`                                                                                           | `pnpm audit --prod`: none                                    | Dev-only advisories below                                          | RESOLVED                                                              |
| F13 | P3   | Confirmed                                                                                        | Specs, repository, state, roadmap and release docs                                                                               | documentation checks                                         | Historical reports are left as written                             | RESOLVED                                                              |

## Dependencies

`pnpm audit --prod`: no known vulnerabilities. Full audit 33 → 25 (1 low, 4 moderate, 20 high), all in
development tooling: `tar` through `@vercel/nft` (needs a major), `ws` through Wrangler's miniflare pin,
`minimatch`, `glob`, `esbuild`. None is installed by a consumer of the Strata packages. The frozen RC lockfile
already resolves Terser 5.51.4 and was not touched.

**PR #216 (16 development upgrades): deferred, left open.** Its failures were brittle assertions (F9). Taking
Nitro 2.14.0, Vitest 5.1.2, jsdom 31, jest-dom 8 and the rest changes build inputs; do it as its own change
before RC1 so that RC1 qualifies the inputs that will build 1.0.0. Analog 3, Node 26 types and H3 v2 stay out.

## Public API, runtime and RC impact

No published package source, export, declaration or README changed. RC0 and its evidence are unchanged.
**RC1 is required before a stable 1.0** (SPEC-006: compiler and build inputs have drifted since RC0). RC1 scope:
the then-current build inputs, publication through the split pipeline (its first real observation, requalified
under SPEC-004's ordered sequence), and any package README correction.

## Internal follow-up

`packages/analog/src/register-controllers.ts` (1752 lines) mixes registration planning, the API boundary,
request adaptation, body reading and the invocation pipeline. A later, behaviour-preserving split into those
five modules, with the existing tests unchanged, should land before RC1 qualification or wait until after 1.0.
It is not done here.

## Observed and not fixed

- Playwright **Firefox**, mobile-menu test: `Animation.commitStyles: Target is not rendered` page error from
  Angular Movement. 72 of 73 browser checks pass across Chromium, Firefox, WebKit and two mobile viewports
  (2 skipped). The fix belongs in Angular Movement; this repository does not patch it. The extra browsers are
  opt-in (`STRATA_ALL_BROWSERS=1`); CI runs Chromium.
- The browser checks are focused (names, headings, overflow, keyboard focus, history). They are not a WCAG,
  Safari or screen-reader claim, and no manual screen-reader pass was made.
- `_routes.json` is emitted to `dist/analog/`, outside the deployed `dist/analog/public`.
- `nitropack/runtime` declarations need `skipLibCheck: true`; controllers type-check with `false`.
- On the audit's machine port 3000 was in use; the website's Playwright config reuses whatever answers there
  outside CI. Set `STRATA_WWW_BASE_URL` to test a specific server.

## Next production milestone

Protect the repository, then one real ForgeCMS editorial deployment with service identity, an A → B → A
rollback and a 14-day observation ([handoff](pre-1.0-operational-handoff.md)).
