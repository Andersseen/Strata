import type {
  StrataAnalogControllerFactory,
  StrataAnalogGuard,
  StrataAnalogInterceptor,
  StrataAnalogRequest,
} from "@strata-sc/analog";

import {
  PLAYGROUND_DEMO_ROLE,
  PLAYGROUND_ROLE_HEADER,
  PLAYGROUND_SANDBOX_HEADER,
} from "../../shared/playground.models";
import type { PlaygroundStage } from "../../shared/playground.models";

import { PlaygroundController, PlaygroundReportsController } from "./playground.controller";
import { playgroundStore } from "./playground.store";
import type { PlaygroundStore, Sandbox } from "./playground.store";

/**
 * The request pipeline around the playground controllers, written so every stage records itself.
 * Guards, the interceptor, the factory and the handler receive the same request object, so the
 * trace is keyed by it and is never shared between requests.
 */
const traces = new WeakMap<StrataAnalogRequest, PlaygroundStage[]>();

export function traceOf(request: StrataAnalogRequest): PlaygroundStage[] {
  let trace = traces.get(request);

  if (!trace) {
    trace = [];
    traces.set(request, trace);
  }

  return trace;
}

const SANDBOX_ID = /^[a-z0-9-]{16,64}$/;

/** The sandbox this request names, or `undefined` when the header is missing or malformed. */
export function sandboxId(request: StrataAnalogRequest): string | undefined {
  const id = request.headers.get(PLAYGROUND_SANDBOX_HEADER) ?? "";

  return SANDBOX_ID.test(id) ? id : undefined;
}

/** Runs first. Without a sandbox there is nothing to build, so the factory is never reached. */
export const sandboxGuard: StrataAnalogGuard = ({ request, onCleanup }) => {
  traceOf(request).push("guard:sandbox");
  onCleanup(() => void traceOf(request).push("cleanup:guard"));

  return sandboxId(request) === undefined ? { allow: false, status: 401 } : { allow: true };
};

/** Runs second, on the reports controller only. The role is a label, not a credential. */
export const roleGuard: StrataAnalogGuard = ({ request }) => {
  traceOf(request).push("guard:role");

  return request.headers.get(PLAYGROUND_ROLE_HEADER) === PLAYGROUND_DEMO_ROLE
    ? { allow: true }
    : { allow: false, status: 403 };
};

export const traceInterceptor: StrataAnalogInterceptor = async ({ request }, next) => {
  traceOf(request).push("interceptor:enter");
  try {
    return await next();
  } finally {
    traceOf(request).push("interceptor:leave");
  }
};

/**
 * One controller per request, given that request's sandbox. Its cleanup runs after the response
 * body exists, so it stores the finished trace where the next request of the sandbox can read it.
 */
export type PlaygroundControllerClass =
  typeof PlaygroundController | typeof PlaygroundReportsController;

export function playgroundFactory(
  store: PlaygroundStore = playgroundStore,
): StrataAnalogControllerFactory<PlaygroundControllerClass> {
  return (Controller, { request, onCleanup }) => {
    const sandbox: Sandbox = store.open(sandboxId(request) ?? "");
    const trace = traceOf(request);

    trace.push("factory");
    onCleanup(() => {
      trace.push("cleanup:factory");
      // The guard's cleanup runs after this one (last registered, first run).
      sandbox.previous = {
        route: `${request.method} ${request.path}`,
        stages: [...trace, "cleanup:guard"],
      };
    });

    return Controller === PlaygroundController
      ? new PlaygroundController(sandbox, trace)
      : new PlaygroundReportsController(trace);
  };
}
