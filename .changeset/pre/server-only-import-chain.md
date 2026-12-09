---
"@strata-sc/server-components": patch
---

A browser build that reaches a server-only module or a Server Component now prints the whole import
chain as numbered steps: from an entry of the browser build, through each module, to the refused module
and on through each re-export to the module that declares server-only. Each step says how it was
reached (`import`, `dynamic import`, `re-export`) when the bundler reports it; the refused step carries
the specifier exactly as written and says when it went through a Vite alias or tsconfig `paths`. A
`Boundary to correct:` line names the import to change. The heading says whether the chain starts at
a build entry, at the outermost importer the bundler reported, or at the search limit, so a partial
chain is never presented as complete. The chain is the shortest one the bundler reported, with ties
broken by module id, so the same failing build prints the same diagnostic.

Nothing is refused that was not refused before, and the first four lines of the diagnostic are
unchanged. Tooling that matched the former one-line `Import chain (the bundler's first importer at each
step): …` must match the new lines.

The source scan behind the server-only check now parses only modules that contain a side-effect import
or an export list, which every assertion and every runtime re-export needs. The set of server-only
modules it finds is unchanged; on large applications each scan, and each development refresh, does
roughly half the work.
