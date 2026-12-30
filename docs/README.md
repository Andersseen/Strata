# Strata architecture and SDD

Strata is a structured server application layer for Angular and Analog, powered by H3.
This directory separates implemented facts, architectural decisions, and unproven hypotheses.
Documentation is in English to follow the existing OSS repository conventions.

## Start here

| I want to...                                                      | Read                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------ |
| Install Strata and run the examples                               | [Getting started](GETTING-STARTED.md)                  |
| Know what Strata adds to Angular SSR and `@defer`                 | [Comparison](COMPARISON.md)                            |
| Use controllers with Analog/Nitro or H3, or use Server Components | [Controllers and server integrations](INTEGRATIONS.md) |
| Know what works and with which versions                           | [Compatibility](COMPATIBILITY.md)                      |
| Maintain, validate or preview these docs                          | [Documentation workflow](DOCUMENTATION.md)             |

## Sources of truth

| Question                                     | Authoritative document                                |
| -------------------------------------------- | ----------------------------------------------------- |
| What is Strata for?                          | [Vision](VISION.md)                                   |
| What owns each responsibility and boundary?  | [Architecture](ARCHITECTURE.md)                       |
| What happens next and what gates progress?   | [Roadmap](ROADMAP.md)                                 |
| Which combinations may we claim to support?  | [Compatibility](COMPATIBILITY.md)                     |
| What remains uncertain?                      | [Open risks](RISKS.md)                                |
| What evidence must tests produce?            | [Testing strategy](TESTING.md)                        |
| How do Astra and implementation agents work? | [SDD workflow](SDD.md)                                |
| When may we release 1.0?                     | [Roadmap](ROADMAP.md#2-100)                           |
| How is the public repository configured?     | [Repository operations](REPOSITORY.md)                |
| Why was a consequential decision made?       | Accepted records in [adr/](adr/)                      |
| Is there an active spec?                     | [specs/](specs/README.md)                             |
| Why was something built this way?            | The dated reports in the [archive](archive/README.md) |

Code is authoritative for existing behavior. An accepted ADR is authoritative for a design
decision, not proof of implementation. The roadmap describes intent.

## Accepted decisions

- [ADR-001: standard decorators and explicit metadata](adr/001-standard-decorators.md).
- [ADR-002: independent core and an initially H3 v2 adapter](adr/002-core-and-h3-target.md).
- [ADR-003: Server Components are a production release gate](adr/003-server-components-release-gate.md).
- [ADR-004: experimental npm distribution of core and analog under `next`](adr/004-experimental-npm-distribution.md)
  (dist-tag rule superseded by ADR-005).
- [ADR-005: stable releases on `latest`, prereleases on `next`](adr/005-npm-dist-tag-channels.md).

DI, consumer compiler strategy, component protocol and navigation protocol have **no accepted ADR**
yet. Their experiments are planned in the roadmap; their APIs are not frozen.
