# SPEC-006: Build-input and artifact equivalence for stable publication

- Status: **Implemented**, not yet exercised by a real publication. Publishes nothing and authorizes nothing.
- Baseline: `d498162`
- Milestone: M5 → 1.0.0
- Owner: the maintainer decides; release engineering keeps the checks
- Depends on: [SPEC-004](004-first-release-candidate.md), [SPEC-005](005-general-availability-readiness.md)

## Context and problem

SPEC-005 compared package sources with the qualified RC. The resolved build dependencies, compiler, build
configuration, Node and package manager could all move while sources stayed identical, so a stable `1.0.0`
could contain different code from the qualified candidate without any check noticing.

## Public API impact

None.

## Rules

A stable `1.x` needs both of the following against the qualified RC; either failing means a new RC.

1. **Build inputs are identical** (`tools/release/lib/build-inputs.ts`): package sources (tests and changelogs
   excluded), package manifests without versions and `@strata-sc/*` pins, root build configuration, the root
   build tools, the resolved dependency closure of the packages with its registry integrities, the package
   manager and the Node version `release.yml` requests. Computed with git only, so the credential-free GA job
   evaluates it (`build-inputs` blocker).
2. **Tarball contents are equivalent** (`tools/release/lib/artifact-equivalence.ts`): only the version,
   internal pins, `CHANGELOG.md` and the generated `STRATA_VERSION` string of `@strata-sc/core` may differ.
   An Angular partial-compilation version stamp that moved is a real difference.

The `artifacts` job of `release.yml` packs once, applies rule 2 for a stable version, records every tarball's
sha512 in `release-manifest.json` and uploads both. The publishing job verifies commit, run, attempt and
digests, then publishes those files (`changeset publish --from-pack-dir`).

## Commands

```bash
pnpm release:artifacts inputs [--ref=<sha>]   # digest and drift from the qualified candidate
pnpm release:artifacts reproduce              # rebuild the RC publish commit and compare with npm
```

## Evidence and current state (2026-12-04)

- `reproduce` on Node 22.23.5: the contents of all three published `1.0.0-rc.0` packages are reproduced from
  publish commit `3f6cd0b` (archive bytes differ; contents do not).
- The current tree: `core` and `analog` contents equal RC0; `server-components` differs by the Angular compiler
  version stamp (22.2.7 → 22.3.0, `devDependencies`), and the build inputs drift.
- **Consequence: a stable 1.0 cannot be promoted from current `main`. RC1 is required**, qualified through
  SPEC-004 from the inputs that will build 1.0.0.

## Limitations

Publishing from a pack directory with npm provenance has not run in a real publication. It is a pipeline change
that SPEC-004 must requalify, and the first RC published through it is its first observation. Equivalence is not
bit-for-bit reproducibility of the archives, and nothing here defends against a compromised build dependency
that is identical in both builds.

## Required tests

`tools/release/lib/artifact-equivalence.test.ts`, `tools/ci/lib/workflow-hardening.test.ts` and
`tools/ci/lib/release-ga-gate.test.ts`.

## Explicitly out of scope

Publishing RC1 or 1.0.0.
