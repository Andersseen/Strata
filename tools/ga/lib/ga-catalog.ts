/**
 * What Strata 1.0 General Availability must prove (docs/specs/005-general-availability-readiness.md).
 *
 * The 32 criteria are the exit contract of docs/RELEASE-1.0.md, in its order and with its wording. This
 * catalog is code, not ledger data: tools/ga/ga-evidence.json records results against these ids and can
 * neither drop, add, reorder nor reclassify a criterion, and it cannot choose which proof a criterion
 * needs. Every criterion requires every one of its slots; a PASS with an empty or unverifiable slot is
 * a blocker.
 *
 * `wording` is checked against RELEASE-1.0.md on every run (lib/ga-contract.ts): the human document stays
 * authoritative, and a change to either side without the other is a NO-GO, never a silent redefinition.
 */

export type GaStatus = "PASS" | "PARTIAL" | "BLOCKED" | "NOT RUN";
export const GA_STATUSES: readonly GaStatus[] = ["PASS", "PARTIAL", "BLOCKED", "NOT RUN"];

/** What closes a criterion: used to rank the remaining blockers by what unblocks most. */
export type GaTrack =
  "external-consumer" | "persistent-node" | "cloudflare" | "maintainer-decision" | "repository";
export const TRACK_ORDER: readonly GaTrack[] = [
  "external-consumer",
  "persistent-node",
  "cloudflare",
  "maintainer-decision",
  "repository",
];

/**
 * The commit a Strata hosted run must be tied to.
 *
 *   rc-candidate    the qualified RC's candidate source, or a commit that differs from it by documentation only.
 *   rc-tuple        the harness that captured the published RC tuple, or a documentation-only descendant.
 *   rc-publication  the commit the RC was published from (documentation-only differences allowed).
 *   main            a workflow_dispatch on main whose commit this repository holds (persistent-node runs:
 *                   their tuple is named in the run title, and their target in a maintainer decision).
 *   consumer        the external consumer's adopted revision, exactly.
 */
export type RunBinding = "rc-candidate" | "rc-tuple" | "rc-publication" | "main" | "consumer";

export interface HostedRunSlot {
  readonly kind: "hosted-run";
  readonly source: "strata" | "consumer";
  /** Exact workflow path. Required for Strata runs; a consumer's is code-defined in APPROVED_CONSUMERS. */
  readonly workflow?: string;
  readonly events: readonly string[];
  /** Exact job names that must each conclude `success`, or "all": at least one job, every one `success`. */
  readonly jobs: readonly string[] | "all";
  /** Exact step names in those jobs; `skipped` fails. */
  readonly steps?: readonly string[];
  /** Each must appear in the run title. `{rc}` is the evaluated RC version. */
  readonly titleIncludes?: readonly string[];
  readonly binding: RunBinding;
}

/** A merged pull request of the maintainer. */
export interface DecisionSlot {
  readonly kind: "maintainer-decision";
  /**
   * `criterion-tick`: the merge commit is the one that ticked this criterion in RELEASE-1.0.md (unticked
   * at its first parent, ticked at the merge). Any other scope: the pull request body carries the line
   * `GA-Decision: <scope>`.
   */
  readonly scope: string;
}

export type SlotSpec =
  | HostedRunSlot
  | DecisionSlot
  /** The evaluated RC tuple as npm serves it: versions, integrity, provenance, internal pins. */
  | { readonly kind: "published-tuple" }
  /** The consumer's merged adoption pull request and the revision that contains it. */
  | { readonly kind: "consumer-adoption" }
  /** The consumer lockfile at its revision resolves the exact RC tuple from npm, integrity included. */
  | { readonly kind: "consumer-lockfile" }
  /** A GitHub deployment of the consumer revision to its allowlisted environment, last status `success`. */
  | { readonly kind: "deployment" }
  /**
   * Three GitHub deployments A -> B -> A in that environment: previous revision, adopted revision, previous
   * revision again. A workflow run or its artifacts (a rehearsal included) can never fill it.
   */
  | { readonly kind: "deployment-sequence" }
  /** A structured observation record under docs/evidence/ spanning at least `minDays`. */
  | {
      readonly kind: "observation";
      readonly subject: "consumer" | "persistent-node";
      readonly minDays: number;
    };

