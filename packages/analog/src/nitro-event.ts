// The structural view of Nitro 2 / H3 v1's event that Strata reads. Internal.
import { isStringArray, setOwn } from "./records.js";

export interface NitroEvent {
  readonly method?: string;
  readonly path?: string;
  readonly headers?: Headers;
  readonly context?: Record<string, unknown> & { params?: Record<string, unknown> };
  readonly web?: {
    readonly request?: Request;
    readonly url?: URL;
  };
  readonly node?: {
    readonly req?: NitroNodeRequest;
    readonly res?: NitroNodeResponse;
  };
}

/**
 * The part of Node's `ServerResponse` that tells a client disconnect apart from a normal end: it
 * closes without having finished, on a destroyed socket. Runtimes that call H3 with a mock response
 * (Nitro on workerd) never satisfy all three, so nothing is inferred there.
 */
export interface NitroNodeResponse {
  readonly once?: (event: "close", listener: () => void) => unknown;
  readonly writableFinished?: boolean;
  readonly socket?: { readonly destroyed?: boolean } | null;
}

export interface NitroNodeRequest extends AsyncIterable<Uint8Array | string> {
  readonly method?: string | undefined;
  readonly url?: string | undefined;
  readonly originalUrl?: string;
  readonly headers?: Record<string, string | readonly string[] | undefined>;
  /**
   * A payload the runtime attached instead of streaming it. Nitro on
   * Cloudflare (workerd) calls H3 with a mock Node request whose stream is not
   * iterable and whose body is set here; H3 v1's own `readRawBody` reads these
   * first, too.
   */
  readonly rawBody?: unknown;
  readonly body?: unknown;
}

export function getEventHeaders(event: NitroEvent): Headers {
  if (event.headers) {
    return new Headers(event.headers);
  }

  const headers = new Headers();

  for (const [key, value] of Object.entries(event.node?.req?.headers ?? {})) {
    if (isStringArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === "string") {
      headers.set(key, value);
    }
  }

  return headers;
}

export function getEventParams(event: NitroEvent): Record<string, string> {
  const params: Record<string, string> = {};

  for (const [key, value] of Object.entries(event.context?.params ?? {})) {
    if (typeof value === "string") {
      setOwn(params, key, value);
    }
  }

  return params;
}
