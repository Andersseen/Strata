import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { HostedRun } from "../../release/lib/rc-readiness.ts";
import type { RegistryLookup, RegistryReader } from "../../release/lib/registry.ts";

import {
  APPROVED_CONSUMERS,
  CONTRACT_PATH,
  GA_CRITERIA,
  GA_MAINTAINER,
  PERSISTENT_NODE_JOB,
  PERSISTENT_NODE_ROLLBACK_WORKFLOW,
  PERSISTENT_NODE_STEP,
  PERSISTENT_NODE_WORKFLOW,
  acceptedProofKinds,
  needsExternalDeployment,
  needsMaintainerDecision,
} from "./ga-catalog.ts";
import type { HostedRunSlot } from "./ga-catalog.ts";
import { contractProblems, parseContract } from "./ga-contract.ts";
import {
  assessGa,
  formatAssessment,
  gaLedgerProblems,
  GA_LEDGER_PATH,
  lockfileProblems,
  shippedManifest,
  unqualifiedSourceChanges,
} from "./ga-readiness.ts";
import type { GaAssessment, GaFacts, GaProof, GaRow, LocalManifest } from "./ga-readiness.ts";
import type {
  DeploymentDetail,
  GaGitFacts,
  GaHostedReader,
  PullRequestDetail,
} from "./ga-sources.ts";

/**
 * Deterministic world for the GA gate: git, GitHub and npm are fakes keyed by the real identities in
 * tools/ga/ga-evidence.json, so the committed 7 / 25 / 0 ledger is assessed as it is. A second,
 * fully evidenced synthetic world is the GO baseline every negative control perturbs exactly once.
 */

const REPO = "Andersseen/Strata";
const CONSUMER = "Andersseen/ForgeCMS";
const REAL_LEDGER = JSON.parse(readFileSync(GA_LEDGER_PATH, "utf8")) as {
  candidate: {
    rc: string;
    sourceSha: string;
    publishSha: string;
    harnessSha: string;
    frozenId: string;
    packages: Record<string, { version: string; integrity: string }>;
  };
  criteria: GaRow[];
};
const REAL_CONTRACT = readFileSync(CONTRACT_PATH, "utf8");
const C = REAL_LEDGER.candidate;
const RC = C.rc;
const NAMES = Object.keys(C.packages);
const PACKAGES = NAMES.map((name) => ({ name, dir: `packages/${name.split("/")[1]}` }));
type DeepMutable<T> = T extends readonly (infer U)[]
  ? DeepMutable<U>[]
  : T extends object
    ? { -readonly [K in keyof T]: DeepMutable<T[K]> }
    : T;
type Run = DeepMutable<HostedRun>;
type Row = Omit<DeepMutable<GaRow>, "status" | "proofs"> & {
  status: string;
  proofs: Record<string, DeepMutable<GaProof>>;
};

const sha = (seed: string): string => createHash("sha1").update(seed).digest("hex");
const clone = <T>(value: T): T => structuredClone(value);

const HEAD = sha("head");
const M215 = "9a5872722dadcdb622825376dfebb132f8eb12c1";
const M57 = "40b5d789be335b97f71fdfc90d8c56ac24b3e561";
const P215 = sha("p215");
const P57 = sha("p57");
const M400 = sha("m400");
const P400 = sha("p400");
const REV = sha("forgecms-revision");
const ADOPT = sha("forgecms-adoption");
const NOW = new Date("2026-11-30T12:00:00Z");
/** The real ForgeCMS adoption the committed ledger records. */
const FC_SHA = "067154e60521cf7fd82d87773e1b60183a2b2628";
const FC_LOCK = "consumers/strata-editorial/pnpm-lock.yaml";
const FC_RUN = 46967782518;
const CONSUMER_CI = ".github/workflows/strata-editorial.yml";
const ENVIRONMENT = "production-editorial";
const URL_ = "https://forge.example";
const PREVIOUS = sha("forgecms-previous");

// ---------------------------------------------------------------------------
// Documents

const doc = (ticked: (n: number) => boolean): string =>
  [
    "# Strata 1.0 exit criteria",
    "",
    ...GA_CRITERIA.map((c) => `- [${ticked(c.criterion) ? "x" : " "}] ${c.wording}`),
    "",
  ].join("\n");
const REAL_TICKS = new Set(
  parseContract(REAL_CONTRACT).flatMap((item, i) => (item.checked ? [i + 1] : [])),
);
const ALL_TICKED = doc(() => true);

const manifest = (version: string, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    name: "x",
    version,
    type: "module",
    dependencies: { "@strata-sc/core": version },
    ...extra,
  });
const packageFiles = (version: string): Record<string, string> =>
  Object.fromEntries(
    PACKAGES.flatMap(({ dir }) => [
      [`${dir}/package.json`, manifest(version)],
      [`${dir}/src/index.ts`, "export const x = 1;"],
      [`${dir}/README.md`, "readme"],
    ]),
  );

const OBSERVATION = "docs/evidence/consumer-observation.json";
const PERSISTENT_OBSERVATION = "docs/evidence/persistent-node-observation.json";
const SEQUENCE = "docs/evidence/consumer-rollback.json";
const NODE_URL = "https://node.example";
const EVIDENCE_RUN = 960;
const NODE_EVIDENCE_RUN = 961;

interface World {
  commits: Record<string, Record<string, string>>;
  parents: Record<string, string>;
  history: Set<string>;
  dirty: string[];
  runs: Map<string, Run>;
  pulls: Map<string, DeepMutable<PullRequestDetail>>;
  files: Map<string, string>;
  ancestry: Map<string, "identical" | "ahead" | "behind" | "diverged">;
  deployments: Map<string, DeepMutable<DeploymentDetail>>;
  registry: Map<string, RegistryLookup>;
  rcPost: GaFacts["rcPost"];
  ledger: { schema: number; target: string; candidate: typeof C; criteria: Row[] } & Record<
    string,
    unknown
  >;
  rcLedger: Record<string, unknown>;
  contract: string;
  manifests: LocalManifest[];
  publishing: boolean;
  failReads: boolean;
  targets: { consumers: Record<string, string | null>; persistentNode: string | null };
  identity: Record<string, unknown>;
  drift: string[];
  artifacts: Map<string, { name: string; expired: boolean }[]>;
}

const strataRun = (
  id: number,
  workflow: string,
  event: string,
  headSha: string,
  jobs: string[],
  title = "run",
  steps: string[] = [],
): Run => ({
  id,
  repository: REPO,
  headRepository: REPO,
  path: `${workflow}@refs/heads/main`,
  event,
  headBranch: "main",
  headSha,
  title,
  status: "completed",
  conclusion: "success",
  jobs: jobs.map((name) => ({
    name,
    status: "completed",
    conclusion: "success",
    steps: steps.map((s) => ({ name: s, conclusion: "success" })),
  })),
});

const slotSpec = (key: string): HostedRunSlot =>
  GA_CRITERIA.flatMap((c) => c.slots).find((slot) => slot.key === key)!.spec as HostedRunSlot;
const jobsOf = (key: string): string[] => slotSpec(key).jobs as string[];

const pull = (
  number: number,
  mergeSha: string,
  body = "",
  repository = REPO,
): PullRequestDetail => ({
  repository,
  number,
  merged: true,
  mergedBy: GA_MAINTAINER,
  mergeSha,
  baseRef: "main",
  draft: false,
  body,
});

const DECISION_SCOPES = [
  ...new Set(
    GA_CRITERIA.flatMap((c) => c.slots).flatMap(({ spec }) =>
      spec.kind === "maintainer-decision" && spec.scope !== "criterion-tick" ? [spec.scope] : [],
    ),
  ),
];
const decisionPr = (scope: string): number => 300 + DECISION_SCOPES.indexOf(scope);
const decisionSha = (scope: string): string => sha(`decision-${scope}`);

