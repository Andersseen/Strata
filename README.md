<p align="center">
  <img src="./apps/www/public/strata-mark.svg" width="96" height="96" alt="Strata logo" />
</p>

# Strata

[![CI](https://github.com/Andersseen/Strata/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Andersseen/Strata/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Andersseen/Strata?display_name=tag&sort=semver)](https://github.com/Andersseen/Strata/releases)
[![License](https://img.shields.io/github/license/Andersseen/Strata)](./LICENSE)

Server Components and structured server APIs for Angular and Analog.

**Release status.** There is no stable 1.0. `1.0.0-rc.4` is a release candidate for evaluation. Everything
published is experimental and pre-1.0.

| npm channel  | `@strata-sc/core` | `@strata-sc/analog` | `@strata-sc/server-components` |
| ------------ | ----------------- | ------------------- | ------------------------------ |
| `latest`     | `0.2.2`           | `0.13.0`            | `0.17.0`                       |
| `next`, `rc` | `1.0.0-rc.4`      | `1.0.0-rc.4`        | `1.0.0-rc.4`                   |

`next` and `rc` are moving tags. Install exact versions:

```bash
pnpm add -E @strata-sc/core@1.0.0-rc.4 @strata-sc/analog@1.0.0-rc.4 @strata-sc/server-components@1.0.0-rc.4
```

## Two parts, usable separately

- **Controllers** (`core` + `analog`): standard-decorator HTTP controllers with per-request instances,
  guards, interceptors and schema validation, registered on the Nitro router you already own, beside native
  routes. For teams that want structured endpoints inside an Analog application.
- **Server Components** (`server-components`): Angular components that render on the server and are left out
  of the browser bundle, with explicit `[strataClient]` islands. Modules you mark with
  `import "@strata-sc/server-components/server-only"` are refused by the browser build; **unmarked modules are
  not protected**, and anything you render, return or pass to an island is public. Server-owned routes are
  reached by document navigation, with buffered SSR only.

If a few endpoints or plain server-rendered Angular pages are all you need, native Nitro routes and Angular
SSR are enough. Strata does not replace Angular, Analog, Nitro or NestJS: routing, authorization and
operations stay yours.

**Start here:** [Getting started](./docs/GETTING-STARTED.md) walks through one complete application,
[`examples/full-stack-recipe`](./examples/full-stack-recipe), including the opt-in SSR failure contract
(without it a failed render can answer `200`). Exact supported versions and limits are in
[Compatibility](./docs/COMPATIBILITY.md); controller behaviour in
[Controller contracts](./docs/CONTROLLER-CONTRACTS.md).

## Documentation

Public documentation is on the website at <https://strata.andersseen.dev/docs>, generated from the Markdown in
[`docs/`](./docs/README.md) and the package READMEs (`pnpm www:docs:sync`). The repository also validates
`docs/` with [Entwine](https://github.com/Andersseen/Entwine) as an internal check
([documentation workflow](./docs/DOCUMENTATION.md)).

## Official website

The repository includes the official Strata landing page at
[`apps/www`](./apps/www). It is an SSR-enabled [AnalogJS](https://analogjs.org)
application built with Angular, Tailwind CSS 4,
[@voltui/components](https://volt-ui.andersseen.dev),
[Angular Movement](https://github.com/Andersseen/angular-movement), and
[Lumen Icons](https://github.com/Andersseen/lumen-icons). Its homepage
dogfoods Server Components: the "Server Components" section is a real
`@ServerComponent()` that injects a server-only repository (which imports a
further server-only module) and renders one interactive client island. It also
has a light/dark theme switcher, Server Component, controller and Analog
examples, and an explanation of Strata's runtime boundary.

`pnpm test:www:server-components` qualifies that dogfood on the site's
production builds: a plain-SSR control build, the browser/server graph split
(markers and per-chunk source modules), HTTP SSR, and the site's Playwright
suite (hydration, interaction, no Angular hydration errors) on Nitro
`node-server` and on the Cloudflare Pages build under local `wrangler pages dev`.

```bash
pnpm --filter @strata-sc/www dev
```

Create a production build with:

```bash
pnpm --filter @strata-sc/www build
```

## Dogfood demo

[`apps/relay`](./apps/relay) is a private, local-only operations console used to exercise Strata in
a realistic Analog application. It is deliberately separate from the official website and has no
deployment configuration.

Relay uses Strata controllers for an operations snapshot, service details, incident creation and
incident transitions. The flows cover route params, query strings, request bodies, headers, a
request-scoped controller factory and cleanup, while a native Analog health route remains alongside
them. Its Angular UI uses Volt UI for the dashboard, service inventory and incident workflow.

It also contains two practical Server Component examples:

- The main dashboard renders a server-only operations briefing with two independent interactive
  client boundaries and flat serialized props.
- `/release` renders a server-only release assessment plus an interactive rollout simulator. Links
  to and from this route deliberately use full document navigation, the only navigation mode the
  current experiment qualifies.

- `/incidents` renders a live incident digest from the same in-memory repository the Strata
  controllers write to, with one triage island per incident (inside `@for`) that mutates through
  `PATCH /api/ops/incidents/:id`; the next document request renders the new state. The repository
  is a process-wide singleton because Analog bundles the Angular SSR code separately from Nitro's
  server code, so a plain module-level instance would exist twice.

`pnpm relay:verify:server-components` (the same gate as `pnpm test:relay:server-components`)
checks a plain-SSR control build, the browser/server graph split (markers and per-chunk source
modules), each route's SSR, a controller write the next server render must reflect, and Relay's
Playwright suite (hydration of every island, interaction, no Angular errors).

```bash
pnpm relay:dev
```

Run its focused checks with:

```bash
pnpm relay:test
pnpm relay:build
pnpm relay:verify:server-components
pnpm relay:test:e2e
```

### Cloudflare Pages

The official site is configured for direct upload to the `strata-www`
Cloudflare Pages project. Create that project once (after authenticating
Wrangler), then use the root scripts to build, run the Pages runtime locally,
or make a production deployment:

```bash
pnpm www:pages:create
pnpm www:pages:dev
pnpm www:pages:deploy
```

`www:pages:dev` builds with the `cloudflare-pages` Nitro preset and runs the
result through `wrangler pages dev` at `http://localhost:8789`, so the local
runtime matches Pages rather than the default Node preview. GitHub Actions deploys the same artifact only
for pushes to `main` after CI passes. Add `CLOUDFLARE_API_TOKEN` (with Pages
write permission) and `CLOUDFLARE_ACCOUNT_ID` as repository secrets before
the first merged deployment.

## Working on Strata

Clone the repository and use the pnpm workspace (`pnpm install && pnpm build`). Workspace packages are linked
with `workspace:*`; external projects should install from npm, not link to a checkout.

## Releases

Releases use [Changesets](./.changeset) and the [Release](./.github/workflows/release.yml) workflow. The
repository is currently in Changesets prerelease mode (`rc`): candidates are published to `next` and `rc`
without moving `latest`, and publication needs green CI, the
maintainer's approval in GitHub and, for a stable version, the conditions of the
[roadmap](./docs/ROADMAP.md#3-100). Channel policy:
[ADR-005](./docs/adr/005-npm-dist-tag-channels.md). Required repository protection, and what is not yet
configured: [Repository](./docs/REPOSITORY.md#release-governance).

## Packages

| Package                                                        | Description                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`@strata-sc/core`](./packages/core)                           | `@Controller` and HTTP method decorators.                                                              |
| [`@strata-sc/analog`](./packages/analog)                       | Registers controllers on the Nitro router Analog runs on.                                              |
| [`@strata-sc/server-components`](./packages/server-components) | Server Component marker, client boundary, island runtime and Vite plugin.                              |
| [`@strata-sc/h3`](./packages/h3)                               | Private, unpublished H3 v2 adapter ([SPEC-002](./docs/archive/specs/002-h3-consumer-type-closure.md)). |

Design, decisions, risks and the [roadmap to 1.0](./docs/ROADMAP.md) are in [`docs/`](./docs/README.md).

## Stack

- [TypeScript](https://www.typescriptlang.org/) (strict, ESM)
- [pnpm workspaces](https://pnpm.io/workspaces)
- [Turborepo](https://turborepo.com/)
- [Vite](https://vite.dev/) (library mode)
- [Vitest](https://vitest.dev/)
- [ESLint](https://eslint.org/) (flat config)
- [Prettier](https://prettier.io/)
- [Changesets](https://github.com/changesets/changesets)

The packages declare Node.js >= 22; the qualified runtime is listed in Compatibility. Developing this repository requires Node.js >= 22.22.3,
the floor of the Angular 22 / Analog 2.7 toolchain used by the fixture (`apps/analog-fixture`);
that requirement is not imposed on the published packages.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Community expectations are in the
[Code of Conduct](./CODE_OF_CONDUCT.md), security reports follow
[SECURITY.md](./SECURITY.md), and support routes are collected in
[SUPPORT.md](./SUPPORT.md).

## License

[MIT](./LICENSE)
