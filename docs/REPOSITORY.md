# Repository operations

This document records the public repository configuration that complements the
versioned source files. Keep it in sync when the project name or hosting
changes.

## GitHub About

Configure the repository's **About** panel with:

| Field       | Value                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------ |
| Description | Structured server applications for Angular and Analog, powered by H3.                      |
| Website     | `https://strata.andersseen.dev` (canonical; `strata-www.pages.dev` serves the same site)   |
| Topics      | `angular`, `analogjs`, `h3`, `nitro`, `typescript`, `server-framework`, `cloudflare-pages` |

Enable Issues and Discussions when the maintainers are ready to support them.
The README, licence, contribution guide, Code of Conduct, and security policy
should be displayed in the About panel.

## Branch and CI policy

This is the required policy. **It is not what is configured**; see
[Release governance](#release-governance). Do not add the installed consumer
qualification command as a required check until its documented strict H3 type
blocker is resolved.

The `CI` workflow runs on every pull request and push to `main`. It deploys the
official website only after a successful push to `main`; never expose the
Cloudflare token to a pull-request workflow.

Configure these repository secrets before enabling production deployment:

- `CLOUDFLARE_API_TOKEN`: least-privilege token with Cloudflare Pages edit
  access for `strata-www`.
- `CLOUDFLARE_ACCOUNT_ID`: account that owns the Pages project.

The `website-production` GitHub Environment creates an auditable deployment
record. Add environment protection rules there if production deploys need an
approval.

## Release governance

Settings are verified from GitHub, never assumed from this file:

```bash
GH_TOKEN=$(gh auth token) pnpm governance:preflight
```

The `npm-publish` environment requires the maintainer's review since 2026-12-24, so a publication waits for that
approval. The full list:

1. **Environment `npm-publish`**: required reviewer (set), deployment branches `main` only, no administrator
   bypass.
2. Delete the old `NPM_TOKEN` secret from the repository and from that environment, and revoke it on npm. Nothing
   uses it.
3. Ruleset on `main`, **enabled**: require a pull request, require the status check `Verify`, block force
   pushes and deletion, empty bypass list.
4. Enable private vulnerability reporting.
5. Run the preflight again and keep its output with the release decision.

**Independent approval.** There is one maintainer, who cannot approve their own pull request, so requiring a
code-owner approval would block every change. [CODEOWNERS](../.github/CODEOWNERS) routes review only. Until a
second maintainer exists, the separation is: CI and the environment's manual approval of the
publishing job, all by the same person. State that when claiming governance.

**Workflow trust boundary.** Only the `release` job holds `id-token: write`; assessment and
packing jobs hold neither. Actions are pinned to commit SHAs.

## Releases

The `Release` workflow publishes npm packages from `main` through Changesets and creates their tags and GitHub
Releases ([ADR-005](adr/005-npm-dist-tag-channels.md)). Do not hand-create release tags. The repository is in
prerelease mode (`rc`); a stable version also needs the conditions of the [roadmap](ROADMAP.md#2-100).

npm accepts the publication through [Trusted Publishing](https://docs.npmjs.com/trusted-publishers), so there is no
npm token to store or renew. In the settings of each public package on npmjs.com, the trusted publisher is GitHub
Actions with owner `Andersseen`, repository `Strata`, workflow `release.yml`, environment `npm-publish`, and both
`npm publish` and `npm dist-tag` allowed. A new connection expires if nothing is published within two days, and a new
package needs its first version published by hand before it can have one.