const PNPM_LOCK = [
  "lockfileVersion: '9.0'",
  "packages:",
  ...NAMES.flatMap((name) => [
    `  '${name}@${RC}':`,
    `    resolution: {integrity: ${C.packages[name]!.integrity}}`,
    "",
  ]),
].join("\n");

const days = (from: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(from) + i * 86_400_000).toISOString().replace(".000Z", "Z"),
  );

const observation = (
  subject: "consumer" | "persistent-node",
  from: string,
  count: number,
): Record<string, unknown> => {
  const consumer = subject === "consumer";
  const revision = consumer ? REV : C.sourceSha;
  const probes = days(from, count);

  return {
    schema: 1,
    kind: "observation",
    subject,
    environment: "production",
    candidate: RC,
    repository: consumer ? CONSUMER : REPO,
    revision,
    deploymentId: consumer ? 77 : 0,
    buildId: "build-b",
    origin: consumer ? URL_ : NODE_URL,
    activatedAt: from,
    start: from,
    end: probes.at(-1),
    usage: consumer ? "real" : "synthetic",
    objectives: { maxProbeGapMinutes: 1440, maxUnavailableMinutes: 0 },
    probes: probes.map((at) => ({ at, buildId: "build-b", revision, ready: true })),
    incidents: [],
    evidence: [
      {
        repository: consumer ? CONSUMER : REPO,
        runId: consumer ? EVIDENCE_RUN : NODE_EVIDENCE_RUN,
      },
    ],
  };
};

const sequenceRecord = (): Record<string, unknown> => ({
  schema: 1,
  kind: "deployment-sequence",
  repository: CONSUMER,
  candidate: RC,
  retainedAssets: true,
  transitions: [
    [81, PREVIOUS, "build-a", "2026-11-01T11:00:00Z"],
    [82, REV, "build-b", "2026-11-02T11:00:00Z"],
    [83, PREVIOUS, "build-a", "2026-11-03T11:00:00Z"],
  ].map(([deploymentId, revision, buildId, observedAt]) => ({
    deploymentId,
    revision,
    buildId,
    observedAt,
    ready: true,
  })),
});

function world(full: boolean): World {
  const base = { ...packageFiles(RC) };
  const source = { ...packageFiles("0.17.0") };
  const head: Record<string, string> = {
    ...base,
    [CONTRACT_PATH]: full ? ALL_TICKED : REAL_CONTRACT,
    [OBSERVATION]: JSON.stringify(observation("consumer", "2026-11-05T10:00:00Z", 21)),
    [PERSISTENT_OBSERVATION]: JSON.stringify(
      observation("persistent-node", "2026-11-10T00:00:00Z", 11),
    ),
    [SEQUENCE]: JSON.stringify(sequenceRecord()),
  };
  const commits: World["commits"] = {
    [C.sourceSha]: source,
    [C.publishSha]: base,
    [C.harnessSha]: { ...base, "tests/full-stack-candidate/candidate.json": "{}" },
    [P57]: { [CONTRACT_PATH]: doc(() => false) },
    [M57]: { [CONTRACT_PATH]: doc((n) => n === 25) },
    [P215]: { [CONTRACT_PATH]: doc((n) => n === 25) },
    [M215]: { [CONTRACT_PATH]: doc((n) => REAL_TICKS.has(n)) },
    [P400]: { [CONTRACT_PATH]: doc((n) => REAL_TICKS.has(n)) },
    [M400]: { [CONTRACT_PATH]: ALL_TICKED },
    [HEAD]: head,
  };

  for (const scope of DECISION_SCOPES)
    commits[decisionSha(scope)] = { [CONTRACT_PATH]: doc((n) => REAL_TICKS.has(n)) };

  const runs = new Map<string, Run>();
  const add = (run: Run, repository = REPO): void => {
    runs.set(`${repository}:${run.id}`, run);
  };
  const FROZEN = jobsOf("rc-frozen")[0]!;
  const NODE = jobsOf("rc-node-production")[0]!;
  const DEPLOYED = jobsOf("rc-deployed")[0]!;

  add(strataRun(45981200362, ".github/workflows/ci.yml", "push", C.sourceSha, ["Verify"]));
  add(
    strataRun(46057150465, ".github/workflows/extended.yml", "workflow_dispatch", C.harnessSha, [
      FROZEN,
      NODE,
    ]),
  );
  add(
    strataRun(
      46057154593,
      ".github/workflows/full-stack-deployed-cloudflare.yml",
      "workflow_dispatch",
      C.harnessSha,
      [DEPLOYED],
      "Qualify (registry)",
    ),
  );
  add(
    strataRun(
      46057670068,
      ".github/workflows/full-stack-deployed-cloudflare.yml",
      "workflow_dispatch",
      C.harnessSha,
      [DEPLOYED],
      "Qualify (upgrade-rollback)",
    ),
  );
  add(
    strataRun(
      46026262608,
      ".github/workflows/release.yml",
      "workflow_run",
      C.publishSha,
      ["Version or publish"],
      "Release",
      slotSpec("rc-publication").steps as string[],
    ),
  );
  add(
    strataRun(
      950,
      PERSISTENT_NODE_WORKFLOW,
      "workflow_dispatch",
      HEAD,
      [PERSISTENT_NODE_JOB],
      `Strata ${RC} external persistent Node qualification`,
      [PERSISTENT_NODE_STEP],
    ),
  );
  add(
    strataRun(
      951,
      PERSISTENT_NODE_ROLLBACK_WORKFLOW,
      "workflow_dispatch",
      HEAD,
      ["probe"],
      `Persistent Node ${RC} upgrade-rollback`,
    ),
  );
  add(
    {
      ...strataRun(900, "", "push", REV, ["e2e", "bundle"]),
      repository: CONSUMER,
      headRepository: CONSUMER,
      path: CONSUMER_CI,
    },
    CONSUMER,
  );
  add(
    {
      ...strataRun(FC_RUN, "", "push", FC_SHA, ["Strata editorial · Node · workerd · Chromium"]),
      repository: CONSUMER,
      headRepository: CONSUMER,
      path: CONSUMER_CI,
    },
    CONSUMER,
  );

  add(strataRun(NODE_EVIDENCE_RUN, PERSISTENT_NODE_WORKFLOW, "workflow_dispatch", HEAD, ["probe"]));
  add(
    {
      ...strataRun(EVIDENCE_RUN, "", "schedule", REV, ["probe"]),
      repository: CONSUMER,
      headRepository: CONSUMER,
    },
    CONSUMER,
  );

  const pulls = new Map<string, PullRequestDetail>([
    [`${REPO}#215`, pull(215, M215)],
    [`${REPO}#57`, pull(57, M57)],
    [`${REPO}#400`, pull(400, M400)],
    [`${CONSUMER}#10`, pull(10, ADOPT, "", CONSUMER)],
    [`${CONSUMER}#130`, pull(130, FC_SHA, "", CONSUMER)],
  ]);

  for (const scope of DECISION_SCOPES) {
    pulls.set(
      `${REPO}#${decisionPr(scope)}`,
      pull(decisionPr(scope), decisionSha(scope), `Decision.\n\nGA-Decision: ${scope}\n`),
    );
  }

  const registry = new Map<string, RegistryLookup>(
    NAMES.map((name) => [
      name,
      {
        status: "found",
        name,
        distTags: { next: RC, latest: "0.17.0" },
        versions: {
          [RC]: {
            dependencies: name.endsWith("core") ? {} : { "@strata-sc/core": RC },
            dist: {
              integrity: C.packages[name]!.integrity,
              tarball: `https://registry.npmjs.org/${name}.tgz`,
              provenance: true,
            },
          },
        },
      },
    ]),
  );

  return {
    commits,
    parents: { [M57]: P57, [M215]: P215, [M400]: P400 },
    history: new Set([
      C.sourceSha,
      C.publishSha,
      C.harnessSha,
      P57,
      M57,
      P215,
      M215,
      P400,
      M400,
      HEAD,
      ...DECISION_SCOPES.map(decisionSha),
    ]),
    dirty: [],
    runs,
    pulls,
    files: new Map([
      [`${CONSUMER}:${REV}:pnpm-lock.yaml`, PNPM_LOCK],
      [`${CONSUMER}:${FC_SHA}:${FC_LOCK}`, PNPM_LOCK],
    ]),
    ancestry: new Map([
      [`${CONSUMER}:${ADOPT}...${REV}`, "ahead"],
      [`${CONSUMER}:${REV}...main`, "identical"],
      [`${CONSUMER}:${FC_SHA}...${FC_SHA}`, "identical"],
      [`${CONSUMER}:${FC_SHA}...main`, "identical"],
    ]),
    deployments: new Map(
      (
        [
          [81, PREVIOUS, "2026-11-01", true],
          [82, REV, "2026-11-02", true],
          [83, PREVIOUS, "2026-11-03", true],
          [77, REV, "2026-11-05", false],
        ] as const
      ).map(([id, deployed, day, superseded]) => [
        `${CONSUMER}:${id}`,
        {
          repository: CONSUMER,
          id,
          createdAt: `${day}T09:00:00Z`,
          sha: deployed,
          environment: ENVIRONMENT,
          statuses: [
            ...(superseded
              ? [{ state: "inactive", environmentUrl: URL_, createdAt: "2026-11-05T10:00:00Z" }]
              : []),
            { state: "success", environmentUrl: URL_, createdAt: `${day}T10:00:00Z` },
          ],
        },
      ]),
    ),
    targets: { consumers: { [CONSUMER]: URL_ }, persistentNode: NODE_URL },
    identity: {
      repository: CONSUMER,
      revision: REV,
      buildId: "build-b",
      strata: Object.fromEntries(NAMES.map((name) => [name, RC])),
      ready: true,
    },
    drift: [],
    artifacts: new Map([
      [`${CONSUMER}:${EVIDENCE_RUN}`, [{ name: "probes", expired: false }]],
      [`${REPO}:${NODE_EVIDENCE_RUN}`, [{ name: "probes", expired: false }]],
    ]),
    registry,
    rcPost: () => Promise.resolve({ verdict: "GO", blockers: [] }),
    ledger: full
      ? fullLedger()
      : (clone({ schema: 2, target: "1.0.0", ...REAL_LEDGER }) as World["ledger"]),
    rcLedger: {
      target: RC,
      candidate: { sha: C.sourceSha },
      published: {
        publishSha: C.publishSha,
        harnessSha: C.harnessSha,
        frozenId: C.frozenId,
        packages: clone(C.packages),
      },
    },
    contract: full ? ALL_TICKED : REAL_CONTRACT,
    manifests: NAMES.map((name) => ({
      name,
      version: RC,
      dependencies: name.endsWith("core") ? {} : { "@strata-sc/core": "workspace:*" },
    })),
    publishing: false,
    failReads: false,
  };
}

