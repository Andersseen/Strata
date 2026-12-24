---
"@strata-sc/server-components": minor
---

The SSR failure contract answers 404 instead of 500 when no route matches the URL and nothing else failed. It uses a
static document (`STRATA_SSR_NOT_FOUND_DOCUMENT`, or your `notFoundDocument`) and reports the new phase `not-found`,
which the default report does not log. A not-found page of your own still answers first.
An exhaustive `switch` or `Record` over `StrataSsrFailurePhase` must handle the new phase.
