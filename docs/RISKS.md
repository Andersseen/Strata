# Open risks

Only what is still open. Closed risks and their evidence are in the [archived register](archive/RISKS.md), which keeps
the original numbers.

| ID  | Risk                                                                                                         | What limits it today                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| R05 | A server module that is **not** marked `server-only` can reach the browser without a warning                 | Marked modules fail the build. [Mark what is confidential](COMPATIBILITY.md); a warning is planned [after 1.0](ROADMAP.md)    |
| R08 | Router navigation into a Server Component page renders an empty host                                         | Only document navigation is supported; `StrataDocumentLink` and the guard force it                                            |
| R11 | Strata does not provide authorization, tenant isolation or cache rules                                       | The application owns them; the fixtures prove one narrow model, not production identity                                       |
| R12 | Cold start and memory on Cloudflare are not measured                                                         | Behaviour is tested on local workerd and was qualified on isolated Pages projects                                             |
| R14 | An Angular, Analog, Nitro or Vite release can break a supported combination                                  | CI builds the exact tuple and the application `create-analog@latest` generates, so a new Analog can turn CI red by itself     |
| R17 | Few real applications: ForgeCMS adopted `1.0.0-rc.0`, and no production use is recorded                      | It is a condition of [1.0.0](ROADMAP.md)                                                                                      |
| R21 | The build plugin reads template-AST exports of `@angular/compiler`, which Angular does not version as an API | Every Angular upgrade runs the graph, packed-consumer and installed-island suites; the peer range stays narrow                |
| R22 | A client that disconnects does not cancel its request                                                        | No signal reaches the pinned adapters; a stream ends at its next `yield`                                                      |
| R23 | Behind a real TLS proxy on Node, the request origin is only proven locally                                   | Set `publicOrigin`; forwarded headers are never trusted                                                                       |
| R24 | Development dependencies carry advisories fixed only in new majors                                           | They come through Nitro, Analog and Angular's build tools; production dependencies had none at the last audit (December 2026) |

`@strata-sc/h3` is private and stays out of 1.0: H3 2's published types do not compile in a strict application
([archived SPEC-002](archive/specs/002-h3-consumer-type-closure.md)).

A pull request that closes a risk removes its row and says how it was proven.