/** Every slot of every criterion filled with evidence the GO world can verify. */
function fullLedger(): World["ledger"] {
  const real = new Map(REAL_LEDGER.criteria.map((row) => [row.id, row]));
  const runIds: Record<string, number> = {
    "candidate-ci": 45981200362,
    "rc-frozen": 46057150465,
    "rc-node-production": 46057150465,
    "rc-deployed": 46057154593,
    "rc-upgrade-rollback": 46057670068,
    "rc-publication": 46026262608,
    "persistent-node-qualification": 950,
    "persistent-node-upgrade-rollback": 951,
    "consumer-ci": 900,
  };
  const proofFor = (key: string, criterion: number): GaProof => {
    if (key === "acceptance") {
      const pass = REAL_TICKS.has(criterion);
      const number = criterion === 25 ? 57 : pass ? 215 : 400;

      return {
        kind: "maintainer-decision",
        pullRequest: number,
        mergeSha: number === 57 ? M57 : number === 215 ? M215 : M400,
        scope: "criterion-tick",
      };
    }
    if (key.startsWith("decision:")) {
      const scope = key.slice("decision:".length);

      return {
        kind: "maintainer-decision",
        pullRequest: decisionPr(scope),
        mergeSha: decisionSha(scope),
        scope,
      };
    }
    if (key === "published-tuple") return { kind: "published-tuple" };
    if (key === "consumer-adoption")
      return {
        kind: "consumer-adoption",
        repository: CONSUMER,
        pullRequest: 10,
        mergeSha: ADOPT,
        revision: REV,
      };
    if (key === "consumer-lockfile")
      return {
        kind: "consumer-lockfile",
        repository: CONSUMER,
        revision: REV,
        path: "pnpm-lock.yaml",
      };
    if (key === "consumer-deployment")
      return {
        kind: "deployment",
        repository: CONSUMER,
        deploymentId: 77,
        url: URL_,
        buildId: "build-b",
      };
    if (key === "consumer-rollback")
      return {
        kind: "deployment-sequence",
        repository: CONSUMER,
        deploymentIds: [81, 82, 83],
        url: URL_,
        record: SEQUENCE,
      };
    if (key === "consumer-observation") return { kind: "observation", record: OBSERVATION };
    if (key === "persistent-node-observation")
      return { kind: "observation", record: PERSISTENT_OBSERVATION };

    return {
      kind: "hosted-run",
      repository: key.startsWith("consumer") ? CONSUMER : REPO,
      runId: runIds[key]!,
    };
  };

  return {
    schema: 2,
    target: "1.0.0",
    candidate: clone(C),
    criteria: GA_CRITERIA.map((c) => ({
      id: c.id,
      criterion: c.criterion,
      status: "PASS",
      proofs: Object.fromEntries(c.slots.map(({ key }) => [key, proofFor(key, c.criterion)])),
      note: "complete",
      references: [...real.get(c.id)!.references],
    })),
  };
}

function facts(w: World): GaFacts {
  const fileAt = (commit: string, path: string): string | null => {
    const files = w.commits[commit];

    if (!files) return null;
    if (path in files) return files[path]!;
    if (commit === HEAD && path.startsWith("docs/") && existsSync(path))
      return readFileSync(path, "utf8");

    return null;
  };
  const git: GaGitFacts = {
    head: () => HEAD,
    read: fileAt,
    tree: () => null,
    parent: (commit) => w.parents[commit] ?? null,
    changedPaths: (from, to) => {
      const a = w.commits[from];
      const b = w.commits[to];

      if (!a || !b) return null;

      return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
        (path) => a[path] !== b[path],
      );
    },
    isAncestor: (ancestor, descendant) => descendant === HEAD && w.history.has(ancestor),
    dirty: () => w.dirty,
  };
  const get = <T>(map: Map<string, T>, key: string, what: string): Promise<T> => {
    if (w.failReads) return Promise.reject(new Error("GitHub API returned 503."));

    const value = map.get(key);

    return value === undefined
      ? Promise.reject(new Error(`${what} ${key} returned 404.`))
      : Promise.resolve(clone(value));
  };
  const hosted: GaHostedReader = {
    run: (repository, id) => get(w.runs, `${repository}:${id}`, "run"),
    pullRequest: (repository, n) => get(w.pulls, `${repository}#${n}`, "pull"),
    file: (repository, ref, path) =>
      Promise.resolve(w.files.get(`${repository}:${ref}:${path}`) ?? null),
    ancestry: (repository, b, h) => get(w.ancestry, `${repository}:${b}...${h}`, "compare"),
    deployment: (repository, id) => get(w.deployments, `${repository}:${id}`, "deployment"),
    deploymentHistory: (repository, environment) =>
      Promise.resolve(
        clone(
          [...w.deployments.values()].filter(
            (d) => d.repository === repository && d.environment === environment,
          ),
        ),
      ),
    artifacts: (repository, id) => Promise.resolve(w.artifacts.get(`${repository}:${id}`) ?? []),
  };
  const readRegistry: RegistryReader = (name) => {
    const lookup = w.registry.get(name);

    return lookup ? Promise.resolve(clone(lookup)) : Promise.reject(new Error("registry 500"));
  };

  return {
    ledger: w.ledger,
    rcLedger: w.rcLedger,
    contract: w.contract,
    publishing: w.publishing,
    repository: REPO,
    packages: PACKAGES,
    manifests: w.manifests,
    git,
    hosted,
    readRegistry,
    targets: w.targets,
    service: { identity: () => Promise.resolve(clone(w.identity)) },
    inputDrift: () => w.drift,
    rcPost: w.rcPost,
    now: NOW,
  };
}

