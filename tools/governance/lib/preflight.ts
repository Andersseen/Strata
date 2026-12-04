/**
 * Read-only assessment of the repository settings the release trust boundary needs
 * (docs/REPOSITORY.md#release-governance). A committed policy is not evidence: every item is decided
 * from what GitHub answers, and an answer this token may not read is never reported as configured.
 */

export type GovernanceState =
  "VERIFIED" | "UNVERIFIABLE" | "NOT_CONFIGURED" | "INSUFFICIENT_PERMISSIONS";

export interface Answer {
  readonly status: number;
  readonly body: unknown;
}

/** GET only. */
export type Get = (path: string) => Promise<Answer>;

export interface Finding {
  readonly id: string;
  readonly state: GovernanceState;
  readonly detail: string;
}

const REQUIRED_CHECK = "Verify";
export const PUBLICATION_ENVIRONMENT = "npm-publish";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const finding = (id: string, state: GovernanceState, detail: string): Finding => ({
  id,
  state,
  detail,
});

function unreadable(id: string, answer: Answer): Finding | null {
  if (answer.status === 200) return null;
  if (answer.status === 401 || answer.status === 403) {
    return finding(id, "INSUFFICIENT_PERMISSIONS", `GitHub answered ${answer.status}`);
  }

  return finding(id, "UNVERIFIABLE", `GitHub answered ${answer.status}`);
}

async function branchRules(get: Get): Promise<Finding[]> {
  const ids = [
    "main-pull-request",
    "main-required-verify",
    "main-no-force-push",
    "main-no-deletion",
    "main-bypass",
  ];
  // The effective rules of active rulesets; a disabled ruleset contributes nothing here.
  const answer = await get("/rules/branches/main");
  const failed = ids.map((id) => unreadable(id, answer));

  if (failed[0]) return failed as Finding[];

  const rules = records(answer.body);
  const has = (type: string): boolean => rules.some((rule) => rule["type"] === type);
  const rule = (id: string, ok: boolean, detail: string): Finding =>
    finding(id, ok ? "VERIFIED" : "NOT_CONFIGURED", detail);
  const checks = rules
    .filter((entry) => entry["type"] === "required_status_checks")
    .flatMap((entry) =>
      records(isRecord(entry["parameters"]) ? entry["parameters"]["required_status_checks"] : []),
    )
    .map((check) => String(check["context"]));
  const results = [
    rule("main-pull-request", has("pull_request"), "pull request rule"),
    rule(
      "main-required-verify",
      checks.includes(REQUIRED_CHECK),
      `required checks: ${checks.join(", ") || "none"} (need ${REQUIRED_CHECK})`,
    ),
    rule("main-no-force-push", has("non_fast_forward"), "non-fast-forward rule"),
    rule("main-no-deletion", has("deletion"), "deletion rule"),
  ];
  const rulesets = [...new Set(rules.map((entry) => entry["ruleset_id"]).filter(Boolean))];

  if (rulesets.length === 0) {
    return [...results, finding("main-bypass", "NOT_CONFIGURED", "no active ruleset on main")];
  }

  const actors: unknown[] = [];

  for (const id of rulesets) {
    const detail = await get(`/rulesets/${String(id)}`);
    const problem = unreadable("main-bypass", detail);

    if (problem) return [...results, problem];
    if (!isRecord(detail.body) || !Array.isArray(detail.body["bypass_actors"])) {
      return [
        ...results,
        finding("main-bypass", "UNVERIFIABLE", "bypass actors are only shown to administrators"),
      ];
    }
    actors.push(...(detail.body["bypass_actors"] as unknown[]));
  }

  return [...results, rule("main-bypass", actors.length === 0, `${actors.length} bypass actor(s)`)];
}

async function publicationEnvironment(get: Get): Promise<Finding[]> {
  const path = `/environments/${PUBLICATION_ENVIRONMENT}`;
  const answer = await get(path);
  const ids = ["npm-environment-reviewers", "npm-environment-main-only", "npm-environment-bypass"];

  if (answer.status === 404) {
    return ids.map((id) =>
      finding(id, "NOT_CONFIGURED", `environment ${PUBLICATION_ENVIRONMENT} does not exist`),
    );
  }
  const failed = ids.map((id) => unreadable(id, answer));

  if (failed[0] || !isRecord(answer.body)) {
    return failed[0]
      ? (failed as Finding[])
      : ids.map((id) => finding(id, "UNVERIFIABLE", "unrecognized environment"));
  }

  const reviewers = records(answer.body["protection_rules"]).filter(
    (rule) => rule["type"] === "required_reviewers",
  );
  const policy = answer.body["deployment_branch_policy"];
  let mainOnly = finding("npm-environment-main-only", "NOT_CONFIGURED", "any branch may deploy");

  if (isRecord(policy) && policy["custom_branch_policies"] === true) {
    const branches = await get(`${path}/deployment-branch-policies`);
    const problem = unreadable("npm-environment-main-only", branches);
    const names = isRecord(branches.body)
      ? records(branches.body["branch_policies"]).map((entry) => String(entry["name"]))
      : [];

    mainOnly =
      problem ??
      finding(
        "npm-environment-main-only",
        names.length === 1 && names[0] === "main" ? "VERIFIED" : "NOT_CONFIGURED",
        `deployment branches: ${names.join(", ") || "none"}`,
      );
  }

  return [
    finding(
      "npm-environment-reviewers",
      reviewers.length > 0 ? "VERIFIED" : "NOT_CONFIGURED",
      reviewers.length > 0 ? "required reviewers set" : "no required reviewer",
    ),
    mainOnly,
    finding(
      "npm-environment-bypass",
      answer.body["can_admins_bypass"] === false ? "VERIFIED" : "NOT_CONFIGURED",
      `administrators can bypass: ${String(answer.body["can_admins_bypass"])}`,
    ),
  ];
}

async function npmToken(get: Get): Promise<Finding[]> {
  const scoped = await get(`/environments/${PUBLICATION_ENVIRONMENT}/secrets`);
  const repository = await get("/actions/secrets");
  const names = (answer: Answer): string[] =>
    isRecord(answer.body)
      ? records(answer.body["secrets"]).map((secret) => String(secret["name"]))
      : [];
  const id = "npm-token-scope";

  if (repository.status !== 200) return [unreadable(id, repository)!];
  if (names(repository).includes("NPM_TOKEN")) {
    return [finding(id, "NOT_CONFIGURED", "NPM_TOKEN is a repository secret: every job can ask")];
  }
  if (scoped.status !== 200) return [unreadable(id, scoped)!];

  return [
    names(scoped).includes("NPM_TOKEN")
      ? finding(id, "VERIFIED", "NPM_TOKEN is scoped to the publication environment")
      : finding(id, "UNVERIFIABLE", "no NPM_TOKEN secret is visible (trusted publishing?)"),
  ];
}

async function privateReporting(get: Get): Promise<Finding[]> {
  const id = "private-vulnerability-reporting";
  const answer = await get("/private-vulnerability-reporting");

  return [
    unreadable(id, answer) ??
      finding(
        id,
        isRecord(answer.body) && answer.body["enabled"] === true ? "VERIFIED" : "NOT_CONFIGURED",
        `enabled: ${String(isRecord(answer.body) && answer.body["enabled"])}`,
      ),
  ];
}

export async function assessGovernance(get: Get): Promise<Finding[]> {
  const groups = await Promise.all([
    branchRules(get),
    publicationEnvironment(get),
    npmToken(get),
    privateReporting(get),
  ]);

  return groups.flat();
}
