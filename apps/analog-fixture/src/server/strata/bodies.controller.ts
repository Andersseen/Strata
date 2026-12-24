import { Controller, Post } from "@strata-sc/core";
import type { StrataAnalogRequest } from "@strata-sc/analog";

/** What the handler received, small enough to answer whatever the size of the body. */
function summarize(text: string) {
  return {
    length: text.length,
    euros: text.split("€").length - 1,
    replaced: text.split("\uFFFD").length - 1,
  };
}

/** The readers that validate nothing, over a real request stream. */
@Controller("/api/strata/bodies")
export class BodiesController {
  @Post("/text")
  async text(request: StrataAnalogRequest) {
    return summarize(await request.readText());
  }

  @Post("/json")
  async json(request: StrataAnalogRequest) {
    return summarize((await request.readJson<{ value: string }>()).value);
  }

  @Post("/body")
  async body(request: StrataAnalogRequest) {
    return summarize(((await request.readBody()) as { value: string }).value);
  }
}
