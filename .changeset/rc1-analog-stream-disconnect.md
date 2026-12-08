---
"@strata-sc/analog": patch
---

`streamResponse()` on a Node server now ends its body when the client disconnects.

Before, a body whose client went away kept being produced, and everything registered with
`onCleanup` stayed open until the producer finished by itself. On Node the adapter now sees the
response close unfinished on a destroyed socket, stops the producer at its next `yield`, and runs
the cleanups once, exactly as a consumer cancellation does. `onRequestSettled` reports such a
stream as `cancelled`.

Nothing else changes. No `AbortSignal` is exposed, and a disconnect still does not cancel a guard,
a factory, an interceptor or a handler. A producer blocked in an `await` is not interrupted. On
Cloudflare Workers the transport reports no disconnect, so a body must still be finite there.
`streamResponse()` stays experimental.
