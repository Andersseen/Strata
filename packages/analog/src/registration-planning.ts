// Validates a whole registration batch without touching the router. Internal.
import { getControllerDefinition } from "@strata-sc/core";
import type { HttpMethod, RouteDefinition } from "@strata-sc/core";

import { compilePattern, isUnderPrefix, prefixesOverlap, shapeOf } from "./api-boundary.js";
import type { BoundaryRequest } from "./api-boundary.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import { describeValue } from "./records.js";
import type { RegistrationSettings } from "./registration-options.js";
import { createRouteHandler } from "./request-lifecycle.js";
import { ROUTER_METHOD, routerStates } from "./router-state.js";
import type { BoundaryPlan, PlannedRoute, RouteKey, RouterState } from "./router-state.js";
import type { ControllerConstructor, ControllerHandler, NitroRouter } from "./types.js";
import { buildRoutePath } from "./utils/build-route-path.js";

/**
 * Validates the whole batch — every controller, handler and route key, and the
 * API boundary — without touching the router or its state, so a configuration
 * error leaves both exactly as they were.
 */
export function planRegistration(
  router: NitroRouter,
  controllers: readonly ControllerConstructor[],
  settings: RegistrationSettings,
): { routes: PlannedRoute[]; boundary: BoundaryPlan | undefined } {
  const state = routerStates.get(router);
  const registered = state?.routes;
  const planned = new Map<RouteKey, PlannedRoute>();
  const routeShapes = new Map<
    string,
    { owner: string; path: string; method: HttpMethod; previous: boolean }
  >();

  for (const route of registered?.values() ?? []) {
    const segments = compilePattern(route.path);
    if (!segments) continue;
    const shape = shapeOf(segments);
    const known = routeShapes.get(shape);
    if (!known) {
      routeShapes.set(shape, {
        owner: route.owner,
        path: route.path,
        method: route.method,
        previous: true,
      });
    }
  }

  for (const controllerClass of controllers) {
    const definition =
      typeof controllerClass === "function" ? getControllerDefinition(controllerClass) : undefined;

    if (!definition) {
      throw new StrataAnalogConfigurationError(
        `${describeController(controllerClass)} is not a Strata controller. Did you forget to add @Controller()?`,
      );
    }

    for (const route of definition.routes) {
      const path = buildRoutePath(definition.path, route.path);
      const handler = resolveRouteHandler(controllerClass, route, path);
      const key: RouteKey = `${route.method} ${path}`;
      const owner = `${controllerClass.name}.${route.handler}`;
      assertRegistrablePath(path, route.method, owner);
      const registeredOwner = registered?.get(key)?.owner;
      const plannedOwner = planned.get(key)?.owner;

      if (registeredOwner !== undefined || plannedOwner !== undefined) {
        const where =
          registeredOwner !== undefined
            ? "already registered on this router"
            : "declared earlier in the same registerControllers() call";

        throw new StrataAnalogConfigurationError(
          `Duplicate Strata route "${key}": "${owner}" conflicts with "${registeredOwner ?? plannedOwner}", ${where}. ` +
            "Each HTTP method and final path may be registered by only one Strata route per router.",
        );
      }

      const segments = compilePattern(path);
      if (segments) {
        const shape = shapeOf(segments);
        const equivalent = routeShapes.get(shape);

        // Nitro/H3 shares the parameter name stored for a structural path
        // across methods. The same template is safe for multiple methods, but
        // a different parameter name can be delivered to every method based
        // on which template was registered first.
        if (equivalent && equivalent.path !== path) {
          const where = equivalent.previous
            ? "against a previously registered Strata route on this router"
            : "within the current registerControllers() batch";
          throw new StrataAnalogConfigurationError(
            `Ambiguous Strata routes: ${route.method} ${path} (${owner}) conflicts with ` +
              `${equivalent.method} ${equivalent.path} (${equivalent.owner}), ${where}. ` +
              "Parameter names do not create distinct Nitro routes and Nitro shares parameter metadata across HTTP methods. " +
              "Change a static path segment to give the routes different structural paths.",
          );
        }

        if (!equivalent) {
          routeShapes.set(shape, { owner, path, method: route.method, previous: false });
        }
      }

      planned.set(key, {
        key,
        owner,
        path,
        httpMethod: route.method,
        method: ROUTER_METHOD[route.method],
        handler: createRouteHandler(
          controllerClass,
          handler,
          Object.freeze({
            method: route.method,
            path,
            controller: controllerClass.name,
            handler: route.handler,
          }),
          settings,
        ),
      });
    }
  }

  const routes = [...planned.values()];
  const boundaryPlan = planBoundary(state, routes, settings.boundary);

  return { routes, boundary: boundaryPlan };
}

/**
 * Checks the owned prefixes against the router's existing state and every
 * Strata route below them: the boundary can only answer 404/405 for paths it
 * can match exactly like Nitro does, so unsupported patterns are rejected
 * here. Strata-to-Strata shape ambiguity is checked once in registration
 * planning, regardless of boundary ownership.
 */
