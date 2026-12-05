/**
 * Turns a wrongly invoked decorator into an error that says what to change.
 * Without these checks a legacy (`experimentalDecorators`) build fails with
 * an unrelated message, and `@Get` without parentheses silently replaces the
 * method.
 */

const SETUP =
  "Strata uses standard TypeScript decorators: remove `experimentalDecorators` (and " +
  "`emitDecoratorMetadata`) from the tsconfig that compiles this server file, and check that " +
  "your bundler's transform of it is not set to legacy decorators.";

/**
 * Validates the decorator factory's argument. `@Get` written without `()`
 * passes the decorated member itself as the "path".
 */
export function assertPathArgument(path: unknown, decorator: string): void {
  if (path === undefined || typeof path === "string") return;

  throw new TypeError(
    `@${decorator}() expects an optional string path. If you wrote "@${decorator}" without ` +
      `parentheses, write "@${decorator}()".`,
  );
}

/** Validates the arguments the compiled code actually passed to a decorator. */
export function assertStandardDecorator(
  decorator: string,
  kind: "class" | "method",
  target: unknown,
  context: unknown,
): void {
  if (context === null || typeof context !== "object" || !("kind" in context)) {
    // Legacy decorators pass (constructor) for classes and
    // (prototype, name, descriptor) for members.
    const on = describeLegacyTarget(target, context);

    throw new TypeError(
      `@${decorator}()${on} was invoked as a legacy (experimental) decorator. ${SETUP}`,
    );
  }

  const decorated = context as {
    readonly kind: unknown;
    readonly name?: string | symbol;
    metadata?: unknown;
  };
  const name =
    decorated.name === undefined ? "an anonymous class" : `"${decorated.name.toString()}"`;

  if (decorated.kind !== kind) {
    throw new TypeError(
      `@${decorator}() decorates a ${kind}, but was applied to the ${String(decorated.kind)} ${name}.`,
    );
  }

  if (decorated.metadata === null || typeof decorated.metadata !== "object") {
    throw new TypeError(
      `@${decorator}() on ${name} received no decorator metadata. Compile with TypeScript 5.9 or ` +
        "newer, or a transform that implements the decorator metadata proposal " +
        '(and include "esnext.decorators" in `lib`).',
    );
  }
}

function describeLegacyTarget(target: unknown, member: unknown): string {
  const owner =
    typeof target === "function"
      ? target.name
      : (target as { constructor?: { name?: string } } | null | undefined)?.constructor?.name;

  if (!owner) return "";

  return typeof member === "string" ? ` on "${owner}.${member}"` : ` on "${owner}"`;
}