const assess = (w: World): Promise<GaAssessment> => assessGa(facts(w));
const row = (w: World, id: string): Row =>
  w.ledger.criteria.find((candidate) => candidate.id === id)!;
const run = (w: World, id: number, repository = REPO): Run => w.runs.get(`${repository}:${id}`)!;
const deployment = (w: World, id: number): DeepMutable<DeploymentDetail> =>
  w.deployments.get(`${CONSUMER}:${id}`)!;
const sequence = (w: World): { repository: string; deploymentIds: number[] } =>
  row(w, "consumer-migration-rollback").proofs["consumer-rollback"] as {
    repository: string;
    deploymentIds: number[];
  };
const reasons = (a: GaAssessment): string =>
  a.blockers.map((b) => `${b.id}: ${b.reason}`).join("\n");

async function expectNoGo(w: World, pattern: RegExp): Promise<void> {
  const a = await assess(w);

  expect(a.verdict).toBe("NO-GO");
  expect(reasons(a)).toMatch(pattern);
}

// ---------------------------------------------------------------------------

describe("GA catalog", () => {
  it("has exactly the 32 criteria of RELEASE-1.0.md, in order, with unique ids", () => {
    expect(GA_CRITERIA).toHaveLength(32);
    expect(GA_CRITERIA.map((c) => c.criterion)).toEqual(
      Array.from({ length: 32 }, (_, i) => i + 1),
    );
    expect(new Set(GA_CRITERIA.map((c) => c.id)).size).toBe(32);
  });

  it("matches the committed RELEASE-1.0.md wording and ticks (no drift)", () => {
    const passed = new Set(
      REAL_LEDGER.criteria.filter((r) => r.status === "PASS").map((r) => r.id),
    );

    expect(contractProblems(REAL_CONTRACT, passed)).toEqual([]);
  });

  it("requires maintainer acceptance of every criterion and unique slot keys", () => {
    for (const criterion of GA_CRITERIA) {
      expect(criterion.slots.at(-1)?.key).toBe("acceptance");
      expect(new Set(criterion.slots.map(({ key }) => key)).size).toBe(criterion.slots.length);
      expect(acceptedProofKinds(criterion).length).toBeGreaterThan(0);
    }
  });

  it("marks the real-world and persistent criteria as needing external deployment and decisions", () => {
    for (const n of [2, 18, 20, 29, 31, 32])
      expect(needsExternalDeployment(GA_CRITERIA[n - 1]!)).toBe(true);
    for (const n of [20, 28, 31]) expect(needsMaintainerDecision(GA_CRITERIA[n - 1]!)).toBe(true);
    expect(needsExternalDeployment(GA_CRITERIA[3]!)).toBe(false);
  });

  it("approves ForgeCMS only", () => {
    expect(Object.keys(APPROVED_CONSUMERS)).toEqual([CONSUMER]);
  });
});

describe("the committed ledger (7 PASS / 25 PARTIAL / 0 BLOCKED / 0 NOT RUN)", () => {
  it("is structurally valid", () => {
    expect(gaLedgerProblems(REAL_LEDGER, NAMES)).toEqual([]);
  });

  it("is NO-GO, verifies all seven PASS rows and blocks on exactly the 25 open criteria", async () => {
    const a = await assess(world(false));

    expect(a.verdict).toBe("NO-GO");
    expect(a.counts).toEqual({ PASS: 7, PARTIAL: 25, BLOCKED: 0, "NOT RUN": 0 });
    expect([...a.verified].sort()).toEqual(
      [
        "no-legacy-decorators",
        "package-independence",
        "graph-split",
        "server-code-excluded",
        "test-suites",
        "bundle-positive-controls",
        "clean-install",
      ].sort(),
    );
    expect(a.blockers.filter((b) => b.severity < 3)).toEqual([]);
    expect(a.blockers).toHaveLength(25);
    expect(a.blockers.slice(0, 3).map((b) => b.criterion)).toEqual([2, 3, 10]);
  });

  it("is deterministic", async () => {
    const first = formatAssessment(await assess(world(false)), false);

    expect(formatAssessment(await assess(world(false)), false)).toBe(first);
    expect(first).toContain("VERDICT: NO-GO");
    expect(first).toContain("Published evaluation candidate: 1.0.0-rc.0");
  });

  it.each(REAL_LEDGER.criteria.filter((r) => r.status !== "PASS").map((r) => r.id))(
    "never turns GO when %s is claimed PASS with the proofs it has",
    async (id) => {
      const w = world(false);

      row(w, id).status = "PASS";
      w.contract = REAL_CONTRACT;
      expect((await assess(w)).verdict).toBe("NO-GO");
    },
  );

  it("never turns GO when every open criterion is fabricated as PASS with borrowed proofs", async () => {
    const w = world(false);
    const borrowed: GaProof = {
      kind: "maintainer-decision",
      pullRequest: 215,
      mergeSha: M215,
      scope: "criterion-tick",
    };

    for (const r of w.ledger.criteria) {
      if (r.status === "PASS") continue;
      (r as { status: string }).status = "PASS";
      for (const slot of GA_CRITERIA.find((c) => c.id === r.id)!.slots) {
        if (slot.key in r.proofs) continue;
        (r.proofs as Record<string, GaProof>)[slot.key] =
          slot.spec.kind === "maintainer-decision"
            ? { ...borrowed, scope: slot.spec.scope }
            : slot.spec.kind === "hosted-run"
              ? {
                  kind: "hosted-run",
                  repository: slot.spec.source === "consumer" ? CONSUMER : REPO,
                  runId: 46057150465,
                }
              : slot.spec.kind === "observation"
                ? { kind: "observation", record: "docs/STATE.md" }
                : slot.spec.kind === "consumer-adoption"
                  ? {
                      kind: "consumer-adoption",
                      repository: "someone/forgecms-scratch",
                      pullRequest: 1,
                      mergeSha: REV,
                      revision: REV,
                    }
                  : slot.spec.kind === "deployment"
                    ? {
                        kind: "deployment",
                        repository: CONSUMER,
                        deploymentId: 1,
                        url: "https://x.example",
                        buildId: "x",
                      }
                    : slot.spec.kind === "deployment-sequence"
                      ? {
                          kind: "deployment-sequence",
                          repository: CONSUMER,
                          deploymentIds: [1, 2, 3],
                          url: "https://x.example",
                          record: "docs/STATE.md",
                        }
                      : slot.spec.kind === "consumer-lockfile"
                        ? {
                            kind: "consumer-lockfile",
                            repository: CONSUMER,
                            revision: REV,
                            path: "pnpm-lock.yaml",
                          }
                        : { kind: "published-tuple" };
      }
    }
    w.contract = ALL_TICKED;

    const a = await assess(w);

    expect(a.verdict).toBe("NO-GO");
    expect(a.counts?.PASS).toBe(32);
    expect(a.verified.length).toBeLessThanOrEqual(8);
  });
});

