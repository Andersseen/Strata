---
"@strata-sc/server-components": patch
---

Production builds work with Analog 3. The AOT integrity check read each module before Analog 3's
Angular linker had run, so every build failed with "still contains … Angular partial declaration(s)".
The check now reads a module once every transform has finished, whichever plugin runs last. It still
fails a build with an unlinked package or a component Angular did not compile, on Analog 2 and 3.

The README describes what an Analog 3 application needs: the `angular()` and `nitro()` plugins, and
`"experimentalDecorators": true`, which its template no longer sets. Its examples now type route metadata
with `RouteMeta`, because `defineRouteMeta` no longer exists in `@analogjs/router` 3.
