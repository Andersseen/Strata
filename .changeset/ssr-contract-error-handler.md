---
"@strata-sc/server-components": patch
---

The SSR failure contract now refuses a server application config in which another `ErrorHandler`
replaced `provideStrataSsrFailureHandler()`. Before, an application handler registered after the
provider won, the contract never saw a failed render, and the page answered HTTP 200 with an
incomplete document. Now the request answers a generic HTTP 500 (`no-store`) and is reported as a
`StrataSsrIntegrationError` that names the cause. Keep application error handling in the browser
config, and receive server failures through `withStrataSsrFailureContract(render, { report })`.

The build now also warns when an SSR build imports only one half of the contract (the wrapper
without the provider, or the reverse), which is refused on every request at runtime. The check
reads named imports and re-exports of `@strata-sc/server-components/ssr`; a namespace or dynamic
import is not claimed either way.

Both SSR contract warnings are now written through Vite's logger. Analog 2.9.8 installs a
`build.rollupOptions.onwarn` that drops every plugin warning, so under Analog the existing
"no module imports the entry" warning never reached the terminal before.
