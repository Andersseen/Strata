---
"@strata-sc/server-components": patch
---

An island whose first change detection throws (`ngOnInit`, a template binding) now fails its host's hydration transaction: every island of that host is destroyed and its server-rendered DOM stays, and the observer reports `commit-failed`. Previously the host was marked hydrated and the half-initialized island stayed interactive.

Each island's first change detection now runs synchronously during commit.
