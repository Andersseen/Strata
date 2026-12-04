# Repository operations

This document records the public repository configuration that complements the
versioned source files. Keep it in sync when the project name or hosting
changes.

## GitHub About

Configure the repository's **About** panel with:

| Field       | Value                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------ |
| Description | Structured server applications for Angular and Analog, powered by H3.                      |
| Website     | `https://strata-www.pages.dev`                                                             |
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

On 2026-12-04 `main` was unprotected, the ruleset "Protect Main" was disabled, there was no `npm-publish`
environment, `NPM_TOKEN` was a repository secret and private vulnerability reporting was off. All ten preflight
items were `NOT_CONFIGURED`. No change in this repository fixes that; the maintainer does, in this order:

1. **Environment `npm-publish`, before merging the workflow that names it** (GitHub creates a missing
   environment with no protection on first use): required reviewer, deployment branches `main` only, no
   administrator bypass.
2. Move `NPM_TOKEN` from repository secrets into that environment (add it there, then delete the repository
   secret; keep the value out of logs).
3. Ruleset on `main`, **enabled**: require a pull request, require the status check `Verify`, block force
   pushes and deletion, empty bypass list.
4. Enable private vulnerability reporting.
5. Before recording any operational GA evidence, approve each production origin in code
   (`tools/ga/lib/ga-catalog.ts`) through a reviewed pull request.
6. Run the preflight again and keep its output with the release decision.

**Independent approval.** There is one maintainer, who cannot approve their own pull request, so requiring a
code-owner approval would block every change. [CODEOWNERS](../.github/CODEOWNERS) routes review only. Until a
second maintainer exists, the separation is: CI, the gates, and the environment's manual approval of the
publishing job, all by the same person. State that when claiming governance.

**Workflow trust boundary.** Only the `release` job holds `NPM_TOKEN` and `id-token: write`; assessment and
packing jobs hold neither. Actions are pinned to commit SHAs. A pipeline change is requalified through
[SPEC-004](specs/004-first-release-candidate.md#more-than-one-change-an-ordered-rehearsed-sequence).

## Releases

The `Release` workflow publishes npm packages from `main` through Changesets and creates their tags and GitHub
Releases ([ADR-005](adr/005-npm-dist-tag-channels.md)). Do not hand-create release tags. The repository is in
prerelease mode (`rc`); a stable version also needs
[General Availability](specs/005-general-availability-readiness.md).
