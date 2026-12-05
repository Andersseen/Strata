// What Strata remembers per router. Internal.
import type { HttpMethod } from "@strata-sc/core";

import type { BoundaryRequest, NativeEntry, Segment } from "./api-boundary.js";
import type { NitroEvent } from "./nitro-event.js";
import type { NitroRouter, RouterMethod } from "./types.js";

/**
 * Strata's HTTP method names → the lowercase names Nitro's router expects.
 * `satisfies Record<HttpMethod, …>` makes this a compile error, not a silent
 * mis-registration, the day `@strata-sc/core` adds a method.
 */
export const ROUTER_METHOD = {
  GET: "get",
  POST: "post",
  PUT: "put",
  PATCH: "patch",
  DELETE: "delete",
} as const satisfies Record<HttpMethod, Lowercase<HttpMethod>>;

/**
 * Nitro's H3 v1 router registers a handler for every method when none is
 * given, and its runtime accepts `"all"` for it; its public `add()` type just
 * does not list it. The boundary fallback needs that, and nothing else does.
 */
export const ALL_METHODS = "all" as unknown as RouterMethod;

/** Route identity on one router: HTTP method + final path, e.g. `GET /api/users`. */
export type RouteKey = `${HttpMethod} ${string}`;

/** A validated route, ready to be added to the router. */
export interface PlannedRoute {
  readonly key: RouteKey;
  /** `Controller.handler`, for diagnostics. */
  readonly owner: string;
  readonly path: string;
  readonly httpMethod: HttpMethod;
  readonly method: RouterMethod;
  readonly handler: (event: NitroEvent) => unknown;
}

/** A route Strata registered on a router, as the boundary needs to see it. */
export interface RegisteredRoute {
  readonly owner: string;
  readonly path: string;
  readonly method: HttpMethod;
  readonly handler: (event: NitroEvent) => unknown;
}

/** An owned prefix on one router, with the policy it was declared under. */
export interface BoundaryEntry {
  readonly prefix: string;
  readonly head: "derive" | "off";
  readonly options: "allow" | "off";
  /** Strata routes below the prefix, most specific first. Grows with later batches. */
  routes: BoundaryRoute[];
  /** Declared native routes below the prefix. */
  native: NativeEntry[];
}

export interface BoundaryRoute {
  readonly route: RegisteredRoute;
  readonly segments: readonly Segment[];
}

/**
 * Everything Strata knows about one router: the routes it registered
 * (route key → route) and the API prefixes it owns. Scoped to the router by a
 * `WeakMap`, never retained past it and never attached to it: routes added by
 * Nitro, Analog or anyone else are not visible here, and nothing is shared
 * between routers or server lifetimes.
 */
export interface RouterState {
  readonly routes: Map<RouteKey, RegisteredRoute>;
  readonly boundaries: Map<string, BoundaryEntry>;
}

export const routerStates = new WeakMap<NitroRouter, RouterState>();

/** The outcome of validating a boundary request against a router's state. */
export interface BoundaryPlan {
  /** Prefixes this call introduces; already-owned prefixes only gain routes. */
  readonly newPrefixes: readonly string[];
  /** The call's `apiBoundary`; absent when a later call only adds routes to owned prefixes. */
  readonly request: BoundaryRequest | undefined;
}
