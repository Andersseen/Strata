import type { StandardSchemaV1 } from "@standard-schema/spec";

import { StrataAnalogConfigurationError } from "./errors.js";
import { StrataAnalogInputError } from "./input-error.js";

export async function validateSchema<Schema extends StandardSchemaV1>(
  schema: Schema,
  value: unknown,
  source: StrataAnalogInputError["source"],
): Promise<StandardSchemaV1.InferOutput<Schema>> {
  const schemaValue: unknown = schema;
  let standard: object;
  let validate: (...args: unknown[]) => unknown;
  try {
    const metadata =
      schemaValue !== null && typeof schemaValue === "object"
        ? (Reflect.get(schemaValue, "~standard") as unknown)
        : undefined;
    if (
      metadata === null ||
      typeof metadata !== "object" ||
      Reflect.get(metadata, "version") !== 1 ||
      typeof Reflect.get(metadata, "vendor") !== "string" ||
      typeof Reflect.get(metadata, "validate") !== "function"
    ) {
      throw new StrataAnalogConfigurationError(
        "A validation schema must implement Standard Schema v1.",
      );
    }
    standard = metadata;
    validate = Reflect.get(metadata, "validate") as (...args: unknown[]) => unknown;
  } catch (error) {
    if (error instanceof StrataAnalogConfigurationError) throw error;
    throw new StrataAnalogConfigurationError(
      "Reading Standard Schema metadata threw; schemas must expose readable v1 metadata.",
    );
  }
  const result: unknown = await Reflect.apply(validate, standard, [value]);
  if (result === null || typeof result !== "object") {
    throw new StrataAnalogConfigurationError(
      "A Standard Schema validator returned a malformed result.",
    );
  }
  let issues: unknown;
  let hasValue: boolean;
  let output: unknown;
  try {
    issues = Reflect.get(result, "issues") as unknown;
    hasValue = Reflect.has(result, "value");
    output = Reflect.get(result, "value");
    if (
      issues &&
      (!Array.isArray(issues) ||
        issues.some(
          (issue: unknown) =>
            issue === null ||
            typeof issue !== "object" ||
            typeof Reflect.get(issue, "message") !== "string",
        ))
    ) {
      throw new StrataAnalogConfigurationError(
        "A Standard Schema validator returned malformed issues.",
      );
    }
  } catch (error) {
    if (error instanceof StrataAnalogConfigurationError) throw error;
    throw new StrataAnalogConfigurationError(
      "Reading a Standard Schema result threw; validation results must be readable.",
    );
  }
  if (issues) throw new StrataAnalogInputError(source, 400);
  if (!hasValue) {
    throw new StrataAnalogConfigurationError(
      "A Standard Schema validator returned a malformed result.",
    );
  }
  return output;
}
