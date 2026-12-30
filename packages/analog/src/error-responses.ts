// The safe JSON responses of a controller invocation. Internal.
import type { StrataAnalogHttpError } from "./http-error.js";
import type { StrataAnalogInputError, StrataAnalogInputRejectionHandler } from "./input-error.js";
import type { StrataAnalogRequest } from "./types.js";

export function applicationErrorResponse(error: StrataAnalogHttpError): Response {
  return new Response(JSON.stringify({ error: error.code }), {
    status: error.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function guardDeniedResponse(status: 401 | 403): Response {
  return new Response(JSON.stringify({ error: status === 401 ? "unauthorized" : "forbidden" }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

/**
 * The answer to rejected input. `onRejected` may supply the body; anything it does wrong (throwing,
 * a value that is not a plain object or not JSON) leaves the generic one, never a 500.
 */
export async function inputErrorResponse(
  error: StrataAnalogInputError,
  request: StrataAnalogRequest,
  onRejected: StrataAnalogInputRejectionHandler | undefined,
): Promise<Response> {
  const code =
    error.status === 413
      ? "payload_too_large"
      : error.status === 415
        ? "unsupported_media_type"
        : "invalid_request";
  let body = JSON.stringify({ error: code, source: error.source });
  try {
    const custom: unknown = await onRejected?.(error.rejection(), request);
    if (isPlainObject(custom)) body = JSON.stringify(custom) ?? body;
  } catch (failure) {
    // The rejection is already decided: the generic answer stands. Only the error's class is
    // logged, because its message can quote what the client sent.
    const kind = failure instanceof Error ? failure.constructor.name : typeof failure;

    console.warn(
      `[strata] \`onInputRejected\` failed (${kind}). The generic ${error.status} response was sent.`,
    );
  }
  return new Response(body, {
    status: error.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function isPlainObject(value: unknown): value is object {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}
