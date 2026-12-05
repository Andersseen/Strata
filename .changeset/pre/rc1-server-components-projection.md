---
"@strata-sc/server-components": patch
---

The build now refuses two compositions that previously compiled and failed silently in the browser:

- a `[strataClient]` boundary inside the content of another `[strataClient]` boundary (it was never hydrated);
- server content projected into a client component whose `<ng-content>` is inside a control-flow block or `<ng-template>` (removed content never came back).

Static content projected into an unconditional `<ng-content>` builds as before. The conditional-slot check covers app components; a registered package component's template is not inspected.
