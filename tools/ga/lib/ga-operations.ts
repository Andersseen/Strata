import type { DeploymentDetail, GaHostedReader, ServiceReader } from "./ga-sources.ts";

/**
 * Operational evidence (docs/specs/005-general-availability-readiness.md, "Operational evidence"):
 * what is deployed, what actually served, and what was observed. A GitHub deployment record alone
 * identifies no running service, and a historical success is not a current one; the two are decided
 * separately here. The ledger and the records never supply a target URL: origins are code-defined.
 */

export const EVIDENCE_DIR = "docs/evidence/";
/** The longest silence between two probes an observation may declare acceptable. */
export const MAX_PROBE_GAP_MINUTES = 24 * 60;
/** The share of the window that may be unavailable, whatever the declared objective says. */
export const MAX_UNAVAILABLE_SHARE = 0.01;

const SHA = /^[0-9a-f]{40}$/;
const MINUTE = 60_000;
const DAY = 86_400_000;
const HISTORY_PAGE = 100;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const instant = (value: unknown): number =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(value)
    ? Date.parse(value)
    : Number.NaN;
const text = (value: unknown): value is string => typeof value === "string" && value !== "";

function shape(value: unknown, keys: readonly string[], label: string): string[] {
  if (!isRecord(value)) return [`${label} is not an object`];
  const extra = Object.keys(value).filter((key) => !keys.includes(key));
  const missing = keys.filter((key) => !(key in value));

  return [
    ...(extra.length > 0 ? [`${label} has unknown fields: ${extra.join(", ")}`] : []),
    ...(missing.length > 0 ? [`${label} lacks ${missing.join(", ")}`] : []),
  ];
}

// ---------------------------------------------------------------------------
// Deployments

/** The first time GitHub recorded the deployment as successful, or NaN when it never was. */
export const activatedAt = (deployment: DeploymentDetail): number =>
  Math.min(
    ...deployment.statuses
      .filter(({ state }) => state === "success")
      .map(({ createdAt }) => Date.parse(createdAt)),
    Number.POSITIVE_INFINITY,
  );
const activated = (deployment: DeploymentDetail): boolean =>
  Number.isFinite(activatedAt(deployment));

export interface Target {
  readonly repository: string;
  readonly environment: string;
  /** Code-defined; null until the maintainer approves one, and then nothing can verify. */
  readonly origin: string | null;
}

/** Repository, environment, origin and a recorded successful activation. Says nothing about "now". */
export function targetProblems(
  deployment: DeploymentDetail,
  url: string,
  target: Target,
): string[] {
  const label = `deployment ${deployment.id}`;
  const problems: string[] = [];

  if (target.origin === null) {
    return [`no approved origin is code-defined for ${target.repository}: nothing can be verified`];
  }
  if (url !== target.origin)
    problems.push(`the ledger URL ${url} is not the approved ${target.origin}`);
  if (deployment.repository !== target.repository) {
    problems.push(
      `${label} belongs to ${deployment.repository || "no repository"}, not ${target.repository}`,
    );
  }
  if (deployment.environment !== target.environment) {
    problems.push(`${label} is to ${deployment.environment}, not ${target.environment}`);
  }
  if (!activated(deployment)) problems.push(`${label} was never activated successfully`);
  if (deployment.statuses.some(({ state }) => state === "failure" || state === "error")) {
    problems.push(`${label} has a failed status`);
  }
  for (const { state, environmentUrl } of deployment.statuses) {
    if (state === "success" && environmentUrl !== target.origin) {
      problems.push(`${label} serves ${environmentUrl || "no URL"}, not ${target.origin}`);
    }
  }

  return problems;
}

export interface Candidate {
  readonly rc: string;
  readonly packages: Readonly<Record<string, unknown>>;
}

/** What the approved origin reports about itself right now. */
export async function serviceProblems(
  origin: string,
  expected: { readonly repository: string; readonly revision: string; readonly buildId: string },
  candidate: Candidate,
  service: ServiceReader,
): Promise<string[]> {
  const identity = await service.identity(origin);
  const problems: string[] = [];

  if (!isRecord(identity)) return [`${origin} serves no service identity`];
  for (const key of ["repository", "revision", "buildId"] as const) {
    if (identity[key] !== expected[key]) {
      problems.push(
        `the running service reports ${key} ${String(identity[key])}, not ${expected[key]}`,
      );
    }
  }
  const strata = isRecord(identity["strata"]) ? identity["strata"] : {};
  const installed = Object.keys(strata);

  if (installed.length === 0) problems.push("the running service reports no Strata package");
  for (const name of installed) {
    if (!(name in candidate.packages) || strata[name] !== candidate.rc) {
      problems.push(
        `the running service reports ${name}@${String(strata[name])}, not the candidate`,
      );
    }
  }
  if (identity["ready"] !== true) problems.push("the running service is not ready");

  return problems;
}

