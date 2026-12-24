// Validates registerControllers()'s arguments and returns a snapshot of them. Internal.
import { parseApiBoundary } from "./api-boundary.js";
import type { BoundaryRequest } from "./api-boundary.js";
import { StrataAnalogConfigurationError } from "./errors.js";
import type { StrataAnalogInputRejectionHandler } from "./input-error.js";
import { describeValue } from "./records.js";
import { DEFAULT_MAX_BODY_BYTES, parseByteLimit } from "./request-body.js";
import type { StrataAnalogRequestObserver } from "./request-observation.js";
import { parsePublicOrigin } from "./request-url.js";
import type {
  ControllerConstructor,
  NitroRouter,
  RegisterControllersOptions,
  StrataAnalogControllerFactory,
  StrataAnalogGuard,
  StrataAnalogInterceptor,
} from "./types.js";

/** Everything one registration call was configured with, validated and detached from the caller. */
export interface RegistrationSettings {
  readonly controllerFactory: StrataAnalogControllerFactory<ControllerConstructor>;
  readonly guards: readonly StrataAnalogGuard[];
  readonly interceptors: readonly StrataAnalogInterceptor[];
  readonly boundary: BoundaryRequest | undefined;
  readonly observer: StrataAnalogRequestObserver | undefined;
  readonly correlate: boolean;
  readonly publicOrigin: string | undefined;
  readonly maxBodyBytes: number;
  readonly onInputRejected: StrataAnalogInputRejectionHandler | undefined;
}

/**
 * Every option name. `satisfies` makes adding an option to the public type
 * without listing it here a compile error.
 */
const KNOWN_OPTIONS = {
  controllerFactory: true,
  publicOrigin: true,
  guards: true,
  interceptors: true,
  apiBoundary: true,
  onRequestSettled: true,
  requestCorrelation: true,
  maxBodyBytes: true,
  onInputRejected: true,
} as const satisfies Record<keyof RegisterControllersOptions, true>;

/**
 * `new controller()`. Only reachable through the first `registerControllers()`
 * overload, whose controllers are typed `ControllerClass`.
 */
const defaultControllerFactory: StrataAnalogControllerFactory<ControllerConstructor> = (
  controller,
): object => Reflect.construct(controller, []) as object;

export function assertRegistrationTargets(router: NitroRouter, controllers: unknown): void {
  if (typeof (router as { add?: unknown } | null | undefined)?.add !== "function") {
    throw new StrataAnalogConfigurationError(
      `registerControllers() received ${describeValue(router)} instead of a router. ` +
        "Pass Nitro's router from a server plugin: registerControllers(nitroApp.router, [...]).",
    );
  }
  if (!Array.isArray(controllers)) {
    throw new StrataAnalogConfigurationError(
      `registerControllers() received ${describeValue(controllers)} instead of an array of ` +
        "controller classes. Pass them as the second argument: registerControllers(router, [UsersController]).",
    );
  }
}

export function parseRegistrationOptions(value: unknown): RegistrationSettings {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new StrataAnalogConfigurationError("registerControllers() options must be an object.");
  }

  // An ignored option is a silently absent guard or limit, so it is an error.
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(KNOWN_OPTIONS, key)) {
      throw new StrataAnalogConfigurationError(
        `Unknown registerControllers() option ${JSON.stringify(key)}. ` +
          `Supported options: ${Object.keys(KNOWN_OPTIONS).join(", ")}.`,
      );
    }
  }

  const options = value as RegisterControllersOptions<ControllerConstructor>;
  const controllerFactory = options.controllerFactory ?? defaultControllerFactory;

  if (typeof controllerFactory !== "function") {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `controllerFactory` must be a function.",
    );
  }

  const guards = functionList<StrataAnalogGuard>(options.guards, "guards");
  const interceptors = functionList<StrataAnalogInterceptor>(options.interceptors, "interceptors");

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

  const inputRejected: unknown = options.onInputRejected;
  if (inputRejected !== undefined && typeof inputRejected !== "function") {
    throw new StrataAnalogConfigurationError(
      "registerControllers() option `onInputRejected` must be a function.",
    );
  }

  const maxBodyBytes =
    options.maxBodyBytes === undefined
      ? DEFAULT_MAX_BODY_BYTES
      : parseByteLimit(options.maxBodyBytes, "registerControllers() option `maxBodyBytes`");
  const publicOrigin = parsePublicOrigin(options.publicOrigin);
  const boundary =
    options.apiBoundary === undefined ? undefined : parseApiBoundary(options.apiBoundary);

  return {
    controllerFactory,
    guards,
    interceptors,
    boundary,
    observer: observer as StrataAnalogRequestObserver | undefined,
    correlate: correlation === true,
    publicOrigin,
    maxBodyBytes,
    onInputRejected: inputRejected as StrataAnalogInputRejectionHandler | undefined,
  };
}

function functionList<T>(value: unknown, option: string): readonly T[] {
  const list: unknown = value === undefined ? [] : value;
  if (!Array.isArray(list) || !list.every((item) => typeof item === "function")) {
    throw new StrataAnalogConfigurationError(
      `registerControllers() option \`${option}\` must be an array of functions.`,
    );
  }
  return Object.freeze(list.slice() as T[]);
}
