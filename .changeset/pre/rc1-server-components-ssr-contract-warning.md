---
"@strata-sc/server-components": patch
---

A production build now warns when its SSR graph contains Server Components and no module in it
imports `@strata-sc/server-components/ssr`.

That entry is the opt-in SSR failure contract. Without it an unexpected render error is answered
by the host framework alone: under Analog, HTTP 200 with an incomplete page. Nothing about the
contract or the default behavior changes, and the warning never fails a build.

The warning reports what a build can see, which is imports. It does not know whether the
application handles render failures another way, and an import does not prove the two halves are
wired: an incomplete wiring is still refused at runtime, on the request.

**What to do.** Either opt in, as the package README shows (`withStrataSsrFailureContract()` around
the server render, `provideStrataSsrFailureHandler()` in the server application config), or keep
the host behavior on purpose and say so:

```ts
strataServerComponents({
  root: import.meta.dirname,
  sourceDir: "src/app",
  generatedDir: "src/generated/server-components",
  ssrFailureContract: "ignore",
});
```

`ssrFailureContract` is a new optional plugin option, `"warn"` (the default) or `"ignore"`. Any
other value is refused when the plugin is created.