/** A deployment that must be what is serving now: activated, latest in its environment, identified. */
export async function currentDeploymentProblems(
  deployment: DeploymentDetail,
  proof: { readonly url: string; readonly buildId: string },
  revision: string,
  target: Target,
  candidate: Candidate,
  hosted: GaHostedReader,
  service: ServiceReader,
): Promise<string[]> {
  const problems = targetProblems(deployment, proof.url, target);

  if (deployment.sha !== revision) {
    problems.push(
      `deployment ${deployment.id} deployed ${deployment.sha}, not the adopted revision`,
    );
  }
  if (target.origin === null) return problems;
  const latest = deployment.statuses[0];

  if (latest?.state !== "success") {
    problems.push(
      `deployment ${deployment.id} is no longer active (last status ${latest?.state ?? "absent"}): a past success is not a serving revision`,
    );
  }
  const history = await hosted.deploymentHistory(target.repository, target.environment);
  const newer = history.filter(
    (other) =>
      other.id !== deployment.id &&
      activatedAt(other) > activatedAt(deployment) &&
      activated(other),
  );

  if (newer.length > 0) {
    problems.push(
      `deployment ${deployment.id} was replaced by ${newer.map(({ id }) => id).join(", ")}`,
    );
  }

  return [
    ...problems,
    ...(await serviceProblems(
      target.origin,
      { repository: target.repository, revision, buildId: proof.buildId },
      candidate,
      service,
    )),
  ];
}

// ---------------------------------------------------------------------------
// A -> B -> A

const SEQUENCE_KEYS = [
  "candidate",
  "kind",
  "repository",
  "retainedAssets",
  "schema",
  "transitions",
];
const TRANSITION_KEYS = ["buildId", "deploymentId", "observedAt", "ready", "revision"];

export function sequenceProblems(
  deployments: readonly DeploymentDetail[],
  record: unknown,
  proof: { readonly url: string; readonly deploymentIds: readonly number[] },
  revision: string,
  target: Target,
  candidate: Candidate,
): string[] {
  const problems = deployments.flatMap((deployment, index) => [
    ...targetProblems(deployment, proof.url, target),
    ...(deployment.id === proof.deploymentIds[index]
      ? []
      : [`GitHub answered deployment ${deployment.id} for ${proof.deploymentIds[index]}`]),
  ]);
  const [first, middle, last] = deployments as [
    DeploymentDetail,
    DeploymentDetail,
    DeploymentDetail,
  ];

  if (middle.sha !== revision) {
    problems.push(`the middle deployment is ${middle.sha}, not the adopted revision`);
  }
  if (first.sha !== last.sha) {
    problems.push(`the rollback deployed ${last.sha}, not the retained previous ${first.sha}`);
  }
  if (first.sha === middle.sha) {
    problems.push("the previous revision is the adopted revision: nothing was upgraded");
  }

  // Activation order, not the order the records were created in.
  const times = deployments.map(activatedAt);

  if (!(times[0]! < times[1]! && times[1]! < times[2]!)) {
    problems.push("the deployments were not activated in the order A, B, A");
  }

  const shapeProblems = shape(record, SEQUENCE_KEYS, "the sequence record");

  if (shapeProblems.length > 0) return [...problems, ...shapeProblems];
  const entry = record as Record<string, unknown>;

  if (entry["schema"] !== 1 || entry["kind"] !== "deployment-sequence") {
    problems.push("the sequence record is not a schema 1 deployment-sequence");
  }
  if (entry["repository"] !== target.repository)
    problems.push("the sequence record names another repository");
  if (entry["candidate"] !== candidate.rc)
    problems.push(`the sequence record is not for ${candidate.rc}`);
  if (entry["retainedAssets"] !== true) {
    problems.push(
      "the sequence record does not show that retained assets and rollback identity survived",
    );
  }
  const transitions = Array.isArray(entry["transitions"]) ? entry["transitions"] : [];

  if (transitions.length !== 3) return [...problems, "the sequence record needs three transitions"];
  const builds: unknown[] = [];

  transitions.forEach((transition: unknown, index) => {
    const label = `transition ${index + 1}`;
    const bad = shape(transition, TRANSITION_KEYS, label);

    if (bad.length > 0) return void problems.push(...bad);
    const t = transition as Record<string, unknown>;
    const deployment = deployments[index]!;
    const observed = instant(t["observedAt"]);

    builds.push(t["buildId"]);
    if (t["deploymentId"] !== deployment.id) problems.push(`${label} names another deployment`);
    if (t["revision"] !== deployment.sha)
      problems.push(`${label} observed revision ${String(t["revision"])}`);
    if (!text(t["buildId"])) problems.push(`${label} observed no build identity`);
    if (t["ready"] !== true) problems.push(`${label} was not ready`);
    if (!(observed >= times[index]!) || (index < 2 && !(observed < times[index + 1]!))) {
      problems.push(`${label} was not observed while its deployment was the active one`);
    }
  });
  if (builds.length === 3 && (builds[0] !== builds[2] || builds[0] === builds[1])) {
    problems.push("the observed builds are not A, B, A with immutable and distinct identities");
  }

  return problems;
}

