import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Pages routing, read from the emitted artifacts instead of the build log (whose wording changed with a
 * Nitro upgrade, hosted run 46431236509). Nitro's `cloudflare-pages` preset writes `_routes.json` beside
 * `analog/public`, the directory Strata deploys, so that copy is not what Pages reads. Pages reads a
 * `_routes.json` in the deployed directory, and without one `_worker.js/` handles every request. Either
 * copy must keep dynamic requests on the Worker.
 */

/** Requests that must always reach the Worker: documents and API routes. */
export const DYNAMIC_PROBES: readonly string[] = ["/", "/server-component", "/api/anything"];

const matches = (rule: string, path: string): boolean =>
  rule.endsWith("*") ? path.startsWith(rule.slice(0, -1)) : rule === path;

export function routingRuleProblems(source: string, label: string): string[] {
  let routes: unknown;

  try {
    routes = JSON.parse(source);
  } catch {
    return [`${label} is not JSON`];
  }

  const { version, include, exclude } = (routes ?? {}) as Record<string, unknown>;
  const strings = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((entry) => typeof entry === "string");

  if (version !== 1 || !strings(include) || !strings(exclude)) {
    return [`${label} is not a version 1 routing file with include and exclude lists`];
  }

  return DYNAMIC_PROBES.flatMap((path) => {
    if (!include.some((rule) => matches(rule, path))) return [`${label} does not include ${path}`];
    const rule = exclude.find((candidate) => matches(candidate, path));

    return rule === undefined ? [] : [`${label} excludes ${path} from the Worker (${rule})`];
  });
}

export function pagesRoutingProblems(distDir: string): string[] {
  const emitted = join(distDir, "analog", "_routes.json");
  const deployed = join(distDir, "analog", "public", "_routes.json");
  const problems: string[] = [];

  if (!existsSync(emitted) && !existsSync(deployed)) {
    return ["the cloudflare-pages preset emitted no _routes.json"];
  }
  for (const [path, label] of [
    [emitted, "analog/_routes.json"],
    [deployed, "analog/public/_routes.json"],
  ] as const) {
    if (existsSync(path)) problems.push(...routingRuleProblems(readFileSync(path, "utf8"), label));
  }

  return problems;
}
