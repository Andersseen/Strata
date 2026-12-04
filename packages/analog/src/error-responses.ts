// The safe JSON responses of a controller invocation. Internal.
import type { StrataAnalogHttpError } from "./http-error.js";
import type { StrataAnalogInputError } from "./input-error.js";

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

export function inputErrorResponse(error: StrataAnalogInputError): Response {
  const code =
    error.status === 413
      ? "payload_too_large"
      : error.status === 415
        ? "unsupported_media_type"
        : "invalid_request";
  return new Response(JSON.stringify({ error: code, source: error.source }), {
    status: error.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
