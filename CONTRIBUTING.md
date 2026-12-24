# Contributing to Strata

Strata is in early development. Experimental controller/GET metadata and an
H3 adapter already exist. See [compatibility](./docs/COMPATIBILITY.md)
and the [SDD workflow](./docs/SDD.md) before starting framework work.

## Getting started

Development needs Node.js >= 22.22.3 (the Angular 22 / Analog toolchain floor, enforced by
`engine-strict`). The published packages keep their own, lower `engines`.

```bash
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm lint
pnpm test:consumer:types # SPEC-002 H3 declaration-closure experiment; no eligible candidate found
pnpm test:consumer # installed consumer qualification; currently blocked on strict H3 types
pnpm test:analog # Analog fixture: @strata-sc/analog in dev + production, client-bundle scan
pnpm test:server-components            # Server Component graph split, SSR, hydration (Node)
pnpm test:server-component-navigation  # document navigation GO, router navigation NO-GO (Node)
pnpm test:server-component-dev        # graph regeneration and reload semantics under `vite` dev (Chromium)
pnpm test:server-component-package-consumer  # packed tarball installed with npm into an Analog app outside the workspace
pnpm test:server-components:cloudflare # the same on local Cloudflare workerd (Wrangler)
```

The Server Component runners build the Analog fixture, which consumes the
`@strata-sc/server-components` package from `dist`: run `pnpm build` first. That package is
experimental and released through Changesets like the others; a user-facing
change needs a changeset.

Other useful scripts:

```bash
pnpm dev          # run packages in watch mode
pnpm test:watch   # run tests in watch mode
pnpm format       # format the repo with Prettier
pnpm format:check # check formatting without writing
pnpm changeset     # record a changeset for your change
```

## Workflow

1. Create a branch from `main`.
2. For framework work, use the single ready [implementation spec](./docs/specs/README.md).
   Keep the change within its scope; report architectural blockers before expanding it.
3. If it affects a published package, run `pnpm changeset` and describe the
   change.
4. Open a pull request with acceptance-criteria evidence and relevant compatibility
   results. The required `Verify` check covers build, lint, typecheck, unit
   tests, website e2e, and the consumer type-closure experiment. The installed
   consumer qualification remains a documented research command, not a CI
   check, while the strict H3 declaration blocker makes every candidate fail;
   see [its evidence](./docs/archive/specs/002-h3-consumer-type-closure.md). CI builds before type-aware lint on a
   fresh checkout.
   Astra reviews architectural coherence before the next spec is prepared.

## Pull requests and releases

Use the pull request template and keep one concern per PR. Package changes
need a changeset unless they are tests, documentation, or internal tooling.
Choose the bump by impact: `patch` for fixes, `minor` for features (and, while
a package is `0.x`, for breaking changes), `major` only after 1.0. Merging to
`main` makes the Release workflow open a Version Packages PR; merging that PR
publishes to npm on `latest` ([ADR-005](docs/adr/005-npm-dist-tag-channels.md)).

For a release candidate, run `pnpm changeset pre enter next` in a PR: the
following Version Packages PRs produce `-next.N` versions published on `next`,
and `latest` is untouched. `pnpm changeset pre exit` returns to stable releases.

## Code style

Formatting is enforced by Prettier and linting by ESLint — run `pnpm format`
and `pnpm lint` before opening a PR. Please keep changes focused and avoid
introducing packages or APIs outside the accepted spec. Architectural constraints
and open decisions are documented in [docs/](./docs/README.md). Astra maintains
architecture and specs; implementation agents own code and tests.

Authored executable source and tooling should use TypeScript. Generated JavaScript must not be
committed as maintained source.
