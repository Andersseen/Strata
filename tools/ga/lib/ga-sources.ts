import { execFileSync } from "node:child_process";

import type { GitFacts, HostedRun } from "../../release/lib/rc-readiness.ts";
import { createGitFacts, parseHostedRun } from "../../release/lib/rc-sources.ts";

/**
 * The live sources of the GA gate. Everything is a read: GitHub REST GETs, git plumbing, npm (through
 * tools/release/lib/registry.ts). A failed read rejects, and the gate turns a rejection into a blocker.
 */

export interface PullRequestDetail {
  readonly repository: string;
  readonly number: number;
  readonly merged: boolean;
  readonly mergedBy: string | null;
  readonly mergeSha: string | null;
  readonly baseRef: string;
  readonly draft: boolean;
  readonly body: string;
}

export interface DeploymentDetail {
  /** owner/name from the record itself, not from the request. */
  readonly repository: string;
  readonly id: number;
  readonly createdAt: string;
  readonly sha: string;
  readonly environment: string;
  /** Newest first, as GitHub lists them. */
  readonly statuses: readonly {
    readonly state: string;
    readonly environmentUrl: string;
    readonly createdAt: string;
  }[];
}

export interface ArtifactDetail {
  readonly name: string;
  readonly expired: boolean;
}

/** How `head` relates to `base`: GitHub's compare status. */
export type Ancestry = "identical" | "ahead" | "behind" | "diverged";

export interface GaHostedReader {
  run(repository: string, runId: number): Promise<HostedRun>;
  pullRequest(repository: string, number: number): Promise<PullRequestDetail>;
  /** File content at a ref, or null on 404. */
  file(repository: string, ref: string, path: string): Promise<string | null>;
  ancestry(repository: string, base: string, head: string): Promise<Ancestry>;
  deployment(repository: string, id: number): Promise<DeploymentDetail>;
  /** The newest deployments of one environment (one page of 100). */
  deploymentHistory(repository: string, environment: string): Promise<readonly DeploymentDetail[]>;
  artifacts(repository: string, runId: number): Promise<readonly ArtifactDetail[]>;
}

/** What a running service reports at SERVICE_IDENTITY_PATH. Only code-defined origins are asked. */
export interface ServiceReader {
  identity(origin: string): Promise<unknown>;
}

export const SERVICE_IDENTITY_PATH = "/__strata/identity";

/** One bounded GET of an approved https origin: no redirect, 10 s, 64 KiB. */
export function createServiceReader(fetcher: typeof fetch = fetch): ServiceReader {
  return {
    identity: async (origin) => {
      const url = new URL(SERVICE_IDENTITY_PATH, origin);

      if (url.protocol !== "https:" || url.origin !== origin) {
        throw new Error(`not a bare https origin: ${origin}`);
      }
      const response = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) throw new Error(`${url.href} answered ${response.status}`);
      const body = await response.text();

      if (body.length > 65_536) throw new Error(`${url.href} answered an oversized identity`);

      return JSON.parse(body) as unknown;
    },
  };
}

export interface GaGitFacts extends GitFacts {
  /** Whether `ancestor` is reachable from `descendant`; false when either is unknown. */
  isAncestor(ancestor: string, descendant: string): boolean;
  /** Uncommitted changes under these paths. */
  dirty(paths: readonly string[]): readonly string[];
}

