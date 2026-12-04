# Performance reassessment of the published 1.0.0-rc.0 (2026-12-04)

Evidence from one developer machine: Apple M4 (10 cores), darwin 27.2.0 arm64, Node 22.23.1, Wrangler 4.161.0
(compatibility date 2026-09-21, no flags). Framework tuple: Angular 22.2.7, Analog 2.9.7 / router 2.8.1,
nitropack 2.13.6, h3 1.15.11, Vite 8.3.8, TypeScript 6.0.3. **No threshold is derived from it.**

**Lane.** The tarballs npm serves, not workspace packs:
`STRATA_PERF_PUBLISHED=1.0.0-rc.0 pnpm test:full-stack-performance` (tarball sha256: core `ef3a071c…`, analog
`0f6ab158…`, server-components `33342ea8…`). The second profile adds `STRATA_PERF_ISLANDS=3
STRATA_PERF_CONTROLLERS=8`. Both passed all correctness checks and the two browser-size budgets.

## Size (deterministic)

| 1 island, 1 controller | native | controllers | Server Components | both   |
| ---------------------- | ------ | ----------- | ----------------- | ------ |
| Browser JS raw, KiB    | 268.6  | 268.6       | 281.5             | 281.5  |
| Browser JS gzip, KiB   | 81.9   | 81.9        | 86.4              | 86.4   |
| Node server graph, KiB | 1211.5 | 1215.6      | 1224.0            | 1228.2 |
| Worker graph, KiB      | 1571.6 | 1599.6      | 1578.4            | 1606.4 |
| Worker gzip, KiB       | 441.0  | 450.3       | 443.3             | 452.6  |
| Node build median, s   | 3.99   | 3.99        | 4.21              | 4.26   |

Three islands and eight controllers: browser 271.3 / 271.3 / 283.6 / 283.6 KiB raw (gzip 82.3 / 82.3 / 86.7 /
86.7), Node server graph 1245.4 / 1270.3 / 1258.8 / 1283.8 KiB.

**History.** The Server Components browser overhead (+4.5 KiB gzip at one island) matches the +4.3–4.5 KiB
measured on 0.14 in [M5 qualification](m5-production-qualification.md), up from ~1.7 KiB on 2026-10-16. The
enforced budget is 5 KiB: **0.5 KiB of headroom**. Controllers add 0 browser bytes.

## Latency and load

Sequential p50 on Node: API 1.67–1.73 ms, SSR 7.04–7.30 ms across the four arms; the arm differences are inside
the spread between repetitions. On workerd: API p50 2.70–3.03 ms, SSR 12.7–13.1 ms. Concurrent p95 varies
more between repetitions than between arms. A burst of 240 mixed requests at concurrency 16 (eight
controllers) produced 0 wrong answers in every arm and runtime, released every request ledger and reused
connections after `413`. Node RSS after the burst: 152.5–157.8 MiB in all arms.

## Sustained Node and cleanup

`pnpm test:persistent-node` (frozen RC0, local rehearsal behind a local TLS terminator) passed: healthy in
114 ms, first SSR 68 ms, RSS 84.8 MiB at start and 149.6 → 150.5 MiB across identical late rounds (bounded),
SSR p95 7.7–12.1 ms, API p95 2.8–4.2 ms.

## Not measured

Cloudflare isolate cold start, isolate memory and edge latency; Linux peak RSS; long-running retained-heap
profiles; client-side hydration time; multi-tenant production load. Local workerd says nothing about the first
two.

## Decision the maintainer must make

Whether 1.0 makes **any** Cloudflare resource guarantee (criterion `resources-cold-start`). Recommendation:
none. State that size is budgeted in CI, and that cold start and memory are unmeasured and not promised,
through a `GA-Decision: cloudflare-cold-start-memory` pull request.
