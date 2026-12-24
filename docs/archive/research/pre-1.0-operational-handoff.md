# Operational handoff: what only the maintainer and real deployments can provide

Nothing below exists today. ForgeCMS #130 is **adoption** (the exact RC installs and its consumer CI passes);
it is not deployment or production use.

Order matters: each step's evidence depends on the previous ones.

1. **Repository protection** ([steps](../../REPOSITORY.md#release-governance)).
2. **Authorize the editorial deployment** in ForgeCMS, environment `production-editorial`, and approve its
   origin in `tools/ga/lib/ga-catalog.ts`.
3. **Service identity**: the deployed app answers `GET /__strata/identity`
   ([shape](../specs/005-general-availability-readiness.md#operational-evidence)). Deploys post success statuses
   with `auto_inactive: false`.
4. **Rehearse and perform A → B → A** with retained assets, writing the sequence record. Do it outside the
   observation window.
5. **Observe at least 14 days of real use**, including production tenant and cache isolation, and commit the
   observation record under `docs/evidence/`.
6. **Persistent Node**: name a target and its origin, create `persistent-node-production`, run
   `persistent-node-external.yml`, observe at least 7 days.
7. **External Node rollback**: the workflow `persistent-node-external-rollback.yml` does not exist. It has to be
   written against the real target; this change does not build a deployment platform.
8. **Maintainer decisions** as merged pull requests with `GA-Decision:` lines
   ([list](../ROADMAP.md)), including [SSR failure default](ssr-fail-closed-decision.md) and
   [Cloudflare resource guarantees](rc0-performance-reassessment.md#decision-the-maintainer-must-make).

Observation records and screenshots must not contain secrets or tenant data.
