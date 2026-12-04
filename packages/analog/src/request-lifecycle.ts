// One matched request, end to end: request, guards, interceptors, factory, handler, cleanup. Internal.
import { CleanupScope } from "./cleanup-scope.js";
import {
  applicationErrorResponse,
  guardDeniedResponse,
  inputErrorResponse,
} from "./error-responses.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import { StrataAnalogHttpError } from "./http-error.js";
import { StrataAnalogInputError } from "./input-error.js";
import { runGuards, runInterceptors } from "./invocation-pipeline.js";
import type { NitroEvent } from "./nitro-event.js";
import { describeValue } from "./records.js";
import { createStrataAnalogRequest } from "./request-adapter.js";
import { InvocationObservation } from "./request-observation.js";
import type { StrataAnalogRequestObserver } from "./request-observation.js";
import { claimStreamResponse } from "./stream-lifecycle.js";
import type {
  ControllerConstructor,
  ControllerHandler,
  StrataAnalogControllerFactory,
  StrataAnalogGuard,
  StrataAnalogInterceptor,
  StrataAnalogInterceptorContext,
  StrataAnalogRouteInfo,
} from "./types.js";

export function createRouteHandler(
  controllerClass: ControllerConstructor,
  handler: ControllerHandler,
  controllerFactory: StrataAnalogControllerFactory<ControllerConstructor>,
  guards: readonly StrataAnalogGuard[],
  interceptors: readonly StrataAnalogInterceptor[],
  route: StrataAnalogRouteInfo,
  observer: StrataAnalogRequestObserver | undefined,
  correlate: boolean,
  publicOrigin: string | undefined,
): (event: NitroEvent) => Promise<unknown> {
  return async (event) => {
    const correlationId = correlate ? globalThis.crypto.randomUUID() : undefined;
    const tracker = observer
      ? new InvocationObservation(route, observer, correlationId)
      : undefined;
    const request = createStrataAnalogRequest(event, correlationId, publicOrigin);
    const scope = new CleanupScope();
    let result: unknown;
    let denial: 401 | 403 | undefined;
    let streaming = false;
    try {
      denial = await runGuards(guards, request, route, scope);
      if (denial !== undefined) {
        result = guardDeniedResponse(denial);
      } else {
        tracker?.enterExecution();
        const context: StrataAnalogInterceptorContext = Object.freeze({
          request,
          route,
          onCleanup: scope.register,
        });
        const executeController = async (): Promise<unknown> => {
          const controller = await controllerFactory(
            controllerClass,
            Object.freeze({ request, onCleanup: scope.register }),
          );
          assertControllerInstance(controllerClass, controller);
          return handler.call(controller, request);
        };
        result = await runInterceptors(interceptors, context, executeController);
        // Only the response that leaves the last interceptor owns the scope, so an
        // interceptor that replaces a streamResponse() hands nothing over.
        tracker?.invoked();
        streaming = claimStreamResponse(result, scope, tracker?.streamSettled);
      }
    } catch (error) {
      tracker?.invoked();
      try {
        await scope.close({ failed: true, error });
      } catch (settledError) {
        // CleanupScope rethrows the invocation error unchanged only when every
        // cleanup succeeded. A cleanup failure (including an HTTP error thrown
        // by cleanup code) must remain visible as the route failure.
        if (settledError !== error) {
          tracker?.cleanupFailed();
          throw settledError;
        }
        tracker?.failed(error);
        if (settledError instanceof StrataAnalogInputError) {
          return inputErrorResponse(settledError);
        }
        if (settledError instanceof StrataAnalogHttpError) {
          return applicationErrorResponse(settledError);
        }

        throw settledError;
      }

      throw error;
    }

    if (streaming) return result;

    tracker?.invoked();
    try {
      const settled = await scope.close({ failed: false }, result);
      tracker?.completed(denial);
      return settled;
    } catch (error) {
      tracker?.cleanupFailed();
      throw error;
    }
  };
}

function assertControllerInstance(
  controllerClass: ControllerConstructor,
  controller: unknown,
): asserts controller is object {
  if (!(controller instanceof controllerClass)) {
    throw new StrataAnalogConfigurationError(
      `The controllerFactory returned ${describeValue(controller)} for "${controllerClass.name}". ` +
        `It must return an instance of "${controllerClass.name}".`,
    );
  }
}
