import { describe, expect, it } from "vitest";

import { createGaHostedReader, createServiceReader } from "./ga-sources.ts";

describe("GitHub deployment reader", () => {
  it("takes identity, timestamp and statuses from GitHub's own record", async () => {
    const reader = createGaHostedReader(undefined, ((url: string) =>
      Promise.resolve(
        Response.json(
          url.includes("/statuses")
            ? [
                {
                  state: "success",
                  environment_url: "https://forge.example",
                  created_at: "2026-11-21T10:05:00Z",
                },
              ]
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
      statuses: [
        {
          state: "success",
          environmentUrl: "https://forge.example",
          createdAt: "2026-11-21T10:05:00Z",
        },
      ],
    });
  });
});

describe("service identity reader", () => {
  const answer = (body: string) => (() => Promise.resolve(new Response(body))) as typeof fetch;

  it("reads only a bare https origin, with redirects refused and a size limit", async () => {
    let seen: { url: string; init: RequestInit | undefined } | undefined;
    const reader = createServiceReader(((url: URL, init?: RequestInit) => {
      seen = { url: url.href, init };

      return Promise.resolve(Response.json({ ready: true }));
    }) as typeof fetch);

    await expect(reader.identity("https://forge.example")).resolves.toEqual({ ready: true });
    expect(seen?.url).toBe("https://forge.example/__strata/identity");
    expect(seen?.init?.redirect).toBe("error");
    for (const origin of [
      "http://forge.example",
      "https://forge.example/path",
      "https://u@x.example",
    ]) {
      await expect(reader.identity(origin)).rejects.toThrow(/bare https origin/);
    }
    await expect(
      createServiceReader(answer("x".repeat(70_000))).identity("https://forge.example"),
    ).rejects.toThrow(/oversized/);
  });
});
