import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

/**
 * An unrelated server must never satisfy a browser suite. Each case starts one
 * that answers HTTP 200 and runs the real Playwright config against it.
 */
const wwwDir = fileURLToPath(new URL("../../../apps/www", import.meta.url));

let server: Server | undefined;

async function unrelatedServer(): Promise<number> {
  server = createServer((_request, response) => {
    response.setHeader("content-type", "text/html");
    response.end("<!doctype html><title>Some other app</title>");
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));

  return (server.address() as AddressInfo).port;
}

function playwright(env: Record<string, string>): Promise<{ code: number | null; output: string }> {
  const clean = { ...process.env, CI: "", FORCE_COLOR: "0", ...env };
  const child = spawn("pnpm", ["exec", "playwright", "test", "--reporter=line"], {
    cwd: wwwDir,
    env: clean,
  });
  let output = "";

  child.stdout.on("data", (chunk) => (output += String(chunk)));
  child.stderr.on("data", (chunk) => (output += String(chunk)));

  return new Promise((resolve) => child.on("close", (code) => resolve({ code, output })));
}

afterEach(() => {
  server?.close();
  server = undefined;
});

describe("browser test server ownership", () => {
  it("does not reuse a server already listening on the suite's port", async () => {
    const port = await unrelatedServer();
    const result = await playwright({ STRATA_WWW_TEST_PORT: String(port) });

    expect(result.code).not.toBe(0);
    expect(result.output).toContain("is already used");
  }, 60_000);

  it("refuses an external base URL that serves a different application", async () => {
    const port = await unrelatedServer();
    const result = await playwright({ STRATA_WWW_BASE_URL: `http://127.0.0.1:${port}` });

    expect(result.code).not.toBe(0);
    expect(result.output).toContain('is not the "www" application');
  }, 60_000);
});
