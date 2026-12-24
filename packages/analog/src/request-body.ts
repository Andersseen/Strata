// Bounded request body readers, and the media type and form rules of the validated APIs. Internal.
import { StrataAnalogConfigurationError } from "./errors.js";
import { StrataAnalogInputError } from "./input-error.js";
import type { NitroEvent } from "./nitro-event.js";
import { describeValue, parseQuery } from "./records.js";
import type { StrataAnalogQueryValue } from "./types.js";

/** The part of Node's `IncomingMessage` (a Readable) the bounded body reader uses. */
export interface NodeReadableRequest {
  on(event: "data", listener: (chunk: Uint8Array | string) => void): unknown;
  on(event: "end" | "close", listener: () => void): unknown;
  on(event: "error", listener: (error: unknown) => void): unknown;
  off(event: string, listener: (...args: never[]) => void): unknown;
  resume(): unknown;
  readonly readableEnded?: boolean;
}

function isNodeReadable(request: object): request is NodeReadableRequest {
  const candidate = request as Partial<Record<keyof NodeReadableRequest, unknown>>;

  return (
    typeof candidate.on === "function" &&
    typeof candidate.off === "function" &&
    typeof candidate.resume === "function"
  );
}

/** The body limit of a registration that sets no `maxBodyBytes`: 1 MiB. */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
const MAX_VALIDATED_FORM_FIELDS = 10_000;

export function isJsonMediaType(contentType: string): boolean {
  const [mediaType] = contentType.split(";", 1);
  const normalized = mediaType?.trim().toLowerCase() ?? "";
  return (
    normalized === "application/json" ||
    /^application\/[!#$%&'*+.^_`|~0-9a-z-]+\+json$/.test(normalized)
  );
}

export function isFormMediaType(contentType: string): boolean {
  const [mediaType] = contentType.split(";", 1);
  return (mediaType?.trim().toLowerCase() ?? "") === "application/x-www-form-urlencoded";
}

export function hasUnsupportedFormCharset(contentType: string): boolean {
  const parameters = contentType.split(";").slice(1);
  let charsetSeen = false;
  for (const parameter of parameters) {
    const trimmed = parameter.trim();
    if (!/^charset(?:\s*=|\s*$)/i.test(trimmed)) continue;
    if (charsetSeen) return true;
    charsetSeen = true;
    const match = /^charset\s*=\s*(?:"([^"]+)"|([!#$%&'*+.^_`|~0-9a-z-]+))$/i.exec(trimmed);
    const value = (match?.[1] ?? match?.[2])?.toLowerCase();
    if (value !== "utf-8" && value !== "utf8") return true;
  }
  return false;
}

export function parseValidatedForm(text: string): Record<string, StrataAnalogQueryValue> {
  let fieldCount = 0;
  for (let start = 0; start < text.length;) {
    const separator = text.indexOf("&", start);
    const end = separator === -1 ? text.length : separator;
    if (end > start) fieldCount += 1;
    if (fieldCount > MAX_VALIDATED_FORM_FIELDS) throw new StrataAnalogInputError("body", 413);
    start = end + 1;
  }

  // Check encoded components before URLSearchParams: its forgiving decoder
  // replaces malformed escapes and invalid UTF-8 with U+FFFD.
  for (let start = 0; start < text.length;) {
    const fieldEnd = text.indexOf("&", start);
    const end = fieldEnd === -1 ? text.length : fieldEnd;
    if (end === start) {
      start = end + 1;
      continue;
    }
    const separator = text.indexOf("=", start);
    const valueStart = separator === -1 || separator >= end ? end : separator + 1;
    try {
      decodeURIComponent(
        text
          .slice(start, separator === -1 || separator >= end ? end : separator)
          .replaceAll("+", "%20"),
      );
      decodeURIComponent(text.slice(valueStart, end).replaceAll("+", "%20"));
    } catch {
      throw new StrataAnalogInputError("body", 400);
    }
    start = end + 1;
  }

  return parseQuery(new URLSearchParams(text));
}

export function hasUnsupportedCharset(contentType: string): boolean {
  const charset = /(?:^|;)\s*charset\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  const value = (charset?.[1] ?? charset?.[2])?.toLowerCase();
  return value !== undefined && value !== "utf-8" && value !== "utf8";
}

/**
 * The request body as text, refused with a 413 past `limit` bytes. `strict` answers 400 for invalid
 * UTF-8 (the validated readers); without it, invalid sequences become U+FFFD, as `Request.text()` does.
 */
