/**
 * Thrown during {@link registerControllers} when a controller is misconfigured
 * — e.g. missing `@Controller()`, a route pointing at a non-callable
 * handler, or a duplicate Strata route registration (the same HTTP method and
 * final path registered twice by Strata on one router). Registration fails
 * fast, before the router is touched, so these mistakes surface at server
 * bootstrap instead of on the first matching request.
 *
 * The one request-time case is a `controllerFactory` that returns something
 * other than an instance of the controller class: that can only be detected
 * once the factory runs.
 *
 * This is intentionally a single, simple error type. It is deliberately not
 * shared with `@strata-sc/h3`: the two adapters are siblings, and a common Strata
 * error hierarchy is out of scope for this iteration.
 */
export class StrataAnalogConfigurationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StrataAnalogConfigurationError";
  }
}