describe("the fully evidenced world is GO (the gate can authorize)", () => {
  it("is GO with every proof verified", async () => {
    const a = await assess(world(true));

    expect(reasons(a)).toBe("");
    expect(a.verdict).toBe("GO");
    expect(a.verified).toHaveLength(32);
  });

  it("is GO in publishing mode only when every package is at 1.0.0", async () => {
    const w = world(true);

    w.publishing = true;
    await expectNoGo(w, /publishing needs every package at 1\.0\.0/);
    w.manifests = w.manifests.map((m) => ({ ...m, version: "1.0.0" }));
    w.commits[HEAD] = { ...w.commits[HEAD]!, ...packageFiles("1.0.0") };
    expect((await assess(w)).verdict).toBe("GO");
  });
});

type Mutation = [string, (w: World) => void, RegExp];

/** The fields of an observation or sequence record that these mutations touch. */
interface EvidenceRecord {
  [key: string]: unknown;
  start: string;
  end: string;
  probes: { at: string; buildId: string; revision: string; ready: boolean }[];
  objectives: { maxProbeGapMinutes: number; maxUnavailableMinutes: number };
  incidents: { start: string; end: string; description: string; resolution: string }[];
  transitions: {
    deploymentId: number;
    revision: string;
    buildId: string;
    observedAt: string;
    ready: boolean;
  }[];
}

const edit =
  (path: string, change: (record: EvidenceRecord) => void) =>
  (w: World): void => {
    const record = JSON.parse(w.commits[HEAD]![path]!) as EvidenceRecord;

    change(record);
    w.commits[HEAD]![path] = JSON.stringify(record);
  };
const status = (w: World, id: number, state: string) =>
  deployment(w, id).statuses.find((s) => s.state === state)!;

