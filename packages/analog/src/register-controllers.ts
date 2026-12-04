import { parseApiBoundary } from "./api-boundary.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import { planRegistration } from "./registration-planning.js";
import type { StrataAnalogRequestObserver } from "./request-observation.js";
import { parsePublicOrigin } from "./request-url.js";
import { commitRegistration } from "./route-registration.js";
import type {
  ControllerClass,
  ControllerConstructor,
  NitroRouter,
  RegisterControllersOptions,
  StrataAnalogControllerFactory,
  StrataAnalogGuard,
  StrataAnalogInterceptor,
} from "./types.js";

/**
 * `new controller()`. Only reachable through the first {@link registerControllers}
 * overload, whose controllers are typed {@link ControllerClass}.
 */
const defaultControllerFactory: StrataAnalogControllerFactory<ControllerConstructor> = (
  controller,
): object => Reflect.construct(controller, []) as object;

/**
 * Registers one or more Strata controllers on the Nitro router of an Analog
 * app. Call it from a Nitro server plugin, which is where Nitro hands out the
 * router:
 *
 * ```ts
 * export default defineNitroPlugin((nitroApp) => {
 *   registerControllers(nitroApp.router, [UsersController]);
 * });
 * ```
 *
 * For each controller this:
 *
 * 1. reads its declarative metadata via `getControllerDefinition`;
 * 2. resolves each route handler on the controller's prototype, without
 *    creating an instance;
 * 3. registers each Strata route (`@Get()`, `@Post()`, `@Put()`, `@Patch()`,
 *    `@Delete()`) on `router` for its HTTP method, joining the controller
 *    path and route path into the final route path;
 * 4. wires each route so that every matching request gets its own
 *    `StrataAnalogRequest`, its own controller instance, and a call to the
 *    handler with that instance as `this` and that request as argument. The
 *    result goes directly to Nitro/H3, which serializes it natively (objects
 *    and arrays become JSON).
 *
 * Controller lifecycle (experimental): controllers are request-scoped. No
 * instance is created at registration; each matched request creates a new
 * one with `options.controllerFactory` (default: `new ControllerClass()`),
 * uses it for that request's handler call, and drops it. Instances are never
 * pooled, cached or shared between requests. Cleanups the factory registers
 * with `onCleanup` run after that handler call settles, whatever the outcome.
 *
 * Errors: if cleanups fail, none of the errors is hidden. A single cleanup
 * error after a successful invocation is thrown as is; otherwise the original
 * invocation error (if any) and every cleanup error are thrown together as an
 * `AggregateError`, after all cleanups have been attempted.
 *
 * Request input boundary (provisional): controller methods may accept one
 * `StrataAnalogRequest` argument. It contains route params, query values,
 * headers, method, URL/path, a shallow context snapshot, and lazy body readers
 * without exposing Nitro's H3 v1 event type or requiring a dependency on H3.
 *
 * Registration validates eagerly and as a whole batch: a class without
 * `@Controller()` metadata, a route whose handler isn't a method on the
 * controller's prototype chain, a `controllerFactory` that isn't a function,
 * or a route whose HTTP method and final path another Strata route already
 * owns on this router (in this call or an earlier one) throws a
 * {@link StrataAnalogConfigurationError} before the router is touched, so a
 * failed call registers nothing. Repeated calls with non-overlapping routes
 * are fine, and the same routes may be registered on different routers.
 * Duplicate detection only sees Strata registrations, not native routes.
 * Registration is atomic with respect to Strata configuration validation; it
 * is not transactional against errors `router.add()` itself throws while
 * routes are being added: that error propagates and routes added before it
 * stay registered. A factory that returns something other than an
 * instance of the controller class throws the same error at request time;
 * any error the factory itself throws or rejects with propagates unchanged.
 *
 * API boundary (opt-in): `options.apiBoundary` makes explicitly listed path
 * prefixes an API namespace. Below them, a request no route handled answers a
 * safe JSON 404, a known path with an unsupported method answers 405 with
 * `Allow`, `HEAD` is derived from the matching `GET` route and plain `OPTIONS`
 * can be answered (never a CORS preflight). It is a fallback registered on
 * `/<prefix>` and `/<prefix>/**` that Nitro's router only reaches when no more
 * specific route handles the method, so native routes are never shadowed. See
 * the package README.
 *
 * Strata does not replace Nitro or Analog — this only adds routes to the
 * router you pass in. Native Analog routes (`src/server/routes/**`) keep
 * working exactly as before.
 */
export function registerControllers<Router extends NitroRouter>(
  router: Router,
  controllers: readonly ControllerClass[],
  options?: RegisterControllersOptions,
): Router;
/**
 * Registers controllers whose constructors take parameters. The
 * `controllerFactory` is required and must accept every registered class; it
 * is the only code that constructs them.
 */
export function registerControllers<
  Router extends NitroRouter,
  Controller extends ControllerConstructor,
>(
  router: Router,
  controllers: readonly Controller[],
  options: RegisterControllersOptions<Controller> & {
    readonly controllerFactory: StrataAnalogControllerFactory<Controller>;
  },
): Router;
export function registerControllers<Router extends NitroRouter>(
  router: Router,
  controllers: readonly ControllerConstructor[],
  options: RegisterControllersOptions<ControllerConstructor> = {},
): Router {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new StrataAnalogConfigurationError("registerControllers() options must be an object.");
  }
  const controllerFactory = options.controllerFactory ?? defaultControllerFactory;

  if (typeof controllerFactory !== "function") {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `controllerFactory` must be a function.",
    );
  }

  const guardValue: unknown = options.guards === undefined ? [] : options.guards;
  if (!Array.isArray(guardValue) || !guardValue.every(isStrataAnalogGuard)) {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `guards` must be an array of functions.",
    );
  }
  const guardSnapshot = Object.freeze(guardValue.filter(isStrataAnalogGuard));

  const interceptorValue: unknown = options.interceptors === undefined ? [] : options.interceptors;
  if (!Array.isArray(interceptorValue) || !interceptorValue.every(isStrataAnalogInterceptor)) {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `interceptors` must be an array of functions.",
    );
  }
  const interceptorSnapshot = Object.freeze(interceptorValue.slice());

  const observer: unknown = options.onRequestSettled;
  if (observer !== undefined && typeof observer !== "function") {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `onRequestSettled` must be a function.",
    );
  }

  const correlation: unknown = options.requestCorrelation;
  if (correlation !== undefined && typeof correlation !== "boolean") {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `requestCorrelation` must be a boolean.",
    );
  }

  const publicOrigin = parsePublicOrigin(options.publicOrigin);

  const boundary =
    options.apiBoundary === undefined ? undefined : parseApiBoundary(options.apiBoundary);

  const plan = planRegistration(
    router,
    controllers,
    controllerFactory,
    guardSnapshot,
    interceptorSnapshot,
    boundary,
    observer as StrataAnalogRequestObserver | undefined,
    correlation === true,
    publicOrigin,
  );

  commitRegistration(router, plan);

  return router;
}

function isStrataAnalogGuard(value: unknown): value is StrataAnalogGuard {
  return typeof value === "function";
}

function isStrataAnalogInterceptor(value: unknown): value is StrataAnalogInterceptor {
  return typeof value === "function";
}