export async function readEventText(
  event: NitroEvent,
  limit: number,
  { strict }: { readonly strict: boolean },
): Promise<string> {
  const body = await readEventBody(event, limit);

  // The runtime already decoded it. Re-encoding a well-formed string changes nothing.
  if (typeof body === "string" && !strict) return body;

  return decodeBytes(typeof body === "string" ? new TextEncoder().encode(body) : body, strict);
}

async function readEventBody(event: NitroEvent, limit: number): Promise<Uint8Array | string> {
  const request = event.web?.request;
  if (request) return readStreamBounded(request.clone().body, limit);
  const nodeRequest = event.node?.req;
  if (!nodeRequest) return "";
  const attached = nodeRequest.rawBody ?? nodeRequest.body;
  if (attached !== undefined && attached !== null) {
    if (typeof attached === "string") {
      assertWithinLimit(attached.length, limit);
      assertWithinLimit(utf8Length(attached), limit);
      return attached;
    }
    // Includes Node's Buffer.
    if (attached instanceof Uint8Array) {
      assertWithinLimit(attached.byteLength, limit);
      return attached;
    }
    if (attached instanceof ReadableStream) return readStreamBounded(attached, limit);
    throw new TypeError(`Unsupported request body: ${describeValue(attached)}.`);
  }
  if (isNodeReadable(nodeRequest)) return readNodeRequestBounded(nodeRequest, limit);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of nodeRequest) {
    const bytes = typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk;
    size += bytes.byteLength;
    assertWithinLimit(size, limit);
    chunks.push(bytes);
  }
  return concatenate(chunks, size);
}

/** A limit that is not a positive whole number would be a silently absent one, so it is an error. */
export function parseByteLimit(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new StrataAnalogConfigurationError(`${name} must be a positive whole number of bytes.`);
  }
  return value;
}

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function assertWithinLimit(size: number, limit: number): void {
  if (size > limit) throw new StrataAnalogInputError("body", 413);
}

/**
 * Reads a Node request body up to `limit` bytes. Past the limit it stops collecting and lets the
 * rest of the body flow to nowhere, exactly as Node drains a body no handler reads, instead of
 * destroying the request: leaving a `for await` loop early destroys the message, and when that
 * happens before Node's parser has completed it, the connection's parser falls out of step and
 * the NEXT request on that keep-alive connection fails with a bare 400 (reproduced on Nitro
 * node-server; behind a proxy that reuses upstream connections it may be another client's).
 * Memory stays bounded by `limit`; the drained remainder is discarded as it arrives.
 */
function readNodeRequestBounded(request: NodeReadableRequest, limit: number): Promise<Uint8Array> {
  // Already consumed upstream: nothing left to read, as a `for await` over it would also find.
  if (request.readableEnded === true) return Promise.resolve(new Uint8Array());

  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const detach = (): void => {
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("close", onClose);
      request.off("error", onError);
    };
    const onData = (chunk: Uint8Array | string): void => {
      const bytes = typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk;
      size += bytes.byteLength;
      if (size > limit) {
        detach();
        // Errors while draining (a client that disconnects) concern nobody any more.
        request.on("error", ignoreDrainError);
        request.resume();
        reject(new StrataAnalogInputError("body", 413));
        return;
      }
      chunks.push(bytes);
    };
    const onEnd = (): void => {
      detach();
      resolve(concatenate(chunks, size));
    };
    const onClose = (): void => {
      detach();
      reject(new Error("The request body ended before it was complete."));
    };
    const onError = (error: unknown): void => {
      detach();
      reject(error instanceof Error ? error : new Error("The request body could not be read."));
    };

    request.on("data", onData);
    request.on("end", onEnd);
    request.on("close", onClose);
    request.on("error", onError);
  });
}

function ignoreDrainError(): void {
  // Intentionally empty: see readNodeRequestBounded.
}

function concatenate(chunks: readonly Uint8Array[], size: number): Uint8Array {
  const combined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

async function readStreamBounded(
  stream: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<Uint8Array> {
  if (!stream) return new Uint8Array();
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel();
        throw new StrataAnalogInputError("body", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function decodeBytes(bytes: Uint8Array, strict: boolean): string {
  try {
    return new TextDecoder("utf-8", { fatal: strict }).decode(bytes);
  } catch {
    throw new StrataAnalogInputError("body", 400);
  }
}