const NEGATIVE_CONTROLS: Mutation[] = [
  // Ledger structure
  ["missing criterion", (w) => void w.ledger.criteria.pop(), /missing from the ledger/],
  [
    "duplicate criterion",
    (w) => void w.ledger.criteria.push(clone(w.ledger.criteria[0]!)),
    /duplicate criterion/,
  ],
  [
    "unknown id",
    (w) => void ((w.ledger.criteria[3] as { id: string }).id = "invented"),
    /unknown criterion invented/,
  ],
  [
    "unknown row field",
    (w) => void ((w.ledger.criteria[0] as Record<string, unknown>)["waiver"] = true),
    /unknown fields: waiver/,
  ],
  ["unknown ledger field", (w) => void (w.ledger["waivers"] = []), /unknown fields: waivers/],
  [
    "unknown proof field",
    (w) =>
      void ((row(w, "graph-split").proofs["rc-frozen"] as Record<string, unknown>)["trusted"] =
        true),
    /unknown fields: trusted/,
  ],
  [
    "reclassified criterion",
    (w) => void ((w.ledger.criteria[0] as { criterion: number }).criterion = 2),
    /is criterion 1/,
  ],
  ["reordered criteria", (w) => void w.ledger.criteria.reverse(), /out of RELEASE-1\.0\.md order/],
  [
    "invalid status",
    (w) => void (row(w, "graph-split").status = "WAIVED"),
    /invalid status WAIVED/,
  ],
  ["unversioned evidence schema", (w) => void (w.ledger.schema = 1), /schema is not 2/],
  ["target", (w) => void (w.ledger.target = "1.0.1"), /target is not 1\.0\.0/],
  [
    "proof of a slot the criterion does not take",
    (w) =>
      void (row(w, "graph-split").proofs["consumer-ci"] = {
        kind: "hosted-run",
        repository: CONSUMER,
        runId: 900,
      }),
    /does not take/,
  ],
  [
    "wrong proof kind",
    (w) => void (row(w, "graph-split").proofs["rc-frozen"] = { kind: "published-tuple" }),
    /needs hosted-run proof/,
  ],

  // Statuses
  [
    "PARTIAL requirement",
    (w) => void (row(w, "risk-dispositions").status = "PARTIAL"),
    /#?PARTIAL: complete/,
  ],
  [
    "NOT RUN requirement",
    (w) => void (row(w, "real-application").status = "NOT RUN"),
    /NOT RUN: complete/,
  ],
  [
    "BLOCKED requirement",
    (w) => void (row(w, "graph-split").status = "BLOCKED"),
    /BLOCKED: complete/,
  ],
  [
    "missing proof",
    (w) => void delete row(w, "graph-split").proofs["rc-deployed"],
    /claims PASS without rc-deployed/,
  ],

  // Hosted runs
  [
    "incorrect GitHub repository",
    (w) =>
      void Object.assign(run(w, 46057150465), {
        repository: "evil/Strata",
        headRepository: "evil/Strata",
      }),
    /not from Andersseen\/Strata/,
  ],
  [
    "proof recorded in another repository",
    (w) =>
      void (row(w, "graph-split").proofs["rc-frozen"] = {
        kind: "hosted-run",
        repository: "evil/Strata",
        runId: 46057150465,
      }),
    /recorded in evil\/Strata/,
  ],
  [
    "incorrect workflow",
    (w) => void (run(w, 46057154593).path = ".github/workflows/ci.yml"),
    /not \.github\/workflows\/full-stack-deployed-cloudflare\.yml/,
  ],
  [
    "wrong SHA",
    (w) => {
      const code = sha("code");

      w.commits[code] = { ...w.commits[C.harnessSha]!, "packages/core/src/index.ts": "changed" };
      run(w, 46057150465).headSha = code;
    },
    /differs from the rc-tuple/,
  ],
  [
    "unknown SHA",
    (w) => void (run(w, 45981200362).headSha = sha("nowhere")),
    /not in this repository's history/,
  ],
  ["failed workflow", (w) => void (run(w, 46057154593).conclusion = "failure"), /not a success/],
  [
    "skipped required job",
    (w) =>
      void ((run(w, 46057150465).jobs as { conclusion: string | null }[])[0]!.conclusion =
        "skipped"),
    /completed\/skipped/,
  ],
  [
    "skipped required step",
    (w) =>
      void ((run(w, 46026262608).jobs[0]!.steps as { conclusion: string | null }[])[0]!.conclusion =
        "skipped"),
    /step "Version PR or publish to npm" is skipped/,
  ],
  [
    "deployed run of the wrong kind",
    (w) => void (run(w, 46057154593).title = "Qualify (packed)"),
    /\(registry\)/,
  ],
  ["unreadable hosted proof", (w) => void (w.failReads = true), /could not be read/],

  // Maintainer decisions
  [
    "decision without its GA-Decision line",
    (w) =>
      void Object.assign(w.pulls.get(`${REPO}#${decisionPr("risk-dispositions")}`)!, {
        body: "LGTM",
      }),
    /GA-Decision: risk-dispositions/,
  ],
  [
    "decision with another scope",
    (w) =>
      void ((
        row(w, "risk-dispositions").proofs["decision:risk-dispositions"] as { scope: string }
      ).scope = "angular-range"),
    /must decide risk-dispositions/,
  ],
  [
    "unmerged pull request",
    (w) =>
      void Object.assign(w.pulls.get(`${REPO}#${decisionPr("angular-range")}`)!, {
        merged: false,
        mergeSha: null,
      }),
    /is not merged/,
  ],
  [
    "pull request merged by an unauthorized actor",
    (w) => void Object.assign(w.pulls.get(`${REPO}#215`)!, { mergedBy: "mallory" }),
    /merged by mallory/,
  ],
  [
    "draft pull request",
    (w) =>
      void Object.assign(w.pulls.get(`${REPO}#${decisionPr("angular-range")}`)!, { draft: true }),
    /is a draft/,
  ],
  [
    "pull request merged elsewhere than main",
    (w) =>
      void Object.assign(w.pulls.get(`${REPO}#${decisionPr("angular-range")}`)!, {
        baseRef: "release/x",
      }),
    /not main/,
  ],
  [
    "recorded merge SHA differs",
    (w) =>
      void (row(w, "compatibility-matrix").proofs["decision:angular-range"] = {
        kind: "maintainer-decision",
        pullRequest: decisionPr("angular-range"),
        mergeSha: sha("other"),
        scope: "angular-range",
      }),
    /merged as/,
  ],
  [
    "merge not in the assessed history",
    (w) => void w.history.delete(decisionSha("angular-range")),
    /not in the assessed commit's history/,
  ],
  [
    "acceptance by a PR that did not tick the criterion",
    (w) =>
      void (row(w, "risk-dispositions").proofs["acceptance"] = {
        kind: "maintainer-decision",
        pullRequest: 215,
        mergeSha: M215,
        scope: "criterion-tick",
      }),
    /does not tick criterion 28/,
  ],
  [
    "Cloudflare decision not accepted",
    (w) =>
      void Object.assign(w.pulls.get(`${REPO}#${decisionPr("cloudflare-cold-start-memory")}`)!, {
        merged: false,
        mergeSha: null,
      }),
    /decision:cloudflare-cold-start-memory: pull request #\d+ is not merged/,
  ],

  // Published artifacts and identity
  [
    "registry integrity mismatch",
    (w) =>
      void ((
        w.registry.get(NAMES[0]!) as { versions: Record<string, { dist: { integrity: string } }> }
      ).versions[RC]!.dist.integrity = "sha512-AAAA"),
    /npm serves sha512-AAAA/,
  ],
  [
    "missing provenance",
    (w) =>
      void ((
        w.registry.get(NAMES[1]!) as { versions: Record<string, { dist: { provenance: boolean } }> }
      ).versions[RC]!.dist.provenance = false),
    /no provenance/,
  ],
  [
    "version not on npm",
    (w) => void w.registry.set(NAMES[2]!, { status: "missing" }),
    /is not on npm/,
  ],
  ["unreadable registry", (w) => void w.registry.delete(NAMES[0]!), /registry unreadable/],
  [
    "wrong package tuple on npm",
    (w) =>
      void ((
        w.registry.get(NAMES[1]!) as {
          versions: Record<string, { dependencies: Record<string, string> }>;
        }
      ).versions[RC]!.dependencies = { "@strata-sc/core": "0.2.2" }),
    /depends on @strata-sc\/core@0\.2\.2/,
  ],
  [
    "misaligned local tuple",
    (w) => void (w.manifests[2] = { ...w.manifests[2]!, version: "1.0.0-rc.1" }),
    /not one tuple/,
  ],
  [
    "inconsistent internal pin",
    (w) =>
      void (w.manifests[1] = { ...w.manifests[1]!, dependencies: { "@strata-sc/core": "0.2.2" } }),
    /pin @strata-sc\/core@0\.2\.2/,
  ],
  [
    "candidate differs from the qualified RC",
    (w) => void ((w.rcLedger["published"] as { frozenId: string }).frozenId = "other"),
    /published\.frozenId/,
  ],
  [
    "candidate is another RC",
    (w) => void (w.rcLedger["target"] = "1.0.0-rc.1"),
    /RC ledger is for 1\.0\.0-rc\.1/,
  ],
  [
    "RC post-publication gate NO-GO",
    (w) =>
      void (w.rcPost = () =>
        Promise.resolve({ verdict: "NO-GO", blockers: [{ id: "rc-provenance", reason: "x" }] })),
    /RC post-publication gate: rc-provenance/,
  ],
  [
    "RC post-publication gate unavailable",
    (w) => void (w.rcPost = () => Promise.reject(new Error("boom"))),
    /could not run/,
  ],
  [
    "unqualified source change",
    (w) => void (w.commits[HEAD]!["packages/core/src/index.ts"] = "export const x = 2;"),
    /package source differs.*packages\/core\/src\/index\.ts/,
  ],
  [
    "shipped README change",
    (w) => void (w.commits[HEAD]!["packages/analog/README.md"] = "new"),
    /packages\/analog\/README\.md/,
  ],
  [
    "shipped manifest change",
    (w) =>
      void (w.commits[HEAD]!["packages/core/package.json"] = manifest(RC, {
        exports: { ".": "./other.js" },
      })),
    /packages\/core\/package\.json/,
  ],
  ["uncommitted ledger", (w) => void (w.dirty = ["M tools/ga/ga-evidence.json"]), /uncommitted/],

  // Contract drift
  [
    "reworded criterion",
    (w) =>
      void (w.contract = w.contract.replace(
        "Stable documented public API",
        "Documented public API",
      )),
    /worded differently/,
  ],
  [
    "criterion removed from the document",
    (w) =>
      void (w.contract = w.contract
        .split("\n")
        .filter((l) => !l.includes("Consumer migration and rollback"))
        .join("\n")),
    /has 31 criteria/,
  ],
  [
    "tick without PASS",
    (w) => void (row(w, "risk-dispositions").status = "PARTIAL"),
    /ticked in RELEASE-1\.0\.md but not PASS/,
  ],
  [
    "dangling reference",
    (w) => void row(w, "graph-split").references.push("docs/research/invented.md"),
    /invented\.md, which is not committed/,
  ],

  // External consumer
  [
    "fake consumer (scratch export)",
    (w) => {
      for (const r of w.ledger.criteria) {
        const adoption = r.proofs["consumer-adoption"];

        if (adoption) (adoption as { repository: string }).repository = "someone/forgecms-scratch";
      }
    },
    /not an approved consumer/,
  ],
  [
    "Strata as its own consumer",
    (w) =>
      void ((
        row(w, "real-application").proofs["consumer-adoption"] as { repository: string }
      ).repository = REPO),
    /not an external consumer/,
  ],
  [
    "adoption merged by someone else",
    (w) => void Object.assign(w.pulls.get(`${CONSUMER}#10`)!, { mergedBy: "mallory" }),
    /merged by mallory, not Andersseen/,
  ],
  [
    "revision without the adoption",
    (w) => void w.ancestry.set(`${CONSUMER}:${ADOPT}...${REV}`, "behind"),
    /does not contain the adoption merge/,
  ],
  [
    "revision off the default branch",
    (w) => void w.ancestry.set(`${CONSUMER}:${REV}...main`, "diverged"),
    /is not on Andersseen\/ForgeCMS main/,
  ],
  [
    "lockfile links Strata",
    (w) =>
      void w.files.set(
        `${CONSUMER}:${REV}:pnpm-lock.yaml`,
        `${PNPM_LOCK}\n  '@strata-sc/core': link:../strata/packages/core\n`,
      ),
    /local path or workspace/,
  ],
  [
    "lockfile has another integrity",
    (w) =>
      void w.files.set(
        `${CONSUMER}:${REV}:pnpm-lock.yaml`,
        PNPM_LOCK.replace(C.packages[NAMES[0]!]!.integrity, "sha512-BBBB"),
      ),
    /another integrity/,
  ],
  ["lockfile missing", (w) => void w.files.clear(), /does not exist/],
  [
    "consumer CI on another revision",
    (w) => void (run(w, 900, CONSUMER).headSha = sha("other")),
    /not the adopted revision/,
  ],
  [
    "consumer CI with a skipped job",
    (w) =>
      void ((run(w, 900, CONSUMER).jobs as { conclusion: string | null }[])[1]!.conclusion =
        "skipped"),
    /job "bundle" is completed\/skipped/,
  ],
  [
    "missing deployment",
    (w) => void w.deployments.clear(),
    /consumer-deployment: proof could not be read/,
  ],
  [
    "staging deployment",
    (w) => void (w.deployments.get(`${CONSUMER}:77`)!.environment = "staging"),
    /is to staging, not production-editorial/,
  ],
  [
    "failed deployment",
    (w) => void (status(w, 77, "success").state = "failure"),
    /has a failed status/,
  ],
  [
    "deployment of another revision",
    (w) => void (w.deployments.get(`${CONSUMER}:77`)!.sha = sha("old")),
    /not the adopted revision/,
  ],
  [
    "stale deployment: a past success that is now inactive",
    (w) =>
      void deployment(w, 77).statuses.unshift({
        state: "inactive",
        environmentUrl: URL_,
        createdAt: "2026-11-28T00:00:00Z",
      }),
    /no longer active/,
  ],
  [
    "replaced deployment",
    (w) =>
      void w.deployments.set(`${CONSUMER}:90`, {
        ...clone(deployment(w, 77)),
        id: 90,
        statuses: [{ state: "success", environmentUrl: URL_, createdAt: "2026-11-26T00:00:00Z" }],
      }),
    /was replaced by 90/,
  ],
  [
    "wrong service identity",
    (w) => void (w.identity["buildId"] = "other"),
    /reports buildId other/,
  ],
  [
    "wrong candidate running",
    (w) => void (w.identity["strata"] = { "@strata-sc/core": "0.17.0" }),
    /not the candidate/,
  ],
  ["service not ready", (w) => void (w.identity["ready"] = false), /is not ready/],
  [
    "no approved origin",
    (w) => void (w.targets.consumers[CONSUMER] = null),
    /no approved origin is code-defined/,
  ],
  [
    "no approved persistent origin",
    (w) => void (w.targets.persistentNode = null),
    /no approved origin/,
  ],
  [
    "insufficient observation period",
    edit(OBSERVATION, (r) => {
      r.probes = r.probes.slice(0, 10);
      r.end = r.probes.at(-1)!.at;
    }),
    /shorter than 14 days/,
  ],
  [
    "observation ending in the future",
    edit(OBSERVATION, (r) => void (r.end = "2026-12-20T00:00:00Z")),
    /ends in the future/,
  ],
  [
    "observation predating activation",
    edit(OBSERVATION, (r) => void (r.start = "2026-11-04T00:00:00Z")),
    /starts before the activation/,
  ],
  [
    "invented activation time",
    edit(OBSERVATION, (r) => void (r["activatedAt"] = "2026-11-04T00:00:00Z")),
    /not the deployment's activation/,
  ],
  [
    "observation spanning an unintended build",
    edit(OBSERVATION, (r) => void (r.probes[5]!.buildId = "other")),
    /another build or revision/,
  ],
  [
    "interrupted observation",
    edit(OBSERVATION, (r) => void r.probes.splice(5, 3)),
    /is interrupted/,
  ],
  [
    "rehearsal presented as production",
    edit(OBSERVATION, (r) => void (r["environment"] = "rehearsal")),
    /expected "production"/,
  ],
  [
    "synthetic monitoring presented as usage",
    edit(OBSERVATION, (r) => void (r["usage"] = "synthetic")),
    /usage is "synthetic"/,
  ],
  [
    "lax availability objective",
    edit(OBSERVATION, (r) => void (r.objectives.maxUnavailableMinutes = 10_000)),
    /more than 1%/,
  ],
  [
    "unresolved incident",
    edit(OBSERVATION, (r) =>
      r.incidents.push({ start: "x", end: "y", description: "d", resolution: "" }),
    ),
    /no resolution/,
  ],
  [
    "expired evidence artifact",
    (w) => void w.artifacts.set(`${CONSUMER}:${EVIDENCE_RUN}`, [{ name: "p", expired: true }]),
    /no readable artifact/,
  ],
  [
    "forged record with an extra field",
    edit(OBSERVATION, (r) => void (r["approved"] = true)),
    /unknown fields: approved/,
  ],
  ["malformed record", (w) => void (w.commits[HEAD]![OBSERVATION] = "{"), /could not be read/],
  [
    "free-form report",
    (w) =>
      void (row(w, "real-application").proofs["consumer-observation"] = {
        kind: "observation",
        record: "docs/STATE.md",
      }),
    /not a JSON record/,
  ],
  [
    "observation record not committed",
    (w) => void delete w.commits[HEAD]![OBSERVATION],
    /is not committed/,
  ],
  [
    "creation order differing from activation order",
    (w) => void (status(w, 83, "success").createdAt = "2026-11-01T12:00:00Z"),
    /not activated in the order A, B, A/,
  ],
  [
    "wrong rollback build",
    edit(SEQUENCE, (r) => void (r.transitions[2]!.buildId = "build-c")),
    /not A, B, A/,
  ],
  [
    "transition observed after it was replaced",
    edit(SEQUENCE, (r) => void (r.transitions[0]!.observedAt = "2026-11-04T00:00:00Z")),
    /not observed while its deployment was the active one/,
  ],
  [
    "retained assets not preserved",
    edit(SEQUENCE, (r) => void (r["retainedAssets"] = false)),
    /retained assets/,
  ],
  [
    "build-input drift",
    (w) => void w.drift.push("changed config:tsconfig.base.json"),
    /build input\(s\) differ/,
  ],
  [
    "missing rollback evidence",
    (w) => void delete row(w, "consumer-migration-rollback").proofs["consumer-rollback"],
    /claims PASS without consumer-rollback/,
  ],
  [
    "adoption merged into another branch",
    (w) => void Object.assign(w.pulls.get(`${CONSUMER}#10`)!, { baseRef: "develop" }),
    /merged into develop, not main/,
  ],
  [
    "adoption merge SHA differs",
    (w) => {
      Object.assign(w.pulls.get(`${CONSUMER}#10`)!, { mergeSha: sha("other") });
      w.ancestry.set(`${CONSUMER}:${sha("other")}...${REV}`, "ahead");
    },
    /the ledger records/,
  ],
  [
    "general CI offered as consumer CI",
    (w) => void (run(w, 900, CONSUMER).path = ".github/workflows/ci.yml"),
    /not \.github\/workflows\/strata-editorial\.yml/,
  ],
  [
    "consumer CI dispatched instead of pushed",
    (w) => void (run(w, 900, CONSUMER).event = "workflow_dispatch"),
    /triggered by workflow_dispatch/,
  ],
  [
    "consumer CI on another branch",
    (w) => void (run(w, 900, CONSUMER).headBranch = "feature"),
    /not main/,
  ],
  [
    "failed consumer CI job",
    (w) => void (run(w, 900, CONSUMER).jobs[0]!.conclusion = "failure"),
    /job "e2e" is completed\/failure/,
  ],
  [
    "incomplete consumer CI job",
    (w) => {
      Object.assign(run(w, 900, CONSUMER).jobs[0]!, { status: "in_progress", conclusion: null });
    },
    /job "e2e" is in_progress\/none/,
  ],

  // Deployment identity, for the single deployment (77) and the A -> B -> A sequence (81, 82, 83)
  [
    "the public website's production environment",
    (w) => void (deployment(w, 77).environment = "production"),
    /is to production, not production-editorial/,
  ],
  [
    "deployment of another repository",
    (w) => void (deployment(w, 77).repository = "evil/ForgeCMS"),
    /belongs to evil\/ForgeCMS/,
  ],
  ["deployment without a status", (w) => void (deployment(w, 77).statuses = []), /never activated/],
  [
    "http deployment URL",
    (w) => {
      deployment(w, 77).statuses[0]!.environmentUrl = "http://forge.example";
      (row(w, "real-application").proofs["consumer-deployment"] as { url: string }).url =
        "http://forge.example";
    },
    /not the approved https:\/\/forge\.example/,
  ],
  [
    "deployment URL mismatch",
    (w) => void (deployment(w, 77).statuses[0]!.environmentUrl = "https://other.example"),
    /serves https:\/\/other\.example/,
  ],
  [
    "upgrade without a rollback (A -> B)",
    (w) => void (sequence(w).deploymentIds = [81, 82]),
    /three distinct deployment ids/,
  ],
  [
    "one deployment counted twice",
    (w) => void (sequence(w).deploymentIds = [81, 82, 81]),
    /three distinct deployment ids/,
  ],
  ["A -> B -> C", (w) => void (deployment(w, 83).sha = sha("third")), /not the retained previous/],
  [
    "middle deployment is not the adopted revision",
    (w) => void (deployment(w, 82).sha = sha("other")),
    /middle deployment/,
  ],
  [
    "nothing upgraded (B -> B -> B)",
    (w) => {
      deployment(w, 81).sha = REV;
      deployment(w, 83).sha = REV;
    },
    /nothing was upgraded/,
  ],
  [
    "rollback in another environment",
    (w) => void (deployment(w, 81).environment = "staging"),
    /deployment 81 is to staging/,
  ],
  [
    "failed rollback deployment",
    (w) => void (status(w, 83, "success").state = "failure"),
    /deployment 83 was never activated/,
  ],
  [
    "rollback to another URL",
    (w) => void (status(w, 83, "success").environmentUrl = "https://other.example"),
    /deployment 83 serves https:\/\/other\.example/,
  ],
  [
    "rollback of another repository",
    (w) => void (sequence(w).repository = "evil/ForgeCMS"),
    /rollback is recorded in evil\/ForgeCMS/,
  ],
  [
    "missing rollback deployment record",
    (w) => void w.deployments.delete(`${CONSUMER}:81`),
    /consumer-rollback: proof could not be read/,
  ],
  [
    "local rehearsal offered as the deployed rollback",
    (w) =>
      void (row(w, "consumer-migration-rollback").proofs["consumer-rollback"] = {
        kind: "hosted-run",
        repository: CONSUMER,
        runId: FC_RUN,
      }),
    /needs deployment-sequence proof, not hosted-run/,
  ],

  // Persistent Node
  [
    "short-lived runner as persistent deployment",
    (w) =>
      void (row(w, "node-runtime").proofs["persistent-node-qualification"] = {
        kind: "hosted-run",
        repository: REPO,
        runId: 46057150465,
      }),
    /not \.github\/workflows\/persistent-node-external\.yml/,
  ],
  [
    "persistent run of another tuple",
    (w) => void (run(w, 950).title = "Strata 0.17.0 external persistent Node qualification"),
    /does not name Strata 1\.0\.0-rc\.0/,
  ],
  [
    "external qualification offered as the upgrade and rollback",
    (w) =>
      void (row(w, "node-runtime").proofs["persistent-node-upgrade-rollback"] = {
        kind: "hosted-run",
        repository: REPO,
        runId: 950,
      }),
    /not \.github\/workflows\/persistent-node-external-rollback\.yml/,
  ],
  [
    "persistent run off main",
    (w) => void (run(w, 950).headBranch = "feature"),
    /not on main's history/,
  ],
  [
    "persistent observation too short",
    edit(PERSISTENT_OBSERVATION, (r) => {
      r.probes = r.probes.slice(0, 4);
      r.end = r.probes.at(-1)!.at;
    }),
    /shorter than 7 days/,
  ],
  [
    "missing persistent rollback",
    (w) => void delete row(w, "release-rollback").proofs["persistent-node-upgrade-rollback"],
    /claims PASS without persistent-node-upgrade-rollback/,
  ],
];

