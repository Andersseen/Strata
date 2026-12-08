---
"@strata-sc/core": patch
---

Misconfigured decorators now fail with an actionable `TypeError` when the class is defined:

- compiled as legacy (`experimentalDecorators`) decorators: previously an unrelated "string name" message or `Cannot read properties of undefined`;
- written without parentheses (`@Get`, `@Controller`): previously silent, replacing the method or class;
- applied to the wrong kind of target, such as `@Get()` on a field: previously recorded and only reported at registration;
- compiled by a transform without decorator metadata.

Correctly written standard decorators behave as before. Legacy decorators remain unsupported.
