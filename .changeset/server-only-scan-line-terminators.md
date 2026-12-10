---
"@strata-sc/server-components": patch
---

The server-only source scan no longer skips a module whose assertion or re-export has a `//` comment
ended by a carriage return, U+2028 or U+2029 between its tokens (for example
`import // note⏎"@strata-sc/server-components/server-only"` with a CR-only line end), or whose
`import`/`export` keyword is written with a Unicode escape. The fast path introduced by the previous
candidate treated only LF as the end of a line comment, so such a module was not parsed; a module that
was actually loaded was still refused when it resolved the assertion, but a `?raw` or `?url` import of
it, which relies on the scan alone, was not refused. Ordinary modules are still read without parsing,
and the set of server-only modules is otherwise unchanged.
