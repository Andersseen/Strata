# Pending decision: should SSR render failure be fail-closed by default before 1.0?

Status: **open, for the maintainer.** Nothing changes in this milestone.

**Today.** Angular and Analog's buffered SSR can answer `200` with a partial document after a render error.
`@strata-sc/server-components/ssr` changes that to a generic `500` with `no-store`, but only when the
application adds **both** halves. The documented application includes them and `pnpm test:adoption-recipe`
verifies them on Node, local workerd and behind a caching proxy.

**Options.**

| Option                                                   | Effect                     | Cost                                                                                                                    |
| -------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A. Keep opt-in, recommend it (current)                   | No behaviour change        | An application that skips it can cache a failed page                                                                    |
| B. Build-time diagnostic when `/ssr` is not wired        | Visible, no runtime change | Detection of wiring is heuristic; new public behaviour                                                                  |
| C. Mandatory fail-closed in the Server Components plugin | Safe by default            | Takes ownership of the application's render and `ErrorHandler`; breaking; needs a host seam Analog does not offer today |

**Recommendation.** A for 1.0, recorded as a `GA-Decision:` for `failure-behavior`. C needs its own spec
(composition with an application `ErrorHandler`, migration, streaming exclusion) and a new RC with its own
qualification; it must not be added to a stabilization change.
