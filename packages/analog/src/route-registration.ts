// Applies a validated plan to the router, and serves the owned-prefix fallback. Internal.
import {
  buildAllow,
  compareSpecificity,
  compilePattern,
  headResponse,
  isCorsPreflight,
  isUnderPrefix,
  matchPattern,
  methodNotAllowedResponse,
  notFoundResponse,
  optionsResponse,
  splitRequestPath,
} from "./api-boundary.js";
import type { StrataAnalogBoundaryMethod } from "./api-boundary.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import { getEventHeaders } from "./nitro-event.js";
import type { NitroEvent } from "./nitro-event.js";
import { ALL_METHODS, routerStates } from "./router-state.js";
import type {
  BoundaryEntry,
  BoundaryPlan,
  PlannedRoute,
  RegisteredRoute,
  RouterState,
} from "./router-state.js";
import type { NitroRouter } from "./types.js";

/**
 * Adds planned routes in order (controllers array order, then route
 * declaration order), recording each one as Strata-owned only after
 * `router.add()` returns. If the router throws, its error propagates and the
 * routes it already accepted stay registered: Strata cannot undo another
 * router's mutation.
 */
export function commitRegistration(
  router: NitroRouter,
  plan: { routes: readonly PlannedRoute[]; boundary: BoundaryPlan | undefined },
): void {
  const state: RouterState = routerStates.get(router) ?? {
    routes: new Map(),
    boundaries: new Map(),
  };

  routerStates.set(router, state);

  for (const [index, route] of plan.routes.entries()) {
    try {
      router.add(route.path, route.handler, route.method);
    } catch (error) {
      throw new StrataAnalogConfigurationError(
        `The router rejected "${route.key}" (${route.owner}) after ${index} of ${plan.routes.length} ` +
          "routes in this call had been added. Registration is not transactional: those routes stay " +
          "registered, so stop startup instead of continuing. Router error: " +
          (error instanceof Error ? error.message : String(error)),
        { cause: error },
      );
    }

    state.routes.set(route.key, {
      owner: route.owner,
      path: route.path,
      method: route.httpMethod,
      handler: route.handler,
    });

    for (const entry of state.boundaries.values()) {
      if (isUnderPrefix(route.path, entry.prefix))
        addBoundaryRoute(entry, state.routes.get(route.key));
    }
  }

  if (!plan.boundary) return;

  const { request, newPrefixes } = plan.boundary;

  for (const prefix of newPrefixes) {
    const entry: BoundaryEntry = {
      prefix,
      head: request?.head ?? "derive",
      options: request?.options ?? "off",
      routes: [],
      native: [],
    };

    for (const route of state.routes.values()) {
      if (isUnderPrefix(route.path, prefix)) addBoundaryRoute(entry, route);
    }

    state.boundaries.set(prefix, entry);

    const handler = createBoundaryHandler(entry);

    // `/api/**` does not match `/api` itself in Nitro's router, so both are added.
    router.add(prefix, handler, ALL_METHODS);
    router.add(`${prefix}/**`, handler, ALL_METHODS);
  }

  for (const entry of state.boundaries.values()) {
    for (const native of request?.native ?? []) {
      if (isUnderPrefix(native.path, entry.prefix)) entry.native.push(native);
    }
  }
}

function addBoundaryRoute(entry: BoundaryEntry, route: RegisteredRoute | undefined): void {
  const segments = route ? compilePattern(route.path) : undefined;

  if (!route || !segments) return;

  entry.routes = [...entry.routes, { route, segments }].sort((a, b) =>
    compareSpecificity(a.segments, b.segments),
  );
}

/**
 * The fallback Nitro reaches for a request below an owned prefix that no
 * specific route handled: Nitro's router chooses the most specific entry that
 * has a handler for the request method, and this is registered for every
 * method on the least specific entry (`/prefix/**`). Native routes and Strata
 * routes that handle the method are therefore never shadowed.
 */
function createBoundaryHandler(entry: BoundaryEntry): (event: NitroEvent) => Promise<unknown> {
  return async (event) => {
    const method = (event.method ?? event.node?.req?.method ?? "GET").toUpperCase();
    const segments = splitRequestPath(
      event.path ?? event.node?.req?.originalUrl ?? event.node?.req?.url ?? "/",
    );
    const strata = segments
      ? entry.routes.flatMap((candidate) => {
          const params = matchPattern(candidate.segments, segments);

          return params ? [{ ...candidate, params }] : [];
        })
      : [];
    const native = segments
      ? entry.native.filter((candidate) => matchPattern(candidate.segments, segments))
      : [];

    if (strata.length === 0 && native.length === 0) {
      return notFoundResponse();
    }

    // Nitro's router does not backtrack: a request that enters a static branch
    // which cannot complete (`/a/new/x` against `/a/new/y` and `/a/:id/x`)
    // lands here although a Strata route matches it. Serving that route keeps
    // the route table and the response consistent; Nitro never gets here when
    // it would have served a Strata route itself.
    const served =
      strata.find((candidate) => candidate.route.method === method) ??
      (method === "HEAD" && entry.head === "derive"
        ? strata.find((candidate) => candidate.route.method === "GET")
        : undefined);

    if (served) {
      // The matched route handles this request: its parameters, not the fallback's.
      if (event.context) (event.context as { params?: unknown }).params = served.params;

      const result = await served.route.handler(event);

      return method === "HEAD" && served.route.method === "GET" ? headResponse(result) : result;
    }

    const get = strata.find((candidate) => candidate.route.method === "GET");
    const preflight = method === "OPTIONS" && isCorsPreflight(getEventHeaders(event));
    const allowed = new Set<StrataAnalogBoundaryMethod>();

    for (const candidate of strata) allowed.add(candidate.route.method);
    for (const candidate of native) for (const declared of candidate.methods) allowed.add(declared);
    if (get && entry.head === "derive") allowed.add("HEAD");
    if (entry.options === "allow" && !preflight) allowed.add("OPTIONS");

    if (method === "OPTIONS" && entry.options === "allow" && !preflight) {
      return optionsResponse(buildAllow(allowed));
    }

    return methodNotAllowedResponse(buildAllow(allowed));
  };
}
