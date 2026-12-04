// Builds the public, request-local `StrataAnalogRequest` from one Nitro event. Internal.
import type { StandardSchemaV1 } from "@standard-schema/spec";

import { StrataAnalogConfigurationError } from "./errors.js";
import { StrataAnalogInputError } from "./input-error.js";
import { getEventHeaders, getEventParams } from "./nitro-event.js";
import type { NitroEvent } from "./nitro-event.js";
import { parseQuery, setOwn } from "./records.js";
import {
  hasUnsupportedCharset,
  hasUnsupportedFormCharset,
  isFormMediaType,
  isJsonMediaType,
  MAX_VALIDATED_JSON_BYTES,
  parseValidatedForm,
  readEventText,
  readEventTextBounded,
} from "./request-body.js";
import { resolveRequestUrl } from "./request-url.js";
import { validateSchema } from "./schema-validation.js";
import type { StrataAnalogHeaders, StrataAnalogRequest } from "./types.js";

export function createStrataAnalogRequest(
  event: NitroEvent,
  correlationId: string | undefined,
  publicOrigin: string | undefined,
): StrataAnalogRequest {
  const url = resolveRequestUrl(event, publicOrigin);
  const headers = getEventHeaders(event);
  let textBody: Promise<string> | undefined;
  let bodyReader: "raw" | "validated-json" | "validated-form" | undefined;
  let validatedText: Promise<string> | undefined;

  const readText = async (): Promise<string> => {
    bodyReader ??= "raw";
    if (bodyReader === "raw") {
      textBody ??= readEventText(event);
    } else {
      validatedText ??= readEventTextBounded(event, MAX_VALIDATED_JSON_BYTES);
      textBody ??= validatedText;
    }

    return textBody;
  };

  const readJson = async <T = unknown>(): Promise<T> => {
    const text = await readText();

    return (text.length === 0 ? undefined : JSON.parse(text)) as T;
  };

  const readBody = async (): Promise<unknown> => {
    const contentType = headers.get("content-type") ?? "";
    const text = await readText();

    if (text.length === 0) {
      return undefined;
    }

    if (contentType.includes("application/json")) {
      return JSON.parse(text) as unknown;
    }

    if (contentType.includes("application/x-www-form-urlencoded")) {
      return parseQuery(new URLSearchParams(text));
    }

    return text;
  };

  const validateParams = <Schema extends StandardSchemaV1>(schema: Schema) =>
    validateSchema(schema, Object.freeze({ ...getEventParams(event) }), "params");
  const validateQuery = <Schema extends StandardSchemaV1>(schema: Schema) =>
    validateSchema(schema, Object.freeze(parseQuery(url.searchParams)), "query");
  const validateHeaders = <Schema extends StandardSchemaV1>(schema: Schema) =>
    validateSchema(schema, snapshotHeaders(headers), "headers");
  const readValidatedJson = async <Schema extends StandardSchemaV1>(schema: Schema) => {
    if (bodyReader === "raw") {
      throw new StrataAnalogConfigurationError(
        "readValidatedJson() must be the first body reader on a request so its byte limit can be enforced.",
      );
    }
    if (bodyReader === "validated-form") {
      throw new StrataAnalogConfigurationError(
        "readValidatedJson() cannot follow readValidatedForm() on the same request.",
      );
    }
    bodyReader = "validated-json";

    const contentType = headers.get("content-type") ?? "";
    if (!isJsonMediaType(contentType)) throw new StrataAnalogInputError("body", 415);
    if (hasUnsupportedCharset(contentType)) throw new StrataAnalogInputError("body", 415);
    validatedText ??= readEventTextBounded(event, MAX_VALIDATED_JSON_BYTES);
    textBody ??= validatedText;
    const text = await validatedText;
    let value: unknown;
    try {
      value = text.length === 0 ? undefined : JSON.parse(text);
    } catch {
      throw new StrataAnalogInputError("body", 400);
    }
    return validateSchema(schema, value, "body");
  };
  const readValidatedForm = async <Schema extends StandardSchemaV1>(schema: Schema) => {
    if (bodyReader === "raw") {
      throw new StrataAnalogConfigurationError(
        "readValidatedForm() must be the first body reader on a request so its byte limit can be enforced.",
      );
    }
    if (bodyReader === "validated-json") {
      throw new StrataAnalogConfigurationError(
        "readValidatedForm() cannot follow readValidatedJson() on the same request.",
      );
    }
    bodyReader = "validated-form";

    const contentType = headers.get("content-type") ?? "";
    if (!isFormMediaType(contentType) || hasUnsupportedFormCharset(contentType)) {
      throw new StrataAnalogInputError("body", 415);
    }
    validatedText ??= readEventTextBounded(event, MAX_VALIDATED_JSON_BYTES);
    textBody ??= validatedText;
    const text = await validatedText;
    const value = parseValidatedForm(text);
    return validateSchema(schema, value, "body");
  };

  return Object.freeze({
    method: event.method ?? event.node?.req?.method ?? "GET",
    path: url.pathname,
    url,
    headers,
    params: Object.freeze(getEventParams(event)),
    query: Object.freeze(parseQuery(url.searchParams)),
    context: Object.freeze({ ...(event.context ?? {}) }),
    ...(correlationId === undefined ? {} : { correlationId }),
    readBody,
    readText,
    readJson,
    validateParams,
    validateQuery,
    validateHeaders,
    readValidatedJson,
    readValidatedForm,
  });
}

function snapshotHeaders(headers: Headers): StrataAnalogHeaders {
  const snapshot: Record<string, string> = {};

  for (const [key, value] of headers) {
    const previous = Object.hasOwn(snapshot, key) ? snapshot[key] : undefined;
    setOwn(snapshot, key, previous === undefined ? value : `${previous}, ${value}`);
  }

  return Object.freeze(snapshot);
}
