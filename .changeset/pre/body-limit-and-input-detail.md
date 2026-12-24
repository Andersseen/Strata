---
"@strata-sc/analog": minor
---

**Behavior change:** `readText()`, `readJson()` and `readBody()` now stop at 1 MiB and answer 413, as the validated
readers already did. Raise or lower the limit with the new `registerControllers()` option `maxBodyBytes`, or for one
call with `{ maxBytes }`.

New option `onInputRejected`: receives the path and message of each validation issue, to log them or to return the JSON
body of the 400. Without it, the detail is still discarded and the response is unchanged.
