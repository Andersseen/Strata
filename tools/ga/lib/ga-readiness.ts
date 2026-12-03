import { checkRunIdentity, onlyDocumentation } from "../../release/lib/rc-readiness.ts";
import type { HostedRun } from "../../release/lib/rc-readiness.ts";
import type { RegistryReader } from "../../release/lib/registry.ts";

import {
  APPROVED_CONSUMERS,
  CONTRACT_PATH,
  GA_CRITERIA,
  GA_MAINTAINER,
  GA_STATUSES,
  GA_TARGET,
  TRACK_ORDER,
} from "./ga-catalog.ts";
import type {
  ApprovedConsumer,
  GaCriterion,
  GaStatus,
  GaTrack,
  HostedRunSlot,
  Slot,
  SlotSpec,
} from "./ga-catalog.ts";
import { contractProblems, tickOf } from "./ga-contract.ts";
import type {
  DeploymentDetail,
  GaGitFacts,
  GaHostedReader,
  PullRequestDetail,
} from "./ga-sources.ts";

/**
 * The General Availability go/no-go decision (docs/specs/005-general-availability-readiness.md). As in
 * the RC gate, a verdict is computed, not asserted: the ledger only says where to look. Every PASS is
 * re-read from GitHub, git and npm on each run, and anything that cannot be read is a blocker.
 */

export const GA_LEDGER_SCHEMA = 1;
export const GA_LEDGER_PATH = "tools/ga/ga-evidence.json";
export const RC_LEDGER_PATH = "tools/release/rc-evidence.json";

// ---------------------------------------------------------------------------
// Ledger

export type GaProof =
  | { readonly kind: "hosted-run"; readonly repository: string; readonly runId: number }
  | {
      readonly kind: "maintainer-decision";
      readonly pullRequest: number;
      readonly mergeSha: string;
      readonly scope: string;
    }
  | { readonly kind: "published-tuple" }
  | {
      readonly kind: "consumer-adoption";
      readonly repository: string;
      readonly pullRequest: number;
      readonly mergeSha: string;
      readonly revision: string;
    }
  | {
      readonly kind: "consumer-lockfile";
      readonly repository: string;
      readonly revision: string;
      readonly path: string;
    }
  | {
      readonly kind: "deployment";
      readonly repository: string;
      readonly deploymentId: number;
      readonly url: string;
    }
  | {
      readonly kind: "deployment-sequence";
      readonly repository: string;
      /** In order: the previous revision, the adopted revision, the rollback to the previous one. */
      readonly deploymentIds: readonly number[];
      readonly url: string;
    }
  | {
      readonly kind: "observation";
      readonly report: string;
      readonly start: string;
      readonly end: string;
    };

export interface GaRow {
  readonly id: string;
  /** Mirrors the catalog so the file reads on its own; a difference is an invalid ledger. */
  readonly criterion: number;
  readonly status: GaStatus;
  /** Keyed by catalog slot. A PASS needs every slot; other rows may record what exists so far. */
  readonly proofs: Readonly<Record<string, GaProof>>;
  /** Why the criterion is where it is. */
  readonly note: string;
  /** Repository documents that hold the narrative evidence (path, optionally `#anchor`). */
  readonly references: readonly string[];
}

/** The published release candidate whose artifacts would become 1.0.0. */
export interface GaCandidate {
  readonly rc: string;
  /** The RC ledger's candidate commit: the qualified package source. */
  readonly sourceSha: string;
  readonly publishSha: string;
  readonly harnessSha: string;
  readonly frozenId: string;
  readonly packages: Readonly<
    Record<string, { readonly version: string; readonly integrity: string }>
  >;
}

export interface GaLedger {
  readonly schema: typeof GA_LEDGER_SCHEMA;
  readonly target: typeof GA_TARGET;
  readonly candidate: GaCandidate;
  readonly criteria: readonly GaRow[];
}

