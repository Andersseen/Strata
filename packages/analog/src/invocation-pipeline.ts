// Guard evaluation and the interceptor onion around one controller execution. Internal.
import type { CleanupScope } from "./cleanup-scope.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import type {
  StrataAnalogGuard,
  StrataAnalogGuardDecision,
  StrataAnalogInterceptor,
  StrataAnalogInterceptorContext,
  StrataAnalogNext,
  StrataAnalogRequest,
  StrataAnalogRouteInfo,
} from "./types.js";

/**
 * Runs the guards in order. Resolves to the denial status of the first guard
 * that refuses, or `undefined` when every guard allows the request.
 */
export async function runGuards(
  guards: readonly StrataAnalogGuard[],
  request: StrataAnalogRequest,
  route: StrataAnalogRouteInfo,
  scope: CleanupScope,
): Promise<401 | 403 | undefined> {
  for (const guard of guards) {
    const decision: unknown = await guard(
      Object.freeze({ request, route, onCleanup: scope.register }),
    );
    if (!isGuardDecision(decision)) {
      throw new StrataAnalogConfigurationError(
        `A Strata Analog guard returned an invalid decision on ${describeRoute(route)}. ` +
          "Return { allow: true } or { allow: false, status: 401 | 403 }.",
      );
    }
    if (!decision.allow) return decision.status;
  }
  return undefined;
}

function isGuardDecision(value: unknown): value is StrataAnalogGuardDecision {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const keys = Reflect.ownKeys(value);
  const allow = Object.getOwnPropertyDescriptor(value, "allow");
  if (keys.length === 1 && keys[0] === "allow") {
    return allow !== undefined && "value" in allow && allow.value === true;
  }
  if (keys.length !== 2 || !keys.includes("allow") || !keys.includes("status")) return false;
  const status = Object.getOwnPropertyDescriptor(value, "status");
  return (
    allow !== undefined &&
    "value" in allow &&
    allow.value === false &&
    status !== undefined &&
    "value" in status &&
    (status.value === 401 || status.value === 403)
  );
}

/**
 * Wraps `executeController` in the interceptors, outermost first, enforcing
 * that each one awaits exactly one `next()`.
 */
export function runInterceptors(
  interceptors: readonly StrataAnalogInterceptor[],
  context: StrataAnalogInterceptorContext,
  executeController: () => Promise<unknown>,
): Promise<unknown> {
  const executeInterceptor = (index: number): Promise<unknown> => {
    const interceptor = interceptors[index];
    if (!interceptor) return executeController();
    let state: "ready" | "running" | "settled" = "ready";
    let downstream: Promise<unknown> | undefined;
    let downstreamSettled = false;
    const next: StrataAnalogNext = () => {
      if (state === "settled") {
        return Promise.reject(
          new StrataAnalogConfigurationError(
            `An interceptor called next() after it settled. (${describeRoute(context.route)})`,
          ),
        );
      }
      if (state === "running") {
        return Promise.reject(
          new StrataAnalogConfigurationError(
            `An interceptor called next() more than once or concurrently. (${describeRoute(context.route)})`,
          ),
        );
      }
      state = "running";
      downstream = executeInterceptor(index + 1);
      void downstream.then(
        () => (downstreamSettled = true),
        () => (downstreamSettled = true),
      );
      return downstream;
    };
    return (async () => {
      try {
        const value = await interceptor(context, next);
        if (state === "ready") {
          throw new StrataAnalogConfigurationError(
            `An interceptor completed without calling next(). (${describeRoute(context.route)})`,
          );
        }
        if (!downstreamSettled && downstream) {
          await downstream.catch(() => undefined);
          throw new StrataAnalogConfigurationError(
            `An interceptor must await downstream execution before settling. (${describeRoute(context.route)})`,
          );
        }
        return value;
      } finally {
        // A rejected interceptor (for example, Promise.all([next(), next()]))
        // must not let downstream work outlive this request's cleanup scope.
        if (downstream && !downstreamSettled) {
          try {
            await downstream;
          } catch {
            // Preserve the interceptor's own failure; downstream is drained
            // only to keep request-scoped resources alive until it settles.
          }
        }
        state = "settled";
      }
    })();
  };
  return executeInterceptor(0);
}

function describeRoute(route: StrataAnalogRouteInfo): string {
  return `${route.method} ${route.path} (${route.controller}.${route.handler})`;
}
