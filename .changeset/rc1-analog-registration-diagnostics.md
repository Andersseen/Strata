---
"@strata-sc/analog": patch
---

Registration now rejects configuration it previously accepted and silently ignored, before the router is touched:

- an unknown `registerControllers()` option (a misspelled `guards` registered the routes with no authorization);
- a final route path containing `?`, `#`, whitespace, an unnamed `:` parameter or the same parameter twice;
- a first argument that is not a router, or controllers not passed as an array (previously a raw `TypeError`).

An error thrown by `router.add()` is now wrapped in a `StrataAnalogConfigurationError` that names the route and says how many routes stayed registered; the original error is its `cause`. Guard and interceptor contract errors name the route.

Internally, the runtime was split into focused modules. The public exports are unchanged.