function planBoundary(
  state: RouterState | undefined,
  routes: readonly PlannedRoute[],
  request: BoundaryRequest | undefined,
): BoundaryPlan | undefined {
  const prefixes = new Map<string, { head: string; options: string }>();

  for (const entry of state?.boundaries.values() ?? []) {
    prefixes.set(entry.prefix, { head: entry.head, options: entry.options });
  }

  const newPrefixes: string[] = [];

  for (const prefix of request?.prefixes ?? []) {
    const existing = prefixes.get(prefix);

    if (existing) {
      if (existing.head !== request?.head || existing.options !== request.options) {
        throw new StrataAnalogConfigurationError(
          `apiBoundary prefix "${prefix}" is already owned on this router with a different head/options policy.`,
        );
      }
      continue;
    }

    for (const other of prefixes.keys()) {
      if (prefixesOverlap(prefix, other)) {
        throw new StrataAnalogConfigurationError(
          `apiBoundary prefix "${prefix}" overlaps "${other}", already owned on this router; a path may have only one owner.`,
        );
      }
    }

    prefixes.set(prefix, { head: request?.head ?? "derive", options: request?.options ?? "off" });
    newPrefixes.push(prefix);
  }

  if (prefixes.size === 0) {
    return undefined;
  }

  // Every Strata route below an owned prefix, already registered or planned.
  const owned = [
    ...[...(state?.routes.values() ?? [])].map((route) => ({ ...route, planned: false })),
    ...routes.map((route) => ({
      owner: route.owner,
      path: route.path,
      method: route.httpMethod,
      planned: true,
    })),
  ].filter((route) => [...prefixes.keys()].some((prefix) => isUnderPrefix(route.path, prefix)));
  const shapes = new Map<string, { owner: string; path: string }>();

  for (const route of owned) {
    const segments = compilePattern(route.path);

    if (!segments) {
      throw new StrataAnalogConfigurationError(
        `"${route.owner}" (${route.method} ${route.path}) is below an owned API prefix but uses a path ` +
          'the boundary cannot match. Use static and ":param" segments only (no wildcards, ' +
          "partial-segment parameters or repeated parameter names).",
      );
    }

    const shapeKey = `${route.method} ${shapeOf(segments)}`;
    if (!shapes.has(shapeKey)) shapes.set(shapeKey, { owner: route.owner, path: route.path });
  }

  const declared = [
    ...[...(state?.boundaries.values() ?? [])].flatMap((entry) => entry.native),
    ...(request?.native ?? []),
  ];

  for (const native of declared) {
    for (const method of native.methods) {
      const other = shapes.get(`${method} ${shapeOf(native.segments)}`);

      if (other) {
        throw new StrataAnalogConfigurationError(
          `apiBoundary.nativeRoutes declares "${method} ${native.path}", which "${other.owner}" also registers as a Strata route.`,
        );
      }
    }
  }

  return { newPrefixes, request };
}

function describeController(value: unknown): string {
  return typeof value === "function" ? `"${value.name}"` : describeValue(value);
}

/**
 * Finds a route's handler on the controller's prototype chain, so it can be
 * validated at registration without instantiating the controller.
 *
 * Only a data property holding a function counts as a handler: an accessor is
 * rejected rather than invoked, since calling a getter on the prototype would
 * run instance code without an instance. Instance fields and static methods
 * are not handlers (HTTP route decorators only decorate methods).
 */
function resolveRouteHandler(
  controllerClass: ControllerConstructor,
  route: RouteDefinition,
  path: string,
): ControllerHandler {
  for (
    let owner: object | null = controllerClass.prototype as object;
    owner !== null && owner !== Object.prototype;
    owner = Object.getPrototypeOf(owner) as object | null
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, route.handler);

    if (!descriptor) {
      continue;
    }

    if ("value" in descriptor && typeof descriptor.value === "function") {
      return descriptor.value as ControllerHandler;
    }

    break;
  }

  throw new StrataAnalogConfigurationError(
    `"${controllerClass.name}.${route.handler}" (${route.method} ${path}) is not callable. ` +
      "Strata route handlers must be methods declared on the class or its prototype chain.",
  );
}

/**
 * Rejects final paths Nitro would accept but could never serve as written.
 * Wildcards and partial segments stay Nitro's business.
 */
function assertRegistrablePath(path: string, method: HttpMethod, owner: string): void {
  const problem = pathProblem(path);

  if (problem) {
    throw new StrataAnalogConfigurationError(
      `Invalid route path ${JSON.stringify(path)} for ${method} on "${owner}": ${problem}`,
    );
  }
}

function pathProblem(path: string): string | undefined {
  if (/[?#]/.test(path)) {
    return 'a path cannot contain "?" or "#". Read query values from request.query.';
  }
  if (/\s/.test(path)) return "a path cannot contain whitespace.";

  const names = new Set<string>();
  for (const segment of path.split("/")) {
    if (!segment.startsWith(":")) continue;
    if (segment === ":") return 'a ":" parameter needs a name, for example ":id".';
    if (names.has(segment)) {
      return `parameter "${segment}" appears twice, so only one value would be delivered.`;
    }
    names.add(segment);
  }

  return undefined;
}
