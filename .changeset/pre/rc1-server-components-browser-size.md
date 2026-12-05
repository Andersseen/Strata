---
"@strata-sc/server-components": patch
---

Smaller browser runtime. Boundary payloads that come out of `JSON.parse` are now checked by a
smaller validator with the same limits, messages and prototype safety, and the deployment-skew
recovery code is only bundled when the application calls `provideSkewRecovery`. No behavior, wire
format or public API change.
