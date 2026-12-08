---
"@strata-sc/server-components": patch
---

Two more compositions that used to build and then misbehave in the browser are refused at build
time.

- **A server-owned wrapper that forwards its content into a client boundary.** When a server-owned
  component renders `<x-island [strataClient]><ng-content /></x-island>` and its parent hands it
  another client boundary, that boundary ends up nested inside `<x-island>` and is never hydrated.
  The build now follows the forwarding, through any number of server-owned wrappers, and names the
  wrapper and the boundary. Static server content through such a wrapper is still allowed.
- **Content projected into a registered package island.** The package's template is now read from
  the Angular partial declaration it publishes, and the build fails when that template declares
  `<ng-content>` inside a control-flow block or an `<ng-template>`, as it already did for local
  components. When the template cannot be read (the package is not partially compiled, or the
  export cannot be found), projection into that island is refused instead of assumed safe.

If a build now fails: render the boundary beside the wrapper, pass data as `strataClient` props, or
render the content from the island's own template. A package island that receives no content is
not inspected and is unaffected.
