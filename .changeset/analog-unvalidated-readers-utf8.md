---
"@strata-sc/analog": patch
---

`readText()`, `readJson()` and `readBody()` no longer corrupt characters. Each chunk of a Node request
was decoded on its own, so a multi-byte character split between two chunks (accents, `€`, emoji)
arrived as U+FFFD. The whole body now goes through one decoder. The validated readers were not
affected.

**Behavior change:** `readBody()` now decides whether a body is JSON with the same rule as
`readValidatedJson()`. It parses `application/json` in any letter case and every `application/*+json`
type, which it used to return as text. A type that only contains the characters `application/json`,
such as `application/jsonp`, is now returned as text instead of being parsed.
