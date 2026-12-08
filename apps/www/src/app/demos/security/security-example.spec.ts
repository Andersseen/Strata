// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  SECURITY_CANARY,
  SECURITY_DIAGNOSTIC,
  SECURITY_FILES,
  SECURITY_FIXED_FILES,
} from "./security-example";

/**
 * /demos/security publishes a diagnostic. These tests produce it: a production browser build of
 * the example the page shows, with the plugin this site uses. The temporary project lives under
 * this app so the package resolves as it does for the site.
 */
const projects: string[] = [];

function project(files: Readonly<Record<string, string>>): string {
  const cache = join(import.meta.dirname, "../../../../node_modules/.cache");

  mkdirSync(cache, { recursive: true });

  const root = mkdtempSync(join(cache, "security-example-"));

  projects.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

/**
 * Runs in a child process, as a build does: Vite's native bundler rejects options created inside
 * Vitest's module realm. Prints one JSON line: the emitted code, or the failure message.
 */
const BUILD_SCRIPT = `import { join } from "node:path";
import { strataServerComponents } from "@strata-sc/server-components/vite";
import { build } from "vite";

const root = import.meta.dirname;

try {
  const result = await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [strataServerComponents({ root, sourceDir: "src/app", generatedDir: "src/generated" })],
    build: { write: false, minify: false, rollupOptions: { input: join(root, "src/main.ts") } },
  });
  const code = [result]
    .flat()
    .flatMap((output) => output.output ?? [])
    .map((file) => (file.type === "chunk" ? file.code : String(file.source)))
    .join("\\n");

  console.log(JSON.stringify({ code }));
} catch (error) {
  console.log(JSON.stringify({ failure: String(error?.message ?? error) }));
}
`;

function browserBuild(root: string): { readonly code?: string; readonly failure?: string } {
  writeFileSync(join(root, "build.mjs"), BUILD_SCRIPT);

  const output = execFileSync(process.execPath, [join(root, "build.mjs")], { encoding: "utf8" });

  return JSON.parse(output.trim().split("\n").at(-1) ?? "{}") as {
    code?: string;
    failure?: string;
  };
}

afterAll(() => {
  for (const root of projects) rmSync(root, { recursive: true, force: true });
});

describe("the security demonstration's example", () => {
  it("is refused by a production browser build with the published diagnostic", () => {
    const { code, failure } = browserBuild(project(SECURITY_FILES));

    expect(code).toBeUndefined();
    expect(failure).toContain(SECURITY_DIAGNOSTIC);
    // A diagnostic names files inside the project, never where the project lives.
    expect(failure?.split("\n    at ")[0]).not.toContain(dirname(import.meta.dirname));
  }, 60_000);

  it("builds once the browser code receives data, and the canary stays out of the output", () => {
    const { code, failure } = browserBuild(project(SECURITY_FIXED_FILES));

    expect(failure).toBeUndefined();
    expect(code).toContain("120");
    expect(code).not.toContain(SECURITY_CANARY);
    expect(code).not.toContain("invoiceTotals");
  }, 60_000);

  it("can see the canary: without the assertion the same import ships it", () => {
    // The control. If this build did not contain the canary, the scan above would prove nothing.
    // The canary is read at runtime here so the bundler cannot fold it into a number.
    const unmarked = {
      ...SECURITY_FILES,
      "src/app/billing.repository.ts": SECURITY_FILES["src/app/billing.repository.ts"]
        .replace('import "@strata-sc/server-components/server-only";\n', "")
        .replace(
          "return [120, 80, 45];",
          "return [120, 80, BILLING_CANARY.charCodeAt(Date.now() % 5)];",
        ),
    };
    const { code, failure } = browserBuild(project(unmarked));

    expect(failure).toBeUndefined();
    expect(code).toContain(SECURITY_CANARY);
  }, 60_000);
});