const SHA = /^[0-9a-f]{40}$/;
const RC_VERSION = /^1\.0\.0-rc\.\d+$/;
const INTEGRITY = /^sha512-[A-Za-z0-9+/]+=*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const ROW_KEYS = ["criterion", "id", "note", "proofs", "references", "status"];
const CANDIDATE_KEYS = ["frozenId", "harnessSha", "packages", "publishSha", "rc", "sourceSha"];
const LEDGER_KEYS = ["candidate", "criteria", "schema", "target"];
const PROOF_KEYS: Record<GaProof["kind"], readonly string[]> = {
  "hosted-run": ["kind", "repository", "runId"],
  "maintainer-decision": ["kind", "mergeSha", "pullRequest", "scope"],
  "published-tuple": ["kind"],
  "consumer-adoption": ["kind", "mergeSha", "pullRequest", "repository", "revision"],
  "consumer-lockfile": ["kind", "path", "repository", "revision"],
  deployment: ["deploymentId", "kind", "repository", "url"],
  "deployment-sequence": ["deploymentIds", "kind", "repository", "url"],
  observation: ["end", "kind", "report", "start"],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const unknownKeys = (value: Record<string, unknown>, allowed: readonly string[]): string[] =>
  Object.keys(value).filter((key) => !allowed.includes(key));
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function proofProblems(label: string, proof: unknown, spec: SlotSpec): string[] {
  if (!isRecord(proof)) return [`${label} is not an object`];

  const kind = proof["kind"];

  if (kind !== spec.kind) return [`${label} needs ${spec.kind} proof, not ${String(kind)}`];

  const problems: string[] = [];
  const extra = unknownKeys(proof, PROOF_KEYS[spec.kind]);
  const missing = PROOF_KEYS[spec.kind].filter((key) => !(key in proof));

  if (extra.length > 0) problems.push(`${label} has unknown fields: ${extra.join(", ")}`);
  if (missing.length > 0) problems.push(`${label} lacks ${missing.join(", ")}`);
  for (const key of ["repository"]) {
    if (key in proof && (typeof proof[key] !== "string" || !REPOSITORY.test(proof[key]))) {
      problems.push(`${label}.${key} is not owner/name`);
    }
  }
  for (const key of ["runId", "pullRequest", "deploymentId"]) {
    if (key in proof && !isCount(proof[key])) problems.push(`${label}.${key} is not a positive id`);
  }
  if ("deploymentIds" in proof) {
    const ids = proof["deploymentIds"];

    if (!Array.isArray(ids) || ids.length !== 3 || !ids.every(isCount) || new Set(ids).size !== 3) {
      problems.push(`${label}.deploymentIds is not three distinct deployment ids (A, B, A)`);
    }
  }
  for (const key of ["mergeSha", "revision"]) {
    if (key in proof && (typeof proof[key] !== "string" || !SHA.test(proof[key]))) {
      problems.push(`${label}.${key} is not a full commit SHA`);
    }
  }
  for (const key of ["start", "end"]) {
    if (key in proof && (typeof proof[key] !== "string" || !DATE.test(proof[key]))) {
      problems.push(`${label}.${key} is not YYYY-MM-DD`);
    }
  }
  for (const key of ["scope", "path", "report", "url"]) {
    if (key in proof && (typeof proof[key] !== "string" || proof[key] === "")) {
      problems.push(`${label}.${key} is empty`);
    }
  }
  if (spec.kind === "maintainer-decision" && proof["scope"] !== spec.scope) {
    problems.push(`${label} must decide ${spec.scope}, it decides ${String(proof["scope"])}`);
  }

  return problems;
}

function rowProblems(row: unknown, seen: Set<string>): string[] {
  if (!isRecord(row)) return ["a criterion row is not an object"];

  const id = String(row["id"]);
  const spec = GA_CRITERIA.find((criterion) => criterion.id === row["id"]);

  if (typeof row["id"] !== "string" || !spec) return [`unknown criterion ${id}`];
  if (seen.has(id)) return [`duplicate criterion ${id}`];
  seen.add(id);

  const problems: string[] = [];
  const extra = unknownKeys(row, ROW_KEYS);

  if (extra.length > 0) problems.push(`${id} has unknown fields: ${extra.join(", ")}`);
  if (row["criterion"] !== spec.criterion) {
    problems.push(
      `${id} is criterion ${spec.criterion}, the ledger says ${String(row["criterion"])}`,
    );
  }
  if (!(GA_STATUSES as readonly unknown[]).includes(row["status"])) {
    problems.push(`${id} has an invalid status ${String(row["status"])}`);
  }
  if (typeof row["note"] !== "string" || row["note"].trim() === "") {
    problems.push(`${id} has no note`);
  }
  if (
    !Array.isArray(row["references"]) ||
    !row["references"].every((ref) => typeof ref === "string" && ref !== "")
  ) {
    problems.push(`${id} references are not a list of paths`);
  }

  const proofs = row["proofs"];

  if (!isRecord(proofs)) {
    problems.push(`${id} has no proofs object`);

    return problems;
  }
  for (const [key, proof] of Object.entries(proofs)) {
    const slot = spec.slots.find((candidate) => candidate.key === key);

    if (!slot) problems.push(`${id} has a proof for ${key}, which this criterion does not take`);
    else problems.push(...proofProblems(`${id}.${key}`, proof, slot.spec));
  }
  if (row["status"] === "PASS") {
    const missing = spec.slots.filter(({ key }) => !(key in proofs)).map(({ key }) => key);

    if (missing.length > 0) problems.push(`${id} claims PASS without ${missing.join(", ")}`);
  }

  return problems;
}

function candidateProblems(value: unknown, names: readonly string[]): string[] {
  if (!isRecord(value)) return ["candidate is not an object"];

  const problems: string[] = [];
  const extra = unknownKeys(value, CANDIDATE_KEYS);

  if (extra.length > 0) problems.push(`candidate has unknown fields: ${extra.join(", ")}`);
  if (typeof value["rc"] !== "string" || !RC_VERSION.test(value["rc"])) {
    problems.push("candidate.rc is not a 1.0.0-rc.N version");
  }
  for (const key of ["sourceSha", "publishSha", "harnessSha"]) {
    if (typeof value[key] !== "string" || !SHA.test(value[key])) {
      problems.push(`candidate.${key} is not a full commit SHA`);
    }
  }
  if (typeof value["frozenId"] !== "string" || value["frozenId"] === "") {
    problems.push("candidate.frozenId is missing");
  }

  const packages = isRecord(value["packages"]) ? value["packages"] : {};
  const stray = Object.keys(packages).filter((name) => !names.includes(name));

  if (stray.length > 0)
    problems.push(`candidate names packages outside the tuple: ${stray.join(", ")}`);
  for (const name of names) {
    const entry = packages[name];

    if (!isRecord(entry) || entry["version"] !== value["rc"]) {
      problems.push(`candidate ${name} is not at ${String(value["rc"])}`);
    } else if (typeof entry["integrity"] !== "string" || !INTEGRITY.test(entry["integrity"])) {
      problems.push(`candidate has no sha512 integrity of ${name}`);
    }
  }

  return problems;
}

/** Structure only: every criterion exactly once, nothing the catalog does not allow. */
export function gaLedgerProblems(value: unknown, packageNames: readonly string[]): string[] {
  if (!isRecord(value)) return ["ledger is not an object"];

  const problems: string[] = [];
  const extra = unknownKeys(value, LEDGER_KEYS);

  if (extra.length > 0) problems.push(`ledger has unknown fields: ${extra.join(", ")}`);
  if (value["schema"] !== GA_LEDGER_SCHEMA)
    problems.push(`ledger schema is not ${GA_LEDGER_SCHEMA}`);
  if (value["target"] !== GA_TARGET) problems.push(`ledger target is not ${GA_TARGET}`);
  problems.push(...candidateProblems(value["candidate"], packageNames));

  if (!Array.isArray(value["criteria"])) {
    problems.push("ledger has no criteria");

    return problems;
  }

  const rows = value["criteria"] as unknown[];
  const seen = new Set<string>();

  problems.push(...rows.flatMap((row) => rowProblems(row, seen)));
  for (const { id } of GA_CRITERIA) {
    if (!seen.has(id)) problems.push(`criterion ${id} is missing from the ledger`);
  }
  if (rows.length !== GA_CRITERIA.length) {
    problems.push(`ledger has ${rows.length} criteria, the catalog ${GA_CRITERIA.length}`);
  }
  rows.forEach((row, index) => {
    if (isRecord(row) && row["id"] !== GA_CRITERIA[index]?.id && seen.has(String(row["id"]))) {
      problems.push(`criterion ${String(row["id"])} is out of RELEASE-1.0.md order`);
    }
  });

  return problems;
}

// ---------------------------------------------------------------------------
// Package source and manifests

export interface LocalManifest {
  readonly name: string;
  readonly version: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

/**
 * A manifest with what versioning writes taken out, and devDependencies: npm never installs those for a
 * consumer and they ship no code. Everything else in a package directory must be byte-identical.
 */
export function shippedManifest(source: string): string {
  const manifest = JSON.parse(source) as Record<string, unknown>;

  delete manifest["version"];
  delete manifest["devDependencies"];
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    const dependencies = manifest[field];

    if (!isRecord(dependencies)) continue;
    for (const name of Object.keys(dependencies)) {
      if (name.startsWith("@strata-sc/")) delete dependencies[name];
    }
  }

  return JSON.stringify(manifest);
}

/** Package paths that change what a consumer would install compared with the qualified candidate. */
export function unqualifiedSourceChanges(
  changed: readonly string[],
  from: string,
  to: string,
  packageDirs: readonly string[],
  git: Pick<GaGitFacts, "read">,
): string[] {
  return changed
    .filter((path) => packageDirs.some((dir) => path.startsWith(`${dir}/`)))
    .filter((path) => {
      if (/\/CHANGELOG\.md$/.test(path)) return false;
      if (!/^packages\/[^/]+\/package\.json$/.test(path)) return true;

      const before = git.read(from, path);
      const after = git.read(to, path);

      try {
        return (
          before === null || after === null || shippedManifest(before) !== shippedManifest(after)
        );
      } catch {
        return true;
      }
    });
}

// ---------------------------------------------------------------------------
// Consumer lockfiles

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** The lockfile must resolve exactly the evaluated tuple from npm: no link, file, workspace or second version. */
export function lockfileProblems(
  content: string,
  path: string,
  candidate: Pick<GaCandidate, "rc" | "packages">,
): string[] {
  const problems: string[] = [];

  if (path.endsWith("package-lock.json")) {
    let lock: unknown;

    try {
      lock = JSON.parse(content);
    } catch {
      return [`${path} is not JSON`];
    }

    const packages = isRecord(lock) && isRecord(lock["packages"]) ? lock["packages"] : {};

    for (const [name, expected] of Object.entries(candidate.packages)) {
      const entries = Object.entries(packages).filter(([key]) =>
        key.endsWith(`node_modules/${name}`),
      );

      if (entries.length === 0) problems.push(`${path} does not install ${name}`);
      for (const [key, entry] of entries) {
        if (!isRecord(entry)) continue;
        if (entry["link"] === true) problems.push(`${path} links ${key} instead of installing it`);
        if (entry["version"] !== candidate.rc) {
          problems.push(
            `${path} installs ${name}@${String(entry["version"])}, not ${candidate.rc}`,
          );
        }
        if (entry["integrity"] !== expected.integrity) {
          problems.push(`${path} records ${name} integrity ${String(entry["integrity"])}`);
        }
        if (
          typeof entry["resolved"] !== "string" ||
          !entry["resolved"].startsWith("https://registry.npmjs.org/")
        ) {
          problems.push(`${path} resolves ${name} from ${String(entry["resolved"])}, not npm`);
        }
      }
    }

    return problems;
  }

  if (!path.endsWith("pnpm-lock.yaml")) return [`${path} is not a pnpm or npm lockfile`];

  for (const [name, expected] of Object.entries(candidate.packages)) {
    // Importer entries: what each project asks for and gets. Both must be the exact candidate.
    const importer = new RegExp(
      `^\\s+'?${escape(name)}'?:\\s*\\n\\s+specifier: (.+)\\n\\s+version: (.+)$`,
      "gm",
    );

    for (const [, specifier, version] of content.matchAll(importer)) {
      if (/^(link|file|workspace):/.test(specifier!) || /^(link|file|workspace):/.test(version!)) {
        problems.push(`${path} resolves ${name} from a local path or workspace`);
      } else if (specifier !== candidate.rc || version!.split("(")[0] !== candidate.rc) {
        problems.push(`${path} depends on ${name} as ${specifier} -> ${version!.split("(")[0]}`);
      }
    }

    const key = new RegExp(
      `^ {2}'?${escape(name)}@([^':(\\s]+)'?:\\s*\\n\\s+resolution: \\{([^}]*)\\}`,
      "gm",
    );
    const entries = [...content.matchAll(key)];
    const local = new RegExp(`${escape(name)}[^\\n]*(link:|file:|workspace:)`);

    if (local.test(content))
      problems.push(`${path} resolves ${name} from a local path or workspace`);
    if (entries.length === 0) problems.push(`${path} does not install ${name}`);
    for (const [, version, resolution] of entries) {
      if (version !== candidate.rc)
        problems.push(`${path} installs ${name}@${version}, not ${candidate.rc}`);
      if (!resolution!.includes(`integrity: ${expected.integrity}`)) {
        problems.push(`${path} records another integrity for ${name}@${version}`);
      }
      if (/tarball:|directory:/.test(resolution!)) {
        problems.push(`${path} resolves ${name}@${version} outside the npm registry`);
      }
    }
  }

  return problems;
}

// ---------------------------------------------------------------------------
// Assessment

export interface GaFacts {
  /** Parsed JSON: validated here, because a caller must not be able to skip that. */
  readonly ledger: unknown;
  /** tools/release/rc-evidence.json, parsed. */
  readonly rcLedger: unknown;
  /** docs/RELEASE-1.0.md as committed at the assessed commit. */
  readonly contract: string;
  /** On the commit that is about to publish: manifests must already be the GA target. */
  readonly publishing: boolean;
  readonly repository: string;
  readonly packages: readonly { readonly name: string; readonly dir: string }[];
  readonly manifests: readonly LocalManifest[];
  readonly git: GaGitFacts;
  readonly hosted: GaHostedReader;
  readonly readRegistry: RegistryReader;
  /** The existing RC post-publication gate, run on the RC ledger. */
  readonly rcPost: () => Promise<{
    readonly verdict: "GO" | "NO-GO";
    readonly blockers: readonly { readonly id: string; readonly reason: string }[];
  }>;
  readonly now: Date;
}

export interface GaBlocker {
  /** 0 invalid ledger or contract, 1 candidate identity, 2 a PASS that does not verify, 3 BLOCKED, 4 NOT RUN, 5 PARTIAL. */
  readonly severity: number;
  readonly id: string;
  readonly criterion?: number;
  readonly track?: GaTrack;
  readonly reason: string;
}

export interface GaAssessment {
  readonly verdict: "GO" | "NO-GO";
  readonly target: string;
  readonly rc: string | null;
  /** Null when the ledger is too broken to count. */
  readonly counts: Readonly<Record<GaStatus, number>> | null;
  /** Ranked: severity, then what unblocks most, then criterion order. */
  readonly blockers: readonly GaBlocker[];
  /** Verified PASS criteria. */
  readonly verified: readonly string[];
}

const SEVERITY: Record<GaStatus, number> = { PASS: 2, BLOCKED: 3, "NOT RUN": 4, PARTIAL: 5 };
const DAY = 86_400_000;

function rank(blockers: GaBlocker[]): GaBlocker[] {
  const track = (blocker: GaBlocker): number =>
    blocker.track ? TRACK_ORDER.indexOf(blocker.track) : -1;

  return blockers.sort(
    (a, b) =>
      a.severity - b.severity ||
      track(a) - track(b) ||
      (a.criterion ?? 0) - (b.criterion ?? 0) ||
      a.id.localeCompare(b.id),
  );
}

/** Reads each hosted fact once per assessment, so every slot sees the same answer. */
function memoize(hosted: GaHostedReader): GaHostedReader {
  const cache = new Map<string, Promise<unknown>>();
  const once = <T>(key: string, read: () => Promise<T>): Promise<T> => {
    if (!cache.has(key)) cache.set(key, read());

    return cache.get(key) as Promise<T>;
  };

  return {
    run: (r, id) => once(`run:${r}:${id}`, () => hosted.run(r, id)),
    pullRequest: (r, n) => once(`pr:${r}:${n}`, () => hosted.pullRequest(r, n)),
    file: (r, ref, p) => once(`file:${r}:${ref}:${p}`, () => hosted.file(r, ref, p)),
    ancestry: (r, b, h) => once(`cmp:${r}:${b}:${h}`, () => hosted.ancestry(r, b, h)),
    deployment: (r, id) => once(`dep:${r}:${id}`, () => hosted.deployment(r, id)),
  };
}

interface Context {
  readonly facts: GaFacts;
  readonly hosted: GaHostedReader;
  readonly head: string;
  readonly candidate: GaCandidate;
  /** Problems of the published tuple on npm, read once. */
  readonly tuple: readonly string[];
}

interface Consumer {
  readonly repository: string;
  readonly revision: string;
  readonly approved: ApprovedConsumer;
}

function runProblems(
  run: HostedRun,
  spec: HostedRunSlot,
  repository: string,
  context: Context,
  consumer: Consumer | null,
): string[] {
  const problems: string[] = [];
  const add = (reason: string): void => {
    problems.push(reason);
  };

  const workflow =
    spec.source === "consumer" ? consumer?.approved.ciWorkflow : (spec.workflow ?? undefined);

  if (workflow) {
    checkRunIdentity(
      run,
      {
        kind: "hosted-run",
        workflow,
        events: spec.events,
        jobs: spec.jobs === "all" ? [] : spec.jobs,
        ...(spec.steps ? { steps: spec.steps } : {}),
      },
      repository,
      add,
    );
  } else {
    add(`run ${run.id} has no code-defined workflow to be checked against`);
  }
  if (run.status !== "completed" || run.conclusion !== "success") {
    add(`run ${run.id} is ${run.status}/${run.conclusion ?? "none"}, not a success`);
  }
  if (spec.jobs === "all") {
    if (run.jobs.length === 0) add(`run ${run.id} has no jobs`);
    for (const job of run.jobs) {
      if (job.status !== "completed" || job.conclusion !== "success") {
        add(`run ${run.id} job "${job.name}" is ${job.status}/${job.conclusion ?? "none"}`);
      }
    }
  }
  for (const fragment of spec.titleIncludes ?? []) {
    const wanted = fragment.replace("{rc}", context.candidate.rc);

    if (!run.title.includes(wanted)) add(`run ${run.id} ("${run.title}") does not name ${wanted}`);
  }

  // Binding: which commit the run may describe.
  const { git } = context.facts;
  const anchor =
    spec.binding === "rc-candidate"
      ? context.candidate.sourceSha
      : spec.binding === "rc-tuple"
        ? context.candidate.harnessSha
        : spec.binding === "rc-publication"
          ? context.candidate.publishSha
          : null;

  if (anchor) {
    const changed = git.changedPaths(run.headSha, anchor);

    if (changed === null)
      add(`run ${run.id} commit ${run.headSha} is not in this repository's history`);
    else if (!onlyDocumentation(changed)) {
      add(
        `run ${run.id} ran on ${run.headSha}, which differs from the ${spec.binding} ${anchor} in more than documentation`,
      );
    }
  } else if (spec.binding === "main") {
    if (run.headBranch !== "main" || !git.isAncestor(run.headSha, context.head)) {
      add(`run ${run.id} is not on main's history (${run.headBranch} ${run.headSha})`);
    }
  } else if (spec.binding === "consumer") {
    if (!consumer) add(`run ${run.id} needs a verified consumer adoption in the same criterion`);
    else {
      if (run.headSha !== consumer.revision) {
        add(`run ${run.id} ran on ${run.headSha}, not the adopted revision ${consumer.revision}`);
      }
      if (run.headBranch !== consumer.approved.branch) {
        add(`run ${run.id} ran on ${run.headBranch}, not ${consumer.approved.branch}`);
      }
    }
  }

  return problems;
}

async function decisionProblems(
  proof: Extract<GaProof, { kind: "maintainer-decision" }>,
  criterion: GaCriterion,
  context: Context,
): Promise<string[]> {
  const { git } = context.facts;
  const pull: PullRequestDetail = await context.hosted.pullRequest(
    context.facts.repository,
    proof.pullRequest,
  );
  const problems: string[] = [];
  const label = `pull request #${proof.pullRequest}`;

  if (!pull.merged || pull.mergeSha === null) return [`${label} is not merged`];
  if (pull.mergedBy !== GA_MAINTAINER)
    problems.push(`${label} was merged by ${pull.mergedBy ?? "nobody"}, not ${GA_MAINTAINER}`);
  if (pull.draft) problems.push(`${label} is a draft`);
  if (pull.baseRef !== "main") problems.push(`${label} merged into ${pull.baseRef}, not main`);
  if (pull.mergeSha !== proof.mergeSha) {
    problems.push(`${label} merged as ${pull.mergeSha}, the ledger records ${proof.mergeSha}`);
  }
  if (!git.isAncestor(pull.mergeSha, context.head)) {
    problems.push(`${label} merge ${pull.mergeSha} is not in the assessed commit's history`);
  }

  if (proof.scope === "criterion-tick") {
    const parent = git.parent(pull.mergeSha);
    const after = tickOf(git.read(pull.mergeSha, CONTRACT_PATH), criterion);
    const before = parent === null ? null : tickOf(git.read(parent, CONTRACT_PATH), criterion);

    if (after !== true)
      problems.push(`${label} does not tick criterion ${criterion.criterion} in ${CONTRACT_PATH}`);
    else if (before !== false) {
      problems.push(`${label} is not the change that ticked criterion ${criterion.criterion}`);
    }
  } else if (!new RegExp(`^GA-Decision:\\s*${escape(proof.scope)}\\s*$`, "m").test(pull.body)) {
    problems.push(`${label} does not record "GA-Decision: ${proof.scope}" in its description`);
  }

  return problems;
}

async function consumerAdoption(
  proof: Extract<GaProof, { kind: "consumer-adoption" }>,
  context: Context,
): Promise<{ readonly consumer: Consumer | null; readonly problems: string[] }> {
  const approved = APPROVED_CONSUMERS[proof.repository];

  if (proof.repository === context.facts.repository) {
    return { consumer: null, problems: ["Strata itself is not an external consumer"] };
  }
  if (!approved) {
    return {
      consumer: null,
      problems: [
        `${proof.repository} is not an approved consumer (APPROVED_CONSUMERS; criterion 30)`,
      ],
    };
  }

  const pull = await context.hosted.pullRequest(proof.repository, proof.pullRequest);
  const problems: string[] = [];
  const label = `${proof.repository}#${proof.pullRequest}`;

  if (!pull.merged || pull.mergeSha === null)
    return { consumer: null, problems: [`${label} is not merged`] };
  if (pull.mergedBy !== approved.maintainer)
    problems.push(
      `${label} was merged by ${pull.mergedBy ?? "nobody"}, not ${approved.maintainer}`,
    );
  if (pull.draft) problems.push(`${label} is a draft`);
  if (pull.baseRef !== approved.branch)
    problems.push(`${label} merged into ${pull.baseRef}, not ${approved.branch}`);
  if (pull.mergeSha !== proof.mergeSha)
    problems.push(`${label} merged as ${pull.mergeSha}, the ledger records ${proof.mergeSha}`);

  const contains = await context.hosted.ancestry(proof.repository, pull.mergeSha, proof.revision);
  const onBranch = await context.hosted.ancestry(proof.repository, proof.revision, approved.branch);

  if (contains !== "identical" && contains !== "ahead") {
    problems.push(`revision ${proof.revision} does not contain the adoption merge (${contains})`);
  }
  if (onBranch !== "identical" && onBranch !== "ahead") {
    problems.push(
      `revision ${proof.revision} is not on ${proof.repository} ${approved.branch} (${onBranch})`,
    );
  }

  return {
    consumer:
      problems.length === 0
        ? { repository: proof.repository, revision: proof.revision, approved }
        : null,
    problems,
  };
}

/** What every deployment that counts must be, whatever revision it carries. */
function targetProblems(deployment: DeploymentDetail, url: string, consumer: Consumer): string[] {
  const problems: string[] = [];
  const latest = deployment.statuses[0];
  const environment = consumer.approved.deploymentEnvironment;
  const label = `deployment ${deployment.id}`;

  if (deployment.repository !== consumer.repository) {
    problems.push(
      `${label} belongs to ${deployment.repository || "no repository"}, not ${consumer.repository}`,
    );
  }
  if (deployment.environment !== environment) {
    problems.push(`${label} is to ${deployment.environment}, not ${environment}`);
  }
  if (latest?.state !== "success") {
    problems.push(`${label} last status is ${latest?.state ?? "absent"}`);
  }
  if (!url.startsWith("https://") || latest?.environmentUrl !== url) {
    problems.push(
      `${label} serves ${latest?.environmentUrl || "no URL"}, the ledger says ${url} (https required)`,
    );
  }

  return problems;
}

function deploymentProblems(
  deployment: DeploymentDetail,
  proof: Extract<GaProof, { kind: "deployment" }>,
  consumer: Consumer,
): string[] {
  const problems = targetProblems(deployment, proof.url, consumer);

  if (deployment.sha !== consumer.revision) {
    problems.push(
      `deployment ${deployment.id} deployed ${deployment.sha}, not the adopted revision`,
    );
  }

  return problems;
}

/** A -> B -> A on one environment and URL: the previous revision, the adopted one, the previous one again. */
function sequenceProblems(
  deployments: readonly DeploymentDetail[],
  proof: Extract<GaProof, { kind: "deployment-sequence" }>,
  consumer: Consumer,
): string[] {
  const [first, middle, last] = deployments as [
    DeploymentDetail,
    DeploymentDetail,
    DeploymentDetail,
  ];
  const problems = deployments.flatMap((deployment, index) => [
    ...targetProblems(deployment, proof.url, consumer),
    ...(deployment.id === proof.deploymentIds[index]
      ? []
      : [`GitHub answered deployment ${deployment.id} for ${proof.deploymentIds[index]}`]),
  ]);

  if (middle.sha !== consumer.revision) {
    problems.push(`the middle deployment is ${middle.sha}, not the adopted revision`);
  }
  if (first.sha !== last.sha) {
    problems.push(`the rollback deployed ${last.sha}, not the retained previous ${first.sha}`);
  }
  if (first.sha === middle.sha) {
    problems.push("the previous revision is the adopted revision: nothing was upgraded");
  }

  const [a, b, c] = deployments.map(({ createdAt }) => Date.parse(createdAt)) as [
    number,
    number,
    number,
  ];

  if (!(a < b && b < c)) {
    problems.push(
      `the deployments are not chronological: ${deployments.map((d) => d.createdAt || "?").join(", ")}`,
    );
  }

  return problems;
}

function observationProblems(
  proof: Extract<GaProof, { kind: "observation" }>,
  spec: Extract<SlotSpec, { kind: "observation" }>,
  context: Context,
  consumer: Consumer | null,
): string[] {
  const problems: string[] = [];
  const start = Date.parse(`${proof.start}T00:00:00Z`);
  const end = Date.parse(`${proof.end}T00:00:00Z`);

  if (Number.isNaN(start) || Number.isNaN(end)) return ["observation dates are not real dates"];
  if ((end - start) / DAY < spec.minDays) {
    problems.push(`observation ${proof.start}..${proof.end} is shorter than ${spec.minDays} days`);
  }
  if (end > context.facts.now.getTime())
    problems.push(`observation ends in the future (${proof.end})`);
  if (!proof.report.startsWith("docs/"))
    problems.push(`observation report ${proof.report} is not under docs/`);

  const report = context.facts.git.read(context.head, proof.report);

  if (report === null) return [...problems, `observation report ${proof.report} is not committed`];
  for (const needle of [proof.start, proof.end, context.candidate.rc]) {
    if (!report.includes(needle)) problems.push(`observation report does not state ${needle}`);
  }
  if (spec.subject === "consumer") {
    if (!consumer)
      problems.push("observation of a consumer needs a verified adoption in the same criterion");
    else if (!report.includes(consumer.revision)) {
      problems.push(`observation report does not name revision ${consumer.revision}`);
    }
  }

  return problems;
}

async function slotProblems(
  slot: Slot,
  proof: GaProof,
  criterion: GaCriterion,
  context: Context,
  consumer: Consumer | null,
): Promise<string[]> {
  const { spec } = slot;

  try {
    switch (spec.kind) {
      case "published-tuple":
        return [...context.tuple];
      case "maintainer-decision":
        return await decisionProblems(
          proof as Extract<GaProof, { kind: "maintainer-decision" }>,
          criterion,
          context,
        );
      case "hosted-run": {
        const { repository, runId } = proof as Extract<GaProof, { kind: "hosted-run" }>;
        const expected = spec.source === "strata" ? context.facts.repository : consumer?.repository;

        if (!expected)
          return [`run ${runId} needs a verified consumer adoption in the same criterion`];
        if (repository !== expected)
          return [`run ${runId} is recorded in ${repository}, not ${expected}`];

        return runProblems(
          await context.hosted.run(repository, runId),
          spec,
          repository,
          context,
          consumer,
        );
      }
      case "consumer-adoption":
        return []; // verified first, by assessCriterion
      case "consumer-lockfile": {
        const lock = proof as Extract<GaProof, { kind: "consumer-lockfile" }>;

        if (!consumer)
          return ["the lockfile needs a verified consumer adoption in the same criterion"];
        if (lock.repository !== consumer.repository || lock.revision !== consumer.revision) {
          return [
            `the lockfile is read from ${lock.repository}@${lock.revision}, not the adopted revision`,
          ];
        }

        const content = await context.hosted.file(lock.repository, lock.revision, lock.path);

        return content === null
          ? [`${lock.path} does not exist at ${lock.revision}`]
          : lockfileProblems(content, lock.path, context.candidate);
      }
      case "deployment": {
        const deployment = proof as Extract<GaProof, { kind: "deployment" }>;

        if (!consumer)
          return ["the deployment needs a verified consumer adoption in the same criterion"];
        if (deployment.repository !== consumer.repository) {
          return [`deployment is recorded in ${deployment.repository}, not ${consumer.repository}`];
        }

        return deploymentProblems(
          await context.hosted.deployment(deployment.repository, deployment.deploymentId),
          deployment,
          consumer,
        );
      }
      case "deployment-sequence": {
        const sequence = proof as Extract<GaProof, { kind: "deployment-sequence" }>;

        if (!consumer)
          return ["the rollback needs a verified consumer adoption in the same criterion"];
        if (sequence.repository !== consumer.repository) {
          return [`rollback is recorded in ${sequence.repository}, not ${consumer.repository}`];
        }

        return sequenceProblems(
          await Promise.all(
            sequence.deploymentIds.map((id) => context.hosted.deployment(sequence.repository, id)),
          ),
          sequence,
          consumer,
        );
      }
      case "observation":
        return observationProblems(
          proof as Extract<GaProof, { kind: "observation" }>,
          spec,
          context,
          consumer,
        );
    }
  } catch (error) {
    return [`proof could not be read: ${error instanceof Error ? error.message : String(error)}`];
  }
}

async function assessCriterion(
  criterion: GaCriterion,
  row: GaRow,
  context: Context,
  block: (blocker: GaBlocker) => void,
): Promise<boolean> {
  const base = { id: criterion.id, criterion: criterion.criterion, track: criterion.track };
  const failures: string[] = [];
  let consumer: Consumer | null = null;

  const adoption = row.proofs["consumer-adoption"];

  if (adoption?.kind === "consumer-adoption") {
    try {
      const result = await consumerAdoption(adoption, context);

      consumer = result.consumer;
      failures.push(...result.problems.map((problem) => `consumer-adoption: ${problem}`));
    } catch (error) {
      failures.push(`consumer-adoption: proof could not be read: ${String(error)}`);
    }
  }

  for (const slot of criterion.slots) {
    const proof = row.proofs[slot.key];

    if (!proof || slot.key === "consumer-adoption") continue;
    for (const problem of await slotProblems(slot, proof, criterion, context, consumer)) {
      failures.push(`${slot.key}: ${problem}`);
    }
  }

  const missing = criterion.slots.filter(({ key }) => !(key in row.proofs)).map(({ key }) => key);

  if (row.status === "PASS") {
    for (const failure of failures)
      block({ ...base, severity: SEVERITY.PASS, reason: `PASS does not verify: ${failure}` });

    return failures.length === 0;
  }

  // A recorded proof that does not verify is a ledger error even before the criterion is claimed.
  for (const failure of failures)
    block({ ...base, severity: 2, reason: `recorded proof does not verify: ${failure}` });
  block({
    ...base,
    severity: SEVERITY[row.status],
    reason: `${row.status}: ${row.note}${missing.length > 0 ? ` [needs ${missing.join(", ")}]` : ""}`,
  });

  return false;
}

async function tupleProblems(context: Omit<Context, "tuple">): Promise<string[]> {
  const { candidate } = context;
  const problems: string[] = [];

  for (const { name } of context.facts.packages) {
    const expected = candidate.packages[name]!;

    try {
      const lookup = await context.facts.readRegistry(name, expected.version);
      const published = lookup.status === "found" ? lookup.versions[expected.version] : undefined;

      if (!published) {
        problems.push(`${name}@${expected.version} is not on npm`);
        continue;
      }
      if (!published.dist) problems.push(`${name}@${expected.version} has no dist metadata`);
      else {
        if (published.dist.integrity !== expected.integrity) {
          problems.push(
            `${name}@${expected.version}: npm serves ${published.dist.integrity}, the candidate is ${expected.integrity}`,
          );
        }
        if (!published.dist.provenance)
          problems.push(`${name}@${expected.version} has no provenance attestation`);
      }
      for (const [dep, range] of Object.entries(published.dependencies)) {
        if (dep.startsWith("@strata-sc/") && range !== candidate.rc) {
          problems.push(
            `${name}@${expected.version} depends on ${dep}@${range}, not the tuple's ${candidate.rc}`,
          );
        }
      }
    } catch (error) {
      problems.push(
        `registry unreadable for ${name}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return problems;
}

/** The GA candidate must be exactly the published tuple the RC ledger qualified. */
function rcLedgerProblems(
  rcLedger: unknown,
  candidate: GaCandidate,
  names: readonly string[],
): string[] {
  if (!isRecord(rcLedger)) return ["the RC ledger is not an object"];

  const problems: string[] = [];
  const published = isRecord(rcLedger["published"]) ? rcLedger["published"] : null;
  const rcCandidate = isRecord(rcLedger["candidate"]) ? rcLedger["candidate"] : null;

  if (rcLedger["target"] !== candidate.rc) {
    problems.push(
      `the RC ledger is for ${String(rcLedger["target"])}, the GA candidate is ${candidate.rc}`,
    );
  }
  if (rcCandidate?.["sha"] !== candidate.sourceSha) {
    problems.push(
      `the RC ledger's candidate is ${String(rcCandidate?.["sha"])}, not ${candidate.sourceSha}`,
    );
  }
  if (!published) return [...problems, `the RC ledger records no published ${candidate.rc}`];
  for (const key of ["publishSha", "harnessSha", "frozenId"] as const) {
    if (published[key] !== candidate[key]) {
      problems.push(
        `the RC ledger's published.${key} is ${String(published[key])}, not ${candidate[key]}`,
      );
    }
  }

  const packages = isRecord(published["packages"]) ? published["packages"] : {};

  for (const name of names) {
    const entry = packages[name];
    const expected = candidate.packages[name];

    if (
      !isRecord(entry) ||
      entry["version"] !== expected?.version ||
      entry["integrity"] !== expected?.integrity
    ) {
      problems.push(`the RC ledger's published ${name} differs from the GA candidate`);
    }
  }

  return problems;
}

function manifestProblems(
  manifests: readonly LocalManifest[],
  candidate: GaCandidate,
  publishing: boolean,
): string[] {
  const problems: string[] = [];
  const versions = new Set(manifests.map(({ version }) => version));
  const [version] = [...versions];

  if (versions.size !== 1) {
    return [
      `the public packages are not one tuple: ${manifests.map((m) => `${m.name}@${m.version}`).join(", ")}`,
    ];
  }
  if (publishing && version !== GA_TARGET) {
    problems.push(`publishing needs every package at ${GA_TARGET}, the manifests say ${version}`);
  }
  if (!publishing && version !== GA_TARGET && version !== candidate.rc) {
    problems.push(
      `the manifests are at ${version}, neither the evaluated ${candidate.rc} nor ${GA_TARGET}`,
    );
  }
  for (const manifest of manifests) {
    for (const field of ["dependencies", "peerDependencies"] as const) {
      for (const [dep, range] of Object.entries(manifest[field] ?? {})) {
        if (!dep.startsWith("@strata-sc/")) continue;
        if (!range.startsWith("workspace:") && range !== version) {
          problems.push(`${manifest.name} ${field} pin ${dep}@${range}, not ${version}`);
        }
      }
    }
  }

  return problems;
}

export async function assessGa(facts: GaFacts): Promise<GaAssessment> {
  const blockers: GaBlocker[] = [];
  const block = (blocker: GaBlocker): void => {
    blockers.push(blocker);
  };
  const names = facts.packages.map(({ name }) => name);
  const invalid = gaLedgerProblems(facts.ledger, names);

  if (invalid.length > 0) {
    for (const reason of invalid) block({ severity: 0, id: "invalid-ledger", reason });

    return {
      verdict: "NO-GO",
      target: GA_TARGET,
      rc: null,
      counts: null,
      blockers: rank(blockers),
      verified: [],
    };
  }

  const ledger = facts.ledger as GaLedger;
  const { candidate } = ledger;
  const head = facts.git.head();
  const rows = new Map(ledger.criteria.map((row) => [row.id, row]));
  const counts = Object.fromEntries(GA_STATUSES.map((status) => [status, 0])) as Record<
    GaStatus,
    number
  >;

  for (const row of ledger.criteria) counts[row.status]++;

  // The human contract and the ledger must say the same thing.
  const passed = new Set(
    ledger.criteria.filter(({ status }) => status === "PASS").map(({ id }) => id),
  );

  for (const reason of contractProblems(facts.contract, passed))
    block({ severity: 0, id: "contract-drift", reason });
  for (const row of ledger.criteria) {
    for (const reference of row.references) {
      if (facts.git.read(head, reference.split("#")[0]!) === null) {
        block({
          severity: 0,
          id: "dangling-reference",
          criterion: row.criterion,
          reason: `${row.id} cites ${reference}, which is not committed`,
        });
      }
    }
  }

  const dirty = facts.git.dirty(["packages", GA_LEDGER_PATH, RC_LEDGER_PATH, CONTRACT_PATH]);

  if (dirty.length > 0) {
    block({
      severity: 1,
      id: "uncommitted",
      reason: `uncommitted changes decide nothing: ${dirty.slice(0, 5).join("; ")}`,
    });
  }

  // The candidate: the RC ledger's qualified, published tuple, and nothing else.
  for (const reason of rcLedgerProblems(facts.rcLedger, candidate, names)) {
    block({ severity: 1, id: "candidate-identity", reason });
  }

  try {
    const rc = await facts.rcPost();

    for (const { id, reason } of rc.verdict === "GO" ? [] : rc.blockers) {
      block({
        severity: 1,
        id: "rc-not-qualified",
        reason: `RC post-publication gate: ${id}: ${reason}`,
      });
    }
    if (rc.verdict !== "GO" && rc.blockers.length === 0) {
      block({
        severity: 1,
        id: "rc-not-qualified",
        reason: "the RC post-publication gate is NO-GO",
      });
    }
  } catch (error) {
    block({
      severity: 1,
      id: "rc-not-qualified",
      reason: `the RC post-publication gate could not run: ${String(error)}`,
    });
  }

  const partial = { facts, hosted: memoize(facts.hosted), head, candidate };
  const tuple = await tupleProblems(partial);

  for (const reason of tuple) block({ severity: 1, id: "published-tuple", reason });

  const changed = facts.git.changedPaths(candidate.sourceSha, head);

  if (changed === null) {
    block({
      severity: 1,
      id: "source-identity",
      reason: `the candidate ${candidate.sourceSha} is not in this history`,
    });
  } else {
    const code = unqualifiedSourceChanges(
      changed,
      candidate.sourceSha,
      head,
      facts.packages.map(({ dir }) => dir),
      facts.git,
    );

    if (code.length > 0) {
      block({
        severity: 1,
        id: "source-identity",
        reason: `package source differs from the qualified ${candidate.rc} (a new RC must be published and qualified first): ${code.slice(0, 8).join(", ")}`,
      });
    }
  }
  for (const reason of manifestProblems(facts.manifests, candidate, facts.publishing)) {
    block({ severity: 1, id: "manifest-tuple", reason });
  }

  const context: Context = { ...partial, tuple };
  const verified: string[] = [];

  for (const criterion of GA_CRITERIA) {
    if (await assessCriterion(criterion, rows.get(criterion.id)!, context, block)) {
      if (rows.get(criterion.id)!.status === "PASS") verified.push(criterion.id);
    }
  }

  return {
    verdict: blockers.length === 0 ? "GO" : "NO-GO",
    target: ledger.target,
    rc: candidate.rc,
    counts,
    blockers: rank(blockers),
    verified,
  };
}

/** The verdict as the CLI prints it. */
export function formatAssessment(assessment: GaAssessment, report: boolean): string {
  const lines = ["STRATA GENERAL AVAILABILITY READINESS", ""];

  if (report) {
    lines.push(
      "REPORT ONLY: this output authorizes nothing; only `pnpm release:ga:check` without --report decides.",
      "",
    );
  }
  lines.push(`Candidate: ${assessment.target}`);
  lines.push(`Published evaluation candidate: ${assessment.rc ?? "(unreadable ledger)"}`, "");
  if (assessment.counts) {
    lines.push("Requirements:");
    for (const status of GA_STATUSES) {
      lines.push(`  ${`${status}:`.padEnd(9)} ${String(assessment.counts[status]).padStart(2)}`);
    }
    lines.push(`  verified PASS: ${assessment.verified.length}/${assessment.counts.PASS}`, "");
  }
  lines.push(`VERDICT: ${assessment.verdict}`);
  if (assessment.blockers.length > 0) {
    lines.push("", "Blockers:");
    assessment.blockers.forEach((blocker, index) => {
      const where = blocker.criterion ? `#${blocker.criterion} ${blocker.id}` : blocker.id;
      const track = blocker.track ? ` (${blocker.track})` : "";

      lines.push(`  ${index + 1}. ${where}${track}: ${blocker.reason}`);
    });
  }

  return lines.join("\n");
}