export interface Slot {
  readonly key: string;
  readonly evidence: string;
  readonly spec: SlotSpec;
}

export interface GaCriterion {
  readonly id: string;
  /** 1-based position in docs/RELEASE-1.0.md. */
  readonly criterion: number;
  readonly section:
    | "Framework"
    | "Server Components"
    | "Deployment"
    | "Quality and distribution"
    | "Real-world proof";
  /** The criterion's own words, as RELEASE-1.0.md states them (its evidence notes excluded). */
  readonly wording: string;
  readonly track: GaTrack;
  readonly slots: readonly Slot[];
}

// ---------------------------------------------------------------------------
// Fixed identities

export const GA_TARGET = "1.0.0";
export const GA_MAINTAINER = "Andersseen";
export const CONTRACT_PATH = "docs/RELEASE-1.0.md";

/**
 * External consumers whose evidence can count: the login that must merge their adoption, the branch it
 * merges into, the one workflow that is their consumer CI, and the one GitHub environment their
 * deployments must target. None of these can come from the ledger. A
 * replacement for ForgeCMS (criterion 30: "if replaced, record suitability and equivalent coverage") is a
 * reviewed change to this list, never a ledger entry.
 */
export interface ApprovedConsumer {
  readonly maintainer: string;
  readonly branch: string;
  readonly ciWorkflow: string;
  readonly deploymentEnvironment: string;
  /**
   * The only origin deployments and identity probes of this consumer may name. Null until the
   * maintainer approves one in review: no deployment evidence can verify before that.
   */
  readonly deploymentOrigin: string | null;
}

/** The approved external persistent Node origin; null until the maintainer approves one. */
export const PERSISTENT_NODE_ORIGIN: string | null = null;

export const APPROVED_CONSUMERS: Readonly<Record<string, ApprovedConsumer>> = {
  "Andersseen/ForgeCMS": {
    maintainer: "Andersseen",
    branch: "main",
    // Not ci.yml: ForgeCMS's general CI does not build or qualify the Strata consumer.
    ciWorkflow: ".github/workflows/strata-editorial.yml",
    // `production` already records the public website and demos, so the editorial app gets its own.
    deploymentEnvironment: "production-editorial",
    deploymentOrigin: null,
  },
};

/** Floors the gate enforces. An agreed objective (decision `observation-objectives`) can only be longer. */
export const CONSUMER_OBSERVATION_DAYS = 14;
export const PERSISTENT_NODE_OBSERVATION_DAYS = 7;

const CI = ".github/workflows/ci.yml";
const EXTENDED = ".github/workflows/extended.yml";
const RELEASE = ".github/workflows/release.yml";
const DEPLOYED = ".github/workflows/full-stack-deployed-cloudflare.yml";
/**
 * The persistent-Node qualification must come from the reviewed workflow that probes the target named in
 * the protected `persistent-node-production` environment. It deploys nothing, so it cannot prove an upgrade
 * or a rollback; the GitHub-hosted rehearsal in Extended is a short-lived runner and never counts.
 */
export const PERSISTENT_NODE_WORKFLOW = ".github/workflows/persistent-node-external.yml";
export const PERSISTENT_NODE_JOB = "Qualify the external persistent Node target";
export const PERSISTENT_NODE_STEP = "Run the external qualification";
/**
 * Reserved for a real upgrade and rollback of the persistent target. It does not exist yet, so nothing can
 * satisfy that slot until a reviewed change adds the workflow.
 */
export const PERSISTENT_NODE_ROLLBACK_WORKFLOW =
  ".github/workflows/persistent-node-external-rollback.yml";

const FROZEN_JOB = "Frozen release candidate (npm ci of the captured tree; Node + local workerd)";
const NODE_FROZEN_JOB =
  "Node production process (frozen candidate, Nitro node-server, hosted Linux)";

// ---------------------------------------------------------------------------
// Slots

