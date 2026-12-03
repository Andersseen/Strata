import { describe, expect, it } from "vitest";

import { createGaHostedReader } from "./ga-sources.ts";

describe("GitHub deployment reader", () => {
  it("takes identity, timestamp and statuses from GitHub's own record", async () => {
    const reader = createGaHostedReader(undefined, ((url: string) =>
      Promise.resolve(
        Response.json(
          url.includes("/statuses")
            ? [{ state: "success", environment_url: "https://forge.example" }]
            : {
                id: 7,
                sha: "abc",
                environment: "production-editorial",
                created_at: "2026-11-21T10:00:00Z",
                repository_url: "https://api.github.com/repos/Andersseen/ForgeCMS",
              },
        ),
      )) as typeof fetch);

    await expect(reader.deployment("Andersseen/ForgeCMS", 7)).resolves.toEqual({
      repository: "Andersseen/ForgeCMS",
      id: 7,
      createdAt: "2026-11-21T10:00:00Z",
      sha: "abc",
      environment: "production-editorial",
      statuses: [{ state: "success", environmentUrl: "https://forge.example" }],
    });
  });
});
