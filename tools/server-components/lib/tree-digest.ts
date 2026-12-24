import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { listFiles } from "../../analog/lib/scan.ts";

/** One digest over a directory: the sorted relative paths and the bytes of every file. */
export function treeDigest(
  directory: string,
  skip: (file: string) => boolean = () => false,
): string {
  const hash = createHash("sha256");

  for (const file of listFiles(directory)
    .filter((f) => !skip(f))
    .sort()) {
    hash.update(`${file}\0`);
    hash.update(readFileSync(join(directory, file)));
    hash.update("\0");
  }

  return hash.digest("hex");
}
