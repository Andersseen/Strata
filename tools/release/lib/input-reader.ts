import { execFileSync } from "node:child_process";

import type { InputReader } from "./build-inputs.ts";

/** Reads build inputs from commits with git plumbing; an unknown commit or file is null. */
export function createInputReader(cwd: string): InputReader {
  const git = (args: readonly string[]): string | null => {
    try {
      return execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return null;
    }
  };

  return {
    list: (ref, paths) =>
      git(["ls-tree", "-r", ref, "--", ...paths])
        ?.split("\n")
        .filter(Boolean)
        .map((line) => {
          const [meta, path] = line.split("\t") as [string, string];

          return { path, blob: meta.split(" ")[2]! };
        }) ?? null,
    read: (ref, path) => git(["show", `${ref}:${path}`]),
  };
}