export function createGaGitFacts(cwd: string): GaGitFacts {
  const base = createGitFacts(cwd);

  return {
    ...base,
    isAncestor: (ancestor, descendant) => {
      try {
        execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], {
          cwd,
          stdio: "ignore",
        });

        return true;
      } catch {
        return false;
      }
    },
    dirty: (paths) => {
      try {
        return execFileSync("git", ["status", "--porcelain", "--", ...paths], {
          cwd,
          encoding: "utf8",
        })
          .split("\n")
          .filter(Boolean);
      } catch {
        return ["git status failed"];
      }
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function parsePullRequest(repository: string, body: unknown): PullRequestDetail {
  if (!isRecord(body) || typeof body["number"] !== "number") {
    throw new Error("GitHub answered something that is not a pull request.");
  }

  return {
    repository,
    number: body["number"],
    merged: body["merged"] === true,
    mergedBy: isRecord(body["merged_by"]) ? text(body["merged_by"]["login"]) : null,
    mergeSha: typeof body["merge_commit_sha"] === "string" ? body["merge_commit_sha"] : null,
    baseRef: isRecord(body["base"]) ? text(body["base"]["ref"]) : "",
    draft: body["draft"] === true,
    body: text(body["body"]),
  };
}

export function createGaHostedReader(
  token: string | undefined,
  fetcher: typeof fetch = fetch,
): GaHostedReader {
  const api = async (repository: string, path: string, allow404 = false): Promise<unknown> => {
    if (!REPOSITORY.test(repository)) throw new Error(`not a repository name: ${repository}`);

    const response = await fetcher(`https://api.github.com/repos/${repository}${path}`, {
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(20_000),
    });

    if (allow404 && response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`GitHub API ${repository}${path} returned ${response.status}.`);
    }

    return response.json();
  };

  const readDeployment = async (repository: string, id: number): Promise<DeploymentDetail> => {
    const [deployment, statuses] = await Promise.all([
      api(repository, `/deployments/${id}`),
      api(repository, `/deployments/${id}/statuses?per_page=100`),
    ]);

    if (!isRecord(deployment) || typeof deployment["id"] !== "number" || !Array.isArray(statuses)) {
      throw new Error("GitHub answered something that is not a deployment.");
    }

    return {
      repository: text(deployment["repository_url"]).replace("https://api.github.com/repos/", ""),
      createdAt: text(deployment["created_at"]),
      id: deployment["id"],
      sha: text(deployment["sha"]),
      environment: text(deployment["environment"]),
      statuses: statuses.filter(isRecord).map((status) => ({
        state: text(status["state"]),
        environmentUrl: text(status["environment_url"]),
        createdAt: text(status["created_at"]),
      })),
    };
  };

  return {
    run: async (repository, runId) => {
      const [run, jobs] = await Promise.all([
        api(repository, `/actions/runs/${runId}`),
        api(repository, `/actions/runs/${runId}/jobs?per_page=100`),
      ]);

      return parseHostedRun(run, jobs);
    },
    pullRequest: async (repository, number) =>
      parsePullRequest(repository, await api(repository, `/pulls/${number}`)),
    file: async (repository, ref, path) => {
      const body = await api(
        repository,
        `/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`,
        true,
      );

      if (body === null) return null;
      if (!isRecord(body) || body["encoding"] !== "base64" || typeof body["content"] !== "string") {
        throw new Error(`${repository}:${path} is not a readable file (over 1 MB or a directory).`);
      }

      return Buffer.from(body["content"], "base64").toString("utf8");
    },
    ancestry: async (repository, base, head) => {
      const body = await api(
        repository,
        `/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
      );
      const status = isRecord(body) ? body["status"] : undefined;

      if (
        status !== "identical" &&
        status !== "ahead" &&
        status !== "behind" &&
        status !== "diverged"
      ) {
        throw new Error(`GitHub compare ${base}...${head} answered no status.`);
      }

      return status;
    },
    deployment: readDeployment,
    deploymentHistory: async (repository, environment) => {
      const list = await api(
        repository,
        `/deployments?environment=${encodeURIComponent(environment)}&per_page=100`,
      );

      if (!Array.isArray(list)) throw new Error("GitHub answered something that is not a list.");

      return Promise.all(
        list.filter(isRecord).map((entry) => readDeployment(repository, Number(entry["id"]))),
      );
    },
    artifacts: async (repository, runId) => {
      const body = await api(repository, `/actions/runs/${runId}/artifacts?per_page=100`);

      if (!isRecord(body) || !Array.isArray(body["artifacts"])) {
        throw new Error("GitHub answered something that is not an artifact list.");
      }

      return body["artifacts"].filter(isRecord).map((artifact) => ({
        name: text(artifact["name"]),
        expired: artifact["expired"] !== false,
      }));
    },
  };
}