const acceptance: Slot = {
  key: "acceptance",
  evidence: "The maintainer-merged pull request that ticked this criterion in RELEASE-1.0.md",
  spec: { kind: "maintainer-decision", scope: "criterion-tick" },
};
const decision = (scope: string, evidence: string): Slot => ({
  key: `decision:${scope}`,
  evidence,
  spec: { kind: "maintainer-decision", scope },
});
const publishedTuple: Slot = {
  key: "published-tuple",
  evidence:
    "The evaluated RC tuple read back from npm (integrity, provenance, exact internal pins)",
  spec: { kind: "published-tuple" },
};
const candidateCi: Slot = {
  key: "candidate-ci",
  evidence: "Aggregate CI Verify on the RC candidate's main push",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: CI,
    events: ["push"],
    jobs: ["Verify"],
    binding: "rc-candidate",
  },
};
const rcPublication: Slot = {
  key: "rc-publication",
  evidence: "The Release run that published the RC tuple and verified it from the registry",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: RELEASE,
    events: ["workflow_run"],
    jobs: ["Version or publish"],
    steps: [
      "Version PR or publish to npm",
      "Align npm dist-tags",
      "Verify npm registry, tags and GitHub Releases",
      "Verify @strata-sc/server-components from the npm registry",
    ],
    binding: "rc-publication",
  },
};
const rcFrozen: Slot = {
  key: "rc-frozen",
  evidence: "Extended: npm ci of the frozen published RC tuple (Node + local workerd)",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: EXTENDED,
    events: ["workflow_dispatch", "schedule"],
    jobs: [FROZEN_JOB],
    binding: "rc-tuple",
  },
};
const rcNode: Slot = {
  key: "rc-node-production",
  evidence: "Extended: Node production process of the frozen RC tuple on hosted Linux",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: EXTENDED,
    events: ["workflow_dispatch", "schedule"],
    jobs: [NODE_FROZEN_JOB],
    binding: "rc-tuple",
  },
};
const deployedRun = (key: string, source: string, evidence: string): Slot => ({
  key,
  evidence,
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: DEPLOYED,
    events: ["workflow_dispatch"],
    jobs: ["Deploy and qualify the full-stack app on Cloudflare Pages"],
    titleIncludes: [`(${source})`],
    binding: "rc-tuple",
  },
});
const rcDeployed = deployedRun(
  "rc-deployed",
  "registry",
  "The RC tuple from npm deployed to Cloudflare Pages and qualified",
);
const rcUpgrade = deployedRun(
  "rc-upgrade-rollback",
  "upgrade-rollback",
  "Deployed upgrade to the RC tuple and retained-artifact rollback on Cloudflare Pages",
);

const consumerAdoption: Slot = {
  key: "consumer-adoption",
  evidence: "The approved consumer's merged adoption pull request and the adopted revision",
  spec: { kind: "consumer-adoption" },
};
const consumerLockfile: Slot = {
  key: "consumer-lockfile",
  evidence: "The consumer lockfile at that revision resolves the exact RC tuple from npm",
  spec: { kind: "consumer-lockfile" },
};
const consumerCi: Slot = {
  key: "consumer-ci",
  evidence:
    "The consumer's own CI (e2e and bundle checks) on the adopted revision, every job success",
  spec: {
    kind: "hosted-run",
    source: "consumer",
    events: ["push"],
    jobs: "all",
    binding: "consumer",
  },
};
const consumerDeployment: Slot = {
  key: "consumer-deployment",
  evidence:
    "A deployment of the adopted revision to the consumer's allowlisted environment, last status success",
  spec: { kind: "deployment" },
};
const consumerObservation: Slot = {
  key: "consumer-observation",
  evidence: `An observation report of actual use over at least ${CONSUMER_OBSERVATION_DAYS} days`,
  spec: { kind: "observation", subject: "consumer", minDays: CONSUMER_OBSERVATION_DAYS },
};
const consumerRollback: Slot = {
  key: "consumer-rollback",
  evidence:
    "Three successful GitHub deployments A -> B -> A, B being the adopted revision (never a rehearsal run)",
  spec: { kind: "deployment-sequence" },
};