describe("negative controls: one defect turns the GO world NO-GO", () => {
  it.each(NEGATIVE_CONTROLS)("%s", async (_label, mutate, pattern) => {
    const w = world(true);

    mutate(w);
    await expectNoGo(w, pattern);
  });
});

describe("package source equivalence", () => {
  const files: Record<string, Record<string, string>> = {
    a: {
      "packages/core/package.json": JSON.stringify({
        version: "0.2.2",
        devDependencies: { x: "1" },
        dependencies: { "@strata-sc/core": "0.2.2", y: "1" },
      }),
    },
    b: {
      "packages/core/package.json": JSON.stringify({
        version: "1.0.0",
        devDependencies: { x: "2" },
        dependencies: { "@strata-sc/core": "1.0.0", y: "1" },
      }),
    },
  };
  const read = (commit: string, path: string): string | null => files[commit]?.[path] ?? null;

  it("tolerates versions, internal pins, devDependencies and changelogs", () => {
    expect(
      unqualifiedSourceChanges(
        [
          "packages/core/package.json",
          "packages/core/CHANGELOG.md",
          "packages/h3/src/x.ts",
          "docs/a.md",
        ],
        "a",
        "b",
        ["packages/core"],
        { read },
      ),
    ).toEqual([]);
  });

  it("refuses a runtime dependency change", () => {
    files["b"]!["packages/core/package.json"] = JSON.stringify({
      version: "1.0.0",
      dependencies: { y: "2" },
    });
    expect(
      unqualifiedSourceChanges(["packages/core/package.json"], "a", "b", ["packages/core"], {
        read,
      }),
    ).toEqual(["packages/core/package.json"]);
  });

  it("keeps everything that ships besides those fields", () => {
    expect(shippedManifest(JSON.stringify({ version: "1", exports: { ".": "./a.js" } }))).toContain(
      "exports",
    );
  });
});

