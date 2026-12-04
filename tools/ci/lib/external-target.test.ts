import { describe, expect, it } from "vitest";

import { externalTargetProblems } from "../../ga/lib/external-target.ts";

const check = (origin: string, approved: string | null = null): string[] =>
  externalTargetProblems({ version: "1", origin, buildId: "b" }, "1", approved);

describe("external persistent Node target", () => {
  it("accepts a public https origin", () => {
    expect(check("https://node.example")).toEqual([]);
  });

  it.each([
    "https://10.0.0.4",
    "https://192.168.1.2",
    "https://172.20.0.1",
    "https://169.254.169.254",
  ])("rejects the private address %s", (origin) => {
    expect(check(origin).join()).toMatch(/private address/);
  });

  it("requires the approved origin once one is code-defined", () => {
    expect(check("https://other.example", "https://node.example").join()).toMatch(/approved/);
  });
});