// ---------------------------------------------------------------------------
// Observation

const OBSERVATION_KEYS = [
  "activatedAt",
  "buildId",
  "candidate",
  "deploymentId",
  "end",
  "environment",
  "evidence",
  "incidents",
  "kind",
  "objectives",
  "origin",
  "probes",
  "repository",
  "revision",
  "schema",
  "start",
  "subject",
  "usage",
];

export interface ObservationContext {
  readonly subject: "consumer" | "persistent-node";
  readonly minDays: number;
  readonly revision: string | null;
  readonly target: Target;
  readonly candidate: Candidate;
  readonly now: Date;
  readonly hosted: GaHostedReader;
}

export async function observationProblems(
  record: unknown,
  context: ObservationContext,
): Promise<string[]> {
  const bad = shape(record, OBSERVATION_KEYS, "the observation record");

  if (bad.length > 0) return bad;
  const entry = record as Record<string, unknown>;
  const { target, candidate, subject } = context;
  const problems: string[] = [];
  const expect = (key: string, value: unknown): void => {
    if (entry[key] !== value) {
      problems.push(
        `observation ${key} is ${JSON.stringify(entry[key])}, expected ${JSON.stringify(value)}`,
      );
    }
  };

  expect("schema", 1);
  expect("kind", "observation");
  expect("subject", subject);
  expect("candidate", candidate.rc);
  // A rehearsal proves the procedure, never production.
  expect("environment", "production");
  expect("repository", target.repository);
  if (target.origin === null) {
    return [
      ...problems,
      `no approved origin is code-defined for ${subject}: nothing can be verified`,
    ];
  }
  expect("origin", target.origin);
  if (context.revision !== null) expect("revision", context.revision);
  else if (!SHA.test(String(entry["revision"])))
    problems.push("observation revision is not a commit");
  // Synthetic monitoring is not application usage.
  if (subject === "consumer") expect("usage", "real");
  else if (entry["usage"] !== "real" && entry["usage"] !== "synthetic") {
    problems.push("observation usage must say real or synthetic");
  }
  if (!text(entry["buildId"])) problems.push("observation has no build identity");

  const activation = instant(entry["activatedAt"]);
  const start = instant(entry["start"]);
  const end = instant(entry["end"]);

  if ([activation, start, end].some(Number.isNaN)) {
    return [...problems, "activatedAt, start and end must be UTC instants"];
  }
  if (start < activation) problems.push("the observation starts before the activation");
  if (end > context.now.getTime()) problems.push("the observation ends in the future");
  if ((end - start) / DAY < context.minDays) {
    problems.push(`the observation is shorter than ${context.minDays} days`);
  }

  const objectives = entry["objectives"];
  const objectiveBad = shape(
    objectives,
    ["maxProbeGapMinutes", "maxUnavailableMinutes"],
    "objectives",
  );

  if (objectiveBad.length > 0) return [...problems, ...objectiveBad];
  const { maxProbeGapMinutes: gap, maxUnavailableMinutes: down } = objectives as Record<
    string,
    number
  >;

  if (!(gap! > 0 && gap! <= MAX_PROBE_GAP_MINUTES)) {
    problems.push(`the probe gap objective must be within ${MAX_PROBE_GAP_MINUTES} minutes`);
  }
  if (!(down! >= 0 && down! <= ((end - start) / MINUTE) * MAX_UNAVAILABLE_SHARE)) {
    problems.push("the availability objective allows more than 1% of the window");
  }

  const probes = Array.isArray(entry["probes"]) ? entry["probes"] : [];
  let previous = start;
  let unavailable = 0;

  if (probes.length === 0) problems.push("the observation has no probe results");
  for (const [index, probe] of probes.entries()) {
    const probeBad = shape(probe, ["at", "buildId", "ready", "revision"], `probe ${index + 1}`);

    if (probeBad.length > 0) {
      problems.push(...probeBad);
      break;
    }
    const p = probe as Record<string, unknown>;
    const at = instant(p["at"]);

    if (!(at >= previous && at <= end)) {
      problems.push(`probe ${index + 1} is out of order or outside the window`);
      break;
    }
    if (at - previous > gap! * MINUTE)
      problems.push(`the observation is interrupted before ${String(p["at"])}`);
    if (p["ready"] !== true) unavailable += (at - previous) / MINUTE;
    else if (p["buildId"] !== entry["buildId"] || p["revision"] !== entry["revision"]) {
      problems.push(`probe ${index + 1} observed another build or revision`);
    }
    previous = at;
  }
  if (probes.length > 0 && end - previous > gap! * MINUTE) {
    problems.push("the observation has no probe near its end");
  }
  if (unavailable > down!)
    problems.push(`unavailable for ${Math.round(unavailable)} minutes, over the objective`);

  const incidents = Array.isArray(entry["incidents"]) ? entry["incidents"] : null;

  if (incidents === null) problems.push("incidents must be a list, empty when there were none");
  for (const incident of incidents ?? []) {
    const incidentBad = shape(incident, ["description", "end", "resolution", "start"], "incident");

    if (incidentBad.length > 0) problems.push(...incidentBad);
    else if (!text((incident as Record<string, unknown>)["resolution"])) {
      problems.push("an incident has no resolution");
    }
  }

  const evidence = Array.isArray(entry["evidence"]) ? entry["evidence"] : [];

  if (evidence.length === 0) problems.push("the observation references no evidence");
  for (const reference of evidence) {
    if (
      !isRecord(reference) ||
      reference["repository"] !== target.repository ||
      !Number.isSafeInteger(reference["runId"])
    ) {
      problems.push("evidence must be { repository, runId } of the observed repository");
      continue;
    }
    const runId = reference["runId"] as number;
    const run = await context.hosted.run(target.repository, runId);

    if (run.status !== "completed" || run.conclusion !== "success") {
      problems.push(`evidence run ${runId} is not a success`);
    }
    const artifacts = await context.hosted.artifacts(target.repository, runId);

    if (!artifacts.some(({ expired }) => !expired)) {
      problems.push(`evidence run ${runId} has no readable artifact (expired or never uploaded)`);
    }
  }

  // A consumer's activation and continuity are GitHub's record, not the report's claim.
  if (subject === "consumer") {
    const deployment = await context.hosted.deployment(
      target.repository,
      Number(entry["deploymentId"]),
    );

    problems.push(...targetProblems(deployment, target.origin, target));
    if (deployment.sha !== context.revision)
      problems.push("the observed deployment is of another revision");
    if (activatedAt(deployment) !== activation)
      problems.push("activatedAt is not the deployment's activation");
    if (
      deployment.statuses.some(
        ({ state, createdAt }) => state === "inactive" && Date.parse(createdAt) < end,
      )
    ) {
      problems.push("the observed deployment was superseded during the window");
    }
    const history = await context.hosted.deploymentHistory(target.repository, target.environment);
    const intruders = history.filter(
      (other) =>
        other.id !== deployment.id && activatedAt(other) > activation && activatedAt(other) <= end,
    );

    if (intruders.length > 0) {
      problems.push(
        `another deployment was activated during the window: ${intruders.map(({ id }) => id).join(", ")}`,
      );
    }
    if (
      history.length >= HISTORY_PAGE &&
      history.every((other) => Date.parse(other.createdAt) > activation)
    ) {
      problems.push(
        "the deployment history no longer reaches the activation: continuity is unverifiable",
      );
    }
  }

  return problems;
}
