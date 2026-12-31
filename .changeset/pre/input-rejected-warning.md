---
"@strata-sc/analog": patch
---

A failing `onInputRejected` now leaves a warning on the console with the class of the error. The response is still the
generic one, and nothing of the request is logged.
