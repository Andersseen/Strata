import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import type { PackageContent } from "./artifact-equivalence.ts";

export const sha512 = (bytes: Buffer): string =>
  `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

/** Extracts into a fresh directory with the system tar and reads every regular file. */
export function readTarball(path: string): PackageContent {
  const dir = mkdtempSync(join(tmpdir(), "strata-tarball-"));

  try {
    execFileSync("tar", ["-xzf", path, "-C", dir], { stdio: "pipe" });
    const root = join(dir, "package");
    const files = new Map<string, Buffer>();
    const walk = (current: string): void => {
      for (const name of readdirSync(current)) {
        const child = join(current, name);
        const stat = statSync(child);

        if (stat.isDirectory()) walk(child);
        else files.set(relative(root, child), readFileSync(child));
      }
    };

    walk(root);

    return files;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
