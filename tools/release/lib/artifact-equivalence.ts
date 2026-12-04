/**
 * Compares what a proposed tarball would install with the qualified RC tarball. Only versioning is
 * allowed to differ: the package version, the internal `@strata-sc/*` pins, CHANGELOG.md, and the one
 * generated version string of `@strata-sc/core` (`STRATA_VERSION`). Nothing else is normalized. An
 * Angular partial-compilation version stamp that moved is a real difference: the consumer's linker
 * reads it, and it means another compiler produced the code. A difference needs a new qualified RC.
 */

/** Tarball contents: path relative to the package root -> bytes. */
export type PackageContent = ReadonlyMap<string, Buffer>;

/** The only file where a build writes the package's own version. */
export const GENERATED_VERSION_FILES: Readonly<Record<string, readonly string[]>> = {
  "@strata-sc/core": ["dist/index.js"],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

interface Versions {
  readonly name: string;
  readonly qualified: string;
  readonly proposed: string;
}

function manifestDifferences(qualified: Buffer, proposed: Buffer, versions: Versions): string[] {
  const parse = (bytes: Buffer, version: string): string => {
    const manifest = JSON.parse(bytes.toString("utf8")) as Record<string, unknown>;

    if (manifest["name"] !== versions.name) throw new Error(`name is ${String(manifest["name"])}`);
    if (manifest["version"] !== version) {
      throw new Error(`version is ${String(manifest["version"])}, expected ${version}`);
    }
    delete manifest["version"];
    for (const field of ["dependencies", "devDependencies", "peerDependencies"]) {
      const dependencies = manifest[field];

      if (!isRecord(dependencies)) continue;
      for (const [name, range] of Object.entries(dependencies)) {
        if (!name.startsWith("@strata-sc/")) continue;
        if (range !== version) throw new Error(`${name} is pinned at ${String(range)}`);
        dependencies[name] = "<aligned>";
      }
    }

    return JSON.stringify(manifest);
  };

  try {
    return parse(qualified, versions.qualified) === parse(proposed, versions.proposed)
      ? []
      : [`${versions.name}: package.json differs beyond the version and internal pins`];
  } catch (error) {
    return [
      `${versions.name}: package.json ${error instanceof Error ? error.message : "unreadable"}`,
    ];
  }
}

const NG_STAMP = /(ɵɵngDeclare\w+\(\{\s*minVersion:\s*"[^"]+",\s*version:\s*)"[^"]+"/g;

export function compareContents(
  qualified: PackageContent,
  proposed: PackageContent,
  versions: Versions,
): string[] {
  const { name } = versions;
  const problems: string[] = [];
  const paths = new Set([...qualified.keys(), ...proposed.keys()]);

  if (!qualified.has("package.json"))
    problems.push(`${name}: the qualified tarball has no manifest`);
  for (const path of [...paths].sort()) {
    if (path === "CHANGELOG.md") continue;
    const before = qualified.get(path);
    const after = proposed.get(path);

    if (!before || !after) {
      problems.push(`${name}: ${path} is only in the ${before ? "qualified" : "proposed"} tarball`);
    } else if (path === "package.json") {
      problems.push(...manifestDifferences(before, after, versions));
    } else if (!before.equals(after)) {
      if (GENERATED_VERSION_FILES[name]?.includes(path)) {
        const expected = before
          .toString("utf8")
          .replaceAll(`"${versions.qualified}"`, `"${versions.proposed}"`)
          .replaceAll(`\`${versions.qualified}\``, `\`${versions.proposed}\``);

        if (expected === after.toString("utf8")) continue;
      }
      const stampOnly =
        before.toString("utf8").replace(NG_STAMP, "$1") ===
        after.toString("utf8").replace(NG_STAMP, "$1");

      problems.push(
        `${name}: ${path} differs${stampOnly ? " (Angular compiler version stamp: another compiler built it)" : ""}`,
      );
    }
  }

  return problems;
}
