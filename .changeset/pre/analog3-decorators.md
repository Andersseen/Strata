---
"@strata-sc/server-components": patch
---

The dev server says at startup when `tsconfig.json` lacks `"experimentalDecorators": true`, as in an app made with `create-analog` 3: which line to add and in which file. Until now every page with a Server Component answered 500 with a bare `SyntaxError`.
