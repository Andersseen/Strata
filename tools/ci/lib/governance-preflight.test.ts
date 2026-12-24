import { describe, expect, it } from "vitest";

import { assessGovernance } from "../../governance/lib/preflight.ts";
import type { Answer } from "../../governance/lib/preflight.ts";

const ok = (body: unknown): Answer => ({ status: 200, body });
const configured: Record<string, Answer> = {
  "/rules/branches/main": ok([
    { type: "pull_request", ruleset_id: 1 },
    { type: "non_fast_forward", ruleset_id: 1 },
    { type: "deletion", ruleset_id: 1 },
    {
      type: "required_status_checks",
      ruleset_id: 1,
      parameters: { required_status_checks: [{ context: "Verify" }] },
    },
  ]),
  "/rulesets/1": ok({ bypass_actors: [] }),
  "/environments/npm-publish": ok({
    can_admins_bypass: false,
    protection_rules: [{ type: "required_reviewers" }],
    deployment_branch_policy: { custom_branch_policies: true },
  }),
  "/environments/npm-publish/deployment-branch-policies": ok({
    branch_policies: [{ name: "main" }],
  }),
  "/environments/npm-publish/secrets": ok({ secrets: [] }),
  "/actions/secrets": ok({ secrets: [] }),
  "/private-vulnerability-reporting": ok({ enabled: true }),
};
const assess = async (over: Record<string, Answer> = {}): Promise<Record<string, string>> => {
  const answers = { ...configured, ...over };
  const findings = await assessGovernance((path) =>
    Promise.resolve(answers[path] ?? { status: 404, body: null }),
  );

  return Object.fromEntries(findings.map(({ id, state }) => [id, state]));
};

describe("governance preflight", () => {
  it("verifies a fully configured repository", async () => {
    expect(new Set(Object.values(await assess()))).toEqual(new Set(["VERIFIED"]));
  });

  it("does not count a disabled ruleset, which contributes no effective rule", async () => {
    const states = await assess({ "/rules/branches/main": ok([]) });

    for (const id of [
      "main-pull-request",
      "main-required-verify",
      "main-no-force-push",
      "main-bypass",
    ])
      expect(states[id]).toBe("NOT_CONFIGURED");
  });

  it("separates missing permission and unreadable answers from configuration", async () => {
    const denied = await assess({ "/actions/secrets": { status: 403, body: null } });
    const hidden = await assess({ "/rulesets/1": ok({}) });

    expect(denied["npm-no-token"]).toBe("INSUFFICIENT_PERMISSIONS");
    expect(hidden["main-bypass"]).toBe("UNVERIFIABLE");
  });

  it.each([
    [
      "a missing environment",
      { "/environments/npm-publish": { status: 404, body: null } },
      "npm-environment-reviewers",
    ],
    [
      "a repository-wide npm token",
      { "/actions/secrets": ok({ secrets: [{ name: "NPM_TOKEN" }] }) },
      "npm-no-token",
    ],
    [
      "an npm token in the publication environment",
      { "/environments/npm-publish/secrets": ok({ secrets: [{ name: "NPM_TOKEN" }] }) },
      "npm-no-token",
    ],
    [
      "another deployment branch",
      {
        "/environments/npm-publish/deployment-branch-policies": ok({
          branch_policies: [{ name: "main" }, { name: "dev" }],
        }),
      },
      "npm-environment-main-only",
    ],
    ["a bypass actor", { "/rulesets/1": ok({ bypass_actors: [{}] }) }, "main-bypass"],
    [
      "disabled private reporting",
      { "/private-vulnerability-reporting": ok({ enabled: false }) },
      "private-vulnerability-reporting",
    ],
  ])("reports %s", async (_name, over, id) => {
    expect((await assess(over))[id]).toBe("NOT_CONFIGURED");
  });
});

describe("the environment the preflight inspects", () => {
  it("is the one every credential-bearing job of release.yml runs in", async () => {
    const { readFileSync } = await import("node:fs");
    const { PUBLICATION_ENVIRONMENT } = await import("../../governance/lib/preflight.ts");
    const workflow = readFileSync(
      new URL("../../../.github/workflows/release.yml", import.meta.url),
      "utf8",
    );
    const jobs = workflow
      .slice(workflow.indexOf("\njobs:\n"))
      .split(/\n(?= {2}[\w-]+:\n)/)
      .slice(1);
    const holding = jobs.filter(
      (job) => job.includes("secrets.NPM_TOKEN") || /id-token:\s*write/.test(job),
    );
    const environments = [...workflow.matchAll(/^\s+environment:\s*([\w-]+)\s*$/gm)].map(
      (match) => match[1],
    );

    expect(holding.length).toBeGreaterThan(0);
    for (const job of holding)
      expect(job, job.split("\n")[0]).toMatch(
        new RegExp(`\\n {4}environment: ${PUBLICATION_ENVIRONMENT}\\n`),
      );
    expect(new Set(environments)).toEqual(new Set([PUBLICATION_ENVIRONMENT]));
  });
});