const persistentQualification: Slot = {
  key: "persistent-node-qualification",
  evidence: "External qualification of the persistent Node deployment running the RC tuple",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: PERSISTENT_NODE_WORKFLOW,
    events: ["workflow_dispatch"],
    jobs: [PERSISTENT_NODE_JOB],
    steps: [PERSISTENT_NODE_STEP],
    titleIncludes: ["Strata {rc} external persistent Node qualification"],
    binding: "main",
  },
};
const persistentUpgrade: Slot = {
  key: "persistent-node-upgrade-rollback",
  evidence: "Real upgrade and rollback on the persistent Node deployment",
  spec: {
    kind: "hosted-run",
    source: "strata",
    workflow: PERSISTENT_NODE_ROLLBACK_WORKFLOW,
    events: ["workflow_dispatch"],
    jobs: "all",
    titleIncludes: ["{rc}", "upgrade-rollback"],
    binding: "main",
  },
};
const persistentObservation: Slot = {
  key: "persistent-node-observation",
  evidence: `An observation report of the persistent deployment over at least ${PERSISTENT_NODE_OBSERVATION_DAYS} days`,
  spec: {
    kind: "observation",
    subject: "persistent-node",
    minDays: PERSISTENT_NODE_OBSERVATION_DAYS,
  },
};
const persistentTarget = decision(
  "persistent-node-deployment",
  "Maintainer record of the persistent target: identity, origin, Node 22 version, reverse proxy",
);
const persistentNode = [
  persistentTarget,
  persistentQualification,
  persistentUpgrade,
  persistentObservation,
];

const consumerProduction = [consumerAdoption, consumerLockfile, consumerCi, consumerDeployment];

// ---------------------------------------------------------------------------
// The 32 criteria of docs/RELEASE-1.0.md

const criterion = (
  n: number,
  id: string,
  section: GaCriterion["section"],
  track: GaTrack,
  wording: string,
  slots: readonly Slot[],
): GaCriterion => ({ id, criterion: n, section, wording, track, slots: [...slots, acceptance] });

