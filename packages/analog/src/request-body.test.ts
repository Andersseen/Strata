import { describe, expect, it } from "vitest";

import type { NitroEvent } from "./nitro-event.js";
import { createStrataAnalogRequest } from "./request-adapter.js";

const encoder = new TextEncoder();
const REPLACEMENT = "\uFFFD";

/** A Node request body that arrives in exactly these chunks. */
function requestOf(chunks: readonly (Uint8Array | string)[], contentType = "application/json") {
  const event: NitroEvent = {
    method: "POST",
    path: "/body",
    headers: new Headers({ "content-type": contentType }),
    node: {
      req: {
        async *[Symbol.asyncIterator]() {
          for (const chunk of chunks) {
            await Promise.resolve();
            yield chunk;
          }
        },
      },
    },
  };

  return createStrataAnalogRequest(event, undefined, undefined);
}

describe("unvalidated body readers: characters split between chunks", () => {
  const json = JSON.stringify({ price: "5 €", mood: "😀", name: "Añó" });
  const bytes = encoder.encode(json);

  it("decodes the same text whatever the split position", async () => {
    for (let at = 0; at <= bytes.length; at++) {
      const chunks = [bytes.subarray(0, at), bytes.subarray(at)];

      expect(await requestOf(chunks).readText(), `readText, split at ${at}`).toBe(json);
      expect(await requestOf(chunks).readJson(), `readJson, split at ${at}`).toEqual(
        JSON.parse(json),
      );
      expect(await requestOf(chunks).readBody(), `readBody, split at ${at}`).toEqual(
        JSON.parse(json),
      );
    }
  });

  it("decodes a body that arrives one byte at a time", async () => {
    const chunks = Array.from(bytes, (byte) => Uint8Array.of(byte));

    expect(await requestOf(chunks).readText()).toBe(json);
  });

  it("keeps string chunks, alone and between byte chunks", async () => {
    expect(await requestOf(["5 €", " 😀"]).readText()).toBe("5 € 😀");
    expect(await requestOf([encoder.encode("a€"), "😀", encoder.encode("ñ")]).readText()).toBe(
      "a€😀ñ",
    );
  });

  it("still marks a body that really ends inside a character", async () => {
    expect(await requestOf([encoder.encode("a€").subarray(0, 3)]).readText()).toBe(
      `a${REPLACEMENT}`,
    );
    // An incomplete character is flushed before a string chunk, never after it.
    expect(await requestOf([encoder.encode("€").subarray(0, 2), "b"]).readText()).toBe(
      `${REPLACEMENT}b`,
    );
  });
});

describe("readBody() media types", () => {
  const chunks = [encoder.encode('{"ok":true}')];

  it.each([
    "application/json",
    "application/json; charset=utf-8",
    "Application/JSON",
    "application/problem+json",
    "application/vnd.api+json; charset=utf-8",
  ])("parses %s as JSON", async (contentType) => {
    expect(await requestOf(chunks, contentType).readBody()).toEqual({ ok: true });
  });

  it.each(["text/plain", "application/jsonp", 'text/plain; note="application/json"'])(
    "keeps %s as text",
    async (contentType) => {
      expect(await requestOf(chunks, contentType).readBody()).toBe('{"ok":true}');
    },
  );
});
