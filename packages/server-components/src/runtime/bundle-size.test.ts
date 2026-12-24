import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { build } from "vite";
import type { Rollup } from "vite";
import { expect, it } from "vitest";

/**
 * The whole browser entry, minified and gzipped, without Angular. An application downloads less: its
 * build drops what it does not use. 6.8 KiB when the limit was set.
 */
const LIMIT_BYTES = 7.5 * 1024;

it("the browser runtime stays under its size limit", async () => {
  const result = (await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      minify: true,
      lib: {
        entry: fileURLToPath(new URL("../../dist/fesm2022/index.js", import.meta.url)),
        formats: ["es"],
      },
      rollupOptions: { external: [/^@angular\//, "rxjs", "tslib"] },
    },
  })) as Rollup.RollupOutput[];
  const code = result.flatMap(({ output }) =>
    output.map((file) => (file.type === "chunk" ? file.code : "")),
  );
  const bytes = gzipSync(code.join("\n")).byteLength;

  expect(bytes).toBeGreaterThan(0);
  expect(bytes, `${bytes} bytes gzipped`).toBeLessThanOrEqual(LIMIT_BYTES);
});