describe("consumer lockfiles", () => {
  const candidate = { rc: RC, packages: C.packages };

  it("accepts the exact tuple from npm", () => {
    expect(lockfileProblems(PNPM_LOCK, "pnpm-lock.yaml", candidate)).toEqual([]);
  });

  it("refuses a second Strata version", () => {
    const lock = `${PNPM_LOCK}\n  '@strata-sc/core@0.2.2':\n    resolution: {integrity: sha512-CCCC}\n`;

    expect(lockfileProblems(lock, "pnpm-lock.yaml", candidate).join()).toMatch(/0\.2\.2, not/);
  });

  const importer = (specifier: string, version: string): string =>
    `importers:\n  .:\n    dependencies:\n      '@strata-sc/core':\n        specifier: ${specifier}\n        version: ${version}\n${PNPM_LOCK}`;

  it("accepts exact importer entries", () => {
    expect(lockfileProblems(importer(RC, RC), "pnpm-lock.yaml", candidate)).toEqual([]);
  });

  it.each([
    ["a workspace dependency", importer("workspace:*", "link:../core"), /local path or workspace/],
    ["a linked importer", importer(RC, "link:../core"), /local path or workspace/],
    ["a range specifier", importer(`^${RC}`, RC), /depends on @strata-sc\/core as/],
    ["another resolved version", importer(RC, "0.2.2"), /-> 0\.2\.2/],
    [
      "a missing package",
      PNPM_LOCK.replace(`'@strata-sc/analog@${RC}'`, "'other@1.0.0'"),
      /does not install @strata-sc\/analog/,
    ],
    [
      "another version",
      PNPM_LOCK.replace(`'@strata-sc/core@${RC}'`, "'@strata-sc/core@1.0.0-rc.1'"),
      /1\.0\.0-rc\.1, not/,
    ],
  ])("refuses %s", (_label, lock, pattern) => {
    expect(lockfileProblems(lock, "pnpm-lock.yaml", candidate).join()).toMatch(pattern);
  });

  it("reads npm lockfiles and refuses non-registry tarballs", () => {
    const lock = JSON.stringify({
      packages: Object.fromEntries(
        NAMES.map((name) => [
          `node_modules/${name}`,
          {
            version: RC,
            integrity: C.packages[name]!.integrity,
            resolved: `https://registry.npmjs.org/${name}.tgz`,
          },
        ]),
      ),
    });

    expect(lockfileProblems(lock, "package-lock.json", candidate)).toEqual([]);
    expect(
      lockfileProblems(
        lock.replace("https://registry.npmjs.org/@strata-sc/core", "file:../core"),
        "package-lock.json",
        candidate,
      ).join(),
    ).toMatch(/not npm/);
    expect(lockfileProblems("{}", "yarn.lock", candidate).join()).toMatch(
      /not a pnpm or npm lockfile/,
    );
  });
});

describe("report output", () => {
  it("labels report mode as non-authorizing", async () => {
    const text = formatAssessment(await assess(world(false)), true);

    expect(text).toContain("REPORT ONLY");
    expect(text).toMatch(/PASS:\s+7\n\s+PARTIAL:\s+25\n\s+BLOCKED:\s+0\n\s+NOT RUN:\s+0/);
  });
});