export const GA_CRITERIA: readonly GaCriterion[] = [
  criterion(
    1,
    "public-api-stability",
    "Framework",
    "maintainer-decision",
    "Stable documented public API with supported member/inheritance/registration semantics.",
    [
      publishedTuple,
      decision(
        "api-stability-promise",
        "The stability promise for the installed public API inventory",
      ),
    ],
  ),
  criterion(
    2,
    "server-api-real-use",
    "Framework",
    "external-consumer",
    "Controllers, request inputs, validation, safe errors, providers/lifetimes and authorization are usable in real applications; the chosen guard/interceptor execution model is tested.",
    consumerProduction,
  ),
  criterion(
    3,
    "angular-analog-integration",
    "Framework",
    "external-consumer",
    "Angular/Analog integration and consumer compilation pass development and production checks through the documented supported extension points.",
    [
      rcFrozen,
      ...consumerProduction,
      decision("workerd-jit-limitation", "Disposition of the workerd JIT limitation (upstream)"),
    ],
  ),
  criterion(
    4,
    "no-legacy-decorators",
    "Framework",
    "repository",
    "Strata uses no legacy decorators, parameter decorators, `emitDecoratorMetadata` or `reflect-metadata`; compiler coexistence with Angular is demonstrated.",
    [publishedTuple],
  ),
  criterion(
    5,
    "package-independence",
    "Framework",
    "repository",
    "Core remains independent of H3/Angular/Nitro; packages each have an owned responsibility.",
    [publishedTuple],
  ),
  criterion(
    6,
    "native-h3-coexistence",
    "Framework",
    "maintainer-decision",
    "Native H3 routes and escape hatches coexist; internal RPC remains compatible with Analog server functions.",
    [
      rcFrozen,
      decision(
        "serverfn-workerd-limitation",
        "Disposition of Analog serverFn on workerd (upstream)",
      ),
    ],
  ),
  criterion(
    7,
    "graph-split",
    "Server Components",
    "repository",
    "Actual server/client graph split, including compiled implementation/template code.",
    [rcFrozen, rcDeployed],
  ),
  criterion(
    8,
    "server-code-excluded",
    "Server Components",
    "repository",
    "Server implementation excluded from every browser chunk, asset and public source map.",
    [rcFrozen, rcDeployed],
  ),
  criterion(
    9,
    "server-only-fail-closed",
    "Server Components",
    "maintainer-decision",
    "Server-only dependencies excluded transitively; direct, re-exported and dynamic illegal imports fail closed with useful diagnostics.",
    [
      rcFrozen,
      decision("no-unmarked", "Disposition of unmarked package dependencies (NO-UNMARKED)"),
    ],
  ),
  criterion(
    10,
    "interactive-descendants",
    "Server Components",
    "external-consumer",
    "Normal interactive Angular descendants are shipped and hydrated without shipping the server parent; DOM reuse and exactly-once events are asserted.",
    [rcDeployed, ...consumerProduction],
  ),
  criterion(
    11,
    "ssr-request-isolation",
    "Server Components",
    "external-consumer",
    "Initial SSR, direct URL loading and server-side service access work with request isolation.",
    [rcDeployed, ...consumerProduction, consumerObservation],
  ),
  criterion(
    12,
    "navigation-strategy",
    "Server Components",
    "external-consumer",
    "One navigation strategy is explicitly selected, documented and production-safe.",
    [
      ...consumerProduction,
      consumerObservation,
      decision("navigation-strategy", "Selection of the supported navigation strategy"),
    ],
  ),
  criterion(
    13,
    "hydration-defer-composition",
    "Server Components",
    "maintainer-decision",
    "Ordinary/incremental hydration and `@defer` coexist under documented composition rules, including nested/interacting boundaries and clear errors for unsupported shapes.",
    [rcFrozen, decision("defer-composition-rules", "The supported hydration and @defer shapes")],
  ),
  criterion(
    14,
    "serialization-version-skew",
    "Server Components",
    "maintainer-decision",
    "Serialization value set, limits, escaping, boundary identity and version-skew behavior are stable and tested. Services, arbitrary closures and secrets cannot cross implicitly.",
    [
      rcUpgrade,
      decision(
        "protocol-stability-promise",
        "The protocol v1/v2 and build-identity stability promise",
      ),
    ],
  ),
  criterion(
    15,
    "failure-behavior",
    "Server Components",
    "external-consumer",
    "Render, serialization, navigation and hydration failures have tested safe behavior; any streaming mode defines failure after headers, or streaming is explicitly unsupported.",
    [
      rcFrozen,
      ...consumerProduction,
      decision(
        "render-failure-default",
        "Disposition of the opt-in render-failure contract (HTTP 200 default)",
      ),
    ],
  ),
  criterion(
    16,
    "authorization-isolation",
    "Server Components",
    "external-consumer",
    "Authorization, direct payload access if present, tenant/cache isolation, error redaction and code/data-leak negative tests pass. Passing graph checks alone does not satisfy this item.",
    [rcDeployed, ...consumerProduction, consumerObservation],
  ),
  criterion(
    17,
    "production-fixture-deployed",
    "Deployment",
    "external-consumer",
    "Production fixture with controllers/services and Server Components deployed successfully.",
    [rcDeployed, ...consumerProduction],
  ),
  criterion(
    18,
    "node-runtime",
    "Deployment",
    "persistent-node",
    "Supported Node version and actual built server entry point validated.",
    [rcNode, ...persistentNode],
  ),
  criterion(
    19,
    "cloudflare-complete-path",
    "Deployment",
    "cloudflare",
    "Cloudflare deployment validated with the complete Analog SSR/component path; Workers execution, deployment shape, Nitro preset, compatibility date/flags and bindings are recorded.",
    [
      rcDeployed,
      decision(
        "cloudflare-complete-path",
        "Record of the deployed Workers shape, preset, compatibility date/flags and bindings",
      ),
      decision("workerd-jit-limitation", "Disposition of the workerd JIT limitation (upstream)"),
    ],
  ),
  criterion(
    20,
    "resources-cold-start",
    "Deployment",
    "cloudflare",
    "Resource use, cold start, concurrent requests, cancellation and cleanup measured; agreed service and bundle budgets pass on each claimed runtime.",
    [
      rcDeployed,
      decision(
        "cloudflare-cold-start-memory",
        "Disposition of Cloudflare cold start and isolate memory, which the platform does not measure",
      ),
      decision("no-disconnect", "Disposition of client-disconnect cancellation (NO-DISCONNECT)"),
      ...persistentNode,
    ],
  ),
  criterion(
    21,
    "release-rollback",
    "Deployment",
    "external-consumer",
    "Release/rollback procedure tested, including client assets from an older deployment.",
    [rcUpgrade, consumerAdoption, consumerRollback, persistentUpgrade],
  ),
  criterion(
    22,
    "test-suites",
    "Quality and distribution",
    "repository",
    "Unit, adapter, Angular/Analog integration, SSR, browser hydration and navigation tests pass.",
    [candidateCi, rcFrozen],
  ),
  criterion(
    23,
    "bundle-positive-controls",
    "Quality and distribution",
    "repository",
    "Production bundle assertions and adversarial leak detectors include positive controls.",
    [rcFrozen, rcDeployed],
  ),
  criterion(
    24,
    "compatibility-matrix",
    "Quality and distribution",
    "maintainer-decision",
    "Small explicit compatibility matrix with exact tested tuples, engine/peer ranges and CI links.",
    [rcFrozen, decision("angular-range", "The supported Angular range and qualified tuples at GA")],
  ),
  criterion(
    25,
    "clean-install",
    "Quality and distribution",
    "repository",
    "Published candidate installs cleanly outside the workspace; exports, declarations, dependency rewriting and documented consumer build instructions work.",
    [publishedTuple, rcPublication],
  ),
  criterion(
    26,
    "semver-migration-policy",
    "Quality and distribution",
    "maintainer-decision",
    "SemVer, prerelease handling, deprecation and migration policy documented; upgrades exercised.",
    [
      rcUpgrade,
      decision("post-1.0-semver-policy", "The post-1.0 SemVer, deprecation and migration policy"),
    ],
  ),
  criterion(
    27,
    "documentation-complete",
    "Quality and distribution",
    "maintainer-decision",
    "Public documentation, examples, error diagnostics and native H3 escape-hatch guidance complete.",
    [
      decision(
        "documentation-complete",
        "Review that documentation, examples and diagnostics are complete",
      ),
    ],
  ),
  criterion(
    28,
    "risk-dispositions",
    "Quality and distribution",
    "maintainer-decision",
    "Architectural/security blockers in RISKS have evidence-backed dispositions; no unresolved requirement is relabeled unsupported merely to pass the release audit.",
    [decision("risk-dispositions", "Evidence-backed dispositions of every RISKS blocker")],
  ),
  criterion(
    29,
    "real-application",
    "Real-world proof",
    "external-consumer",
    "At least one real application uses the production path: controllers/services, strict Server Components, interactive descendants and selected navigation strategy.",
    [...consumerProduction, consumerObservation],
  ),
  criterion(
    30,
    "forgecms-or-equivalent",
    "Real-world proof",
    "external-consumer",
    "Prefer ForgeCMS after controlled fixtures pass; if replaced, record suitability and equivalent coverage. Strata has no dependency on that application's APIs or schema.",
    [consumerAdoption, consumerLockfile],
  ),
  criterion(
    31,
    "consumer-operational-record",
    "Real-world proof",
    "external-consumer",
    "Record consumer revision, installed candidate, deployment, automated e2e/bundle evidence, actual operational use and agreed observation objectives/results. A fixture alone is not enough.",
    [
      ...consumerProduction,
      consumerObservation,
      decision("observation-objectives", "The agreed observation objectives and their results"),
    ],
  ),
  criterion(
    32,
    "consumer-migration-rollback",
    "Real-world proof",
    "external-consumer",
    "Consumer migration and rollback verified; material issues resolved and evidence rerun.",
    [
      consumerAdoption,
      consumerDeployment,
      consumerRollback,
      decision(
        "consumer-migration-rollback",
        "Review that consumer migration and rollback issues are resolved and evidence rerun",
      ),
    ],
  ),
];

/** True when a slot needs a real deployment outside this repository's CI. */
export const needsExternalDeployment = (criterion: GaCriterion): boolean =>
  criterion.slots.some(
    ({ spec }) =>
      spec.kind === "deployment" ||
      spec.kind === "deployment-sequence" ||
      (spec.kind === "hosted-run" && (spec.source === "consumer" || spec.binding === "main")),
  );

/** True when a slot needs an explicit maintainer decision beyond ticking the criterion. */
export const needsMaintainerDecision = (criterion: GaCriterion): boolean =>
  criterion.slots.some(
    ({ spec }) => spec.kind === "maintainer-decision" && spec.scope !== "criterion-tick",
  );

export const acceptedProofKinds = (criterion: GaCriterion): readonly SlotSpec["kind"][] => [
  ...new Set(criterion.slots.map(({ spec }) => spec.kind)),
];
