import type { StrataAnalogQueryValue } from "./types.js";

export function parseQuery(searchParams: URLSearchParams): Record<string, StrataAnalogQueryValue> {
  const query: Record<string, StrataAnalogQueryValue> = {};

  for (const [key, value] of searchParams) {
    const previous = Object.hasOwn(query, key) ? query[key] : undefined;

    if (previous === undefined) {
      setOwn(query, key, value);
    } else if (isStringArray(previous)) {
      setOwn(query, key, [...previous, value]);
    } else {
      setOwn(query, key, [previous, value]);
    }
  }

  return query;
}

export function setOwn<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

export function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function describeValue(value: unknown): string {
  if (value === null || value === undefined) {
    return String(value);
  }

  if (typeof value === "object") {
    const name = (value as { constructor?: { name?: unknown } }).constructor?.name;

    return typeof name === "string" && name ? `an instance of "${name}"` : "an object";
  }

  return `a ${typeof value}`;
}
