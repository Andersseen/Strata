import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { arch, platform } from "node:os";
import { join } from "node:path";

import { format, resolveConfig } from "prettier";

import { build, check, finish, repoRoot, section, startProductionServer } from "./lib/harness.ts";
import { openBrowser, resolvedFrameworkTuple } from "./lib/security.ts";

/**
 * `pnpm www:recovery-evidence`: records what https://strata.andersseen.dev/demos/recovery shows.
 *
 * The failure scenarios run here, against the Analog fixture's production build on Nitro
 * `node-server`, and never on the website: the site serves the documentation and must not carry a
 * route that fails on request. The page publishes this recording and says so.
 *
 *   --write   run and replace apps/www/src/app/demos/recovery/recovery-evidence.json
 *   (default) run and require the committed recording to describe the same behaviour
 *
 * Only behaviour is compared: statuses, headers, markers and hydration outcomes. The date, the
 * resolved versions and byte counts describe one run and are free to differ.
 */

const TITLE = "Website recovery evidence";
const EVIDENCE = join(repoRoot, "apps/www/src/app/demos/recovery/recovery-evidence.json");
const RECOVERY_ROUTE = "/server-component-ssr-recovery";
const RENDER_FAILURE_ROUTE = "/server-component-failure/constructor";
const HOSTS_ROUTE = "/server-component-failures";
const PRIVATE_CANARY = "STRATA_RECOVERY_PRIVATE_4C8A2E71";
const stop = (): never => finish(TITLE);

interface HttpStep {
  readonly id: string;
  readonly title: string;
  readonly request: string;
  readonly status: number;
  readonly contentType: string;
  readonly cacheControl: string | null;
  readonly bodyBytes: number;
  /** Facts read from the body. Each is a yes/no question with the answer the run gave. */
  readonly facts: Readonly<Record<string, boolean>>;
}

/** What Strata's hydration observer reported for one host. It names no host: only its element. */
interface Observation {
  readonly outcome: string;
  readonly discoveredBoundaries: number;
  readonly committedBoundaries: number;
  readonly failureCategory: string | null;
}

/** What the page itself shows for one host: how many islands it has and whether one answers. */
interface HostState {
  readonly host: string;
  readonly islands: number;
  readonly interactive: boolean;
}

interface HydrationRun {
  readonly observations: readonly Observation[];
  readonly hosts: readonly HostState[];
  readonly documentLoads: number;
  /** Uncaught errors: none is expected, the refusal goes to Angular's ErrorHandler instead. */
  readonly pageErrors: number;
  /** Refusals Angular's ErrorHandler logged to the console, where an operator's tooling reads them. */
  readonly reportedBoundaryErrors: number;
}

interface Evidence {
  readonly recordedAt: string;
  readonly candidate: Readonly<Record<string, string>>;
  readonly environment: Readonly<Record<string, string>>;
  readonly fixture: string;
  readonly http: readonly HttpStep[];
  readonly overlap: {
    readonly pairs: number;
    readonly failureStatuses: readonly number[];
    readonly successStatuses: readonly number[];
    readonly isolated: boolean;
  };
  readonly hydration: {
    readonly healthy: HydrationRun;
    readonly mismatch: HydrationRun & { readonly tamper: string };
  };
}

async function step(
  baseUrl: string,
  id: string,
  title: string,
  path: string,
  facts: (body: string) => Record<string, boolean>,
): Promise<HttpStep> {
  const response = await fetch(`${baseUrl}${path}`, { signal: AbortSignal.timeout(10_000) });
  const body = await response.text();

  return {
    id,
    title,
    request: `GET ${path}`,
    status: response.status,
    contentType: (response.headers.get("content-type") ?? "").split(";")[0] ?? "",
    cacheControl: response.headers.get("cache-control"),
    bodyBytes: Buffer.byteLength(body),
    facts: facts(body),
  };
}

const recoveryFacts = (body: string): Record<string, boolean> => ({
  "renders the repository's content": body.includes('data-recovery-state="success"'),
  "renders the generic fallback": body.includes('data-recovery-state="expected-failure"'),
  "contains the private value": body.includes(PRIVATE_CANARY),
  "names the error or its message":
    body.includes("ExpectedRecoveryRepositoryFailure") ||
    body.includes("Synthetic repository unavailable"),
});

const renderFacts = (body: string): Record<string, boolean> => ({
  "renders the failing component": body.includes("data-failure-ssr"),
  "carries a Strata boundary": body.includes("data-strata-"),
  "contains a stack trace": /\n\s+at .+:\d+:\d+/.test(body),
  "names the error message": body.includes("Synthetic"),
});

// The callbacks below run in the page. The tools' tsconfig has no DOM lib.
declare const window: {
  __STRATA_HYDRATION_OBSERVATIONS__?: readonly {
    hostSelector: string;
    outcome: string;
    discoveredBoundaries: number;
    committedBoundaries: number;
    failureCategory?: string;
  }[];
};

/** Makes host B's first boundary speak a protocol version this runtime does not know. */
function tamper(html: string): string {
  const start = html.indexOf('<failure-host data-host="B"');
  const at = html.indexOf('data-strata-protocol="1"', start);

  if (start < 0 || at < 0) throw new Error("tamper: host B has no boundary to change");

  return `${html.slice(0, at)}data-strata-protocol="999"${html.slice(at + 'data-strata-protocol="1"'.length)}`;
}

const HOSTS = ["A", "B", "C"] as const;

async function hydration(baseUrl: string): Promise<Evidence["hydration"]> {
  const browser = await openBrowser();

  try {
    const read = async (change?: (html: string) => string): Promise<HydrationRun> => {
      const page = await browser.newPage();
      let documentLoads = 0;
      let pageErrors = 0;

      let reportedBoundaryErrors = 0;

      page.on("pageerror", () => pageErrors++);
      page.on("console", (message) => {
        if (message.type() === "error" && message.text().includes("StrataBoundaryError")) {
          reportedBoundaryErrors++;
        }
      });
      page.on("request", (request) => {
        if (request.isNavigationRequest() && request.resourceType() === "document") documentLoads++;
      });
      if (change) {
        await page.route(`${baseUrl}${HOSTS_ROUTE}`, async (route) => {
          const response = await route.fetch();

          await route.fulfill({ response, body: change(await response.text()) });
        });
      }

      try {
        await page.goto(`${baseUrl}${HOSTS_ROUTE}`);
        await page.waitForFunction(
          () => (window.__STRATA_HYDRATION_OBSERVATIONS__?.length ?? 0) >= 3,
          undefined,
          { timeout: 15_000 },
        );
        // Long enough for a reload loop to show itself as a second document request.
        await page.waitForTimeout(1_500);

        const observations = await page.evaluate(() =>
          (window.__STRATA_HYDRATION_OBSERVATIONS__ ?? []).map((observation) => ({
            outcome: observation.outcome,
            discoveredBoundaries: observation.discoveredBoundaries,
            committedBoundaries: observation.committedBoundaries,
            failureCategory: observation.failureCategory ?? null,
          })),
        );
        const hosts: HostState[] = [];

        for (const host of HOSTS) {
          const element = page.locator(`failure-host[data-host="${host}"]`);
          const before = await element.innerText();

          await element.locator("button").first().click();

          // An island that hydrated repaints within a frame or two; an inert one never does.
          let interactive = false;

          for (let waited = 0; waited < 1_000 && !interactive; waited += 50) {
            interactive = (await element.innerText()) !== before;
            if (!interactive) await page.waitForTimeout(50);
          }
          hosts.push({
            host,
            islands: await element.locator("failure-island").count(),
            interactive,
          });
        }

        return {
          observations: observations.sort((a, b) => a.outcome.localeCompare(b.outcome)),
          hosts,
          documentLoads,
          pageErrors,
          reportedBoundaryErrors,
        };
      } finally {
        await page.close();
      }
    };

    return {
      healthy: await read(),
      mismatch: {
        tamper:
          "The response is altered on its way to the browser: the first boundary of host B announces protocol version 999.",
        ...(await read(tamper)),
      },
    };
  } finally {
    await browser.close();
  }
}

/** The part of a recording that describes behaviour, not one particular run. */
function behaviour(evidence: Evidence): unknown {
  return {
    fixture: evidence.fixture,
    http: evidence.http.map(({ bodyBytes: _bytes, ...rest }) => rest),
    overlap: evidence.overlap,
    hydration: evidence.hydration,
  };
}

const git = (...args: string[]): string =>
  execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const write = process.argv.includes("--write");
const tuple = resolvedFrameworkTuple();

section("Production build (Nitro node-server)");
build("production", {}, stop);

const server = await startProductionServer();
let evidence: Evidence;

try {
  section("HTTP: success, expected failure, recovery, unexpected render failure");

  const { baseUrl } = server;
  const http = [
    await step(baseUrl, "healthy", "A healthy render", RECOVERY_ROUTE, recoveryFacts),
    await step(
      baseUrl,
      "expected-failure",
      "The repository fails in a way the component expects",
      `${RECOVERY_ROUTE}?mode=unavailable`,
      recoveryFacts,
    ),
    await step(baseUrl, "recovered", "The next request", RECOVERY_ROUTE, recoveryFacts),
    await step(
      baseUrl,
      "unexpected-failure",
      "A component throws while rendering, and nothing handles it",
      RENDER_FAILURE_ROUTE,
      renderFacts,
    ),
    await step(
      baseUrl,
      "after-unexpected",
      "The next request after the unhandled failure",
      RECOVERY_ROUTE,
      recoveryFacts,
    ),
  ];

  for (const entry of http) {
    console.log(`  ${entry.request} → ${String(entry.status)} ${JSON.stringify(entry.facts)}`);
  }

  const pairs = await Promise.all(
    Array.from({ length: 4 }, (_, round) =>
      Promise.all([
        fetch(`${baseUrl}${RECOVERY_ROUTE}?mode=unavailable&round=${String(round)}`),
        fetch(`${baseUrl}${RECOVERY_ROUTE}?round=${String(round)}`),
      ]),
    ),
  );
  const bodies = await Promise.all(
    pairs.map(async ([failure, success]) => [await failure.text(), await success.text()] as const),
  );

  section("Browser: healthy hydration, then a tampered boundary");

  const observed = await hydration(baseUrl);

  console.log(`  healthy: ${JSON.stringify(observed.healthy)}`);
  console.log(`  mismatch: ${JSON.stringify(observed.mismatch)}`);

  evidence = {
    recordedAt: new Date().toISOString(),
    candidate: {
      // The workspace build, not a published release: the manifest version is the last release.
      "Strata source": `commit ${git("rev-parse", "HEAD")}${
        git("status", "--porcelain", "--", "packages") === "" ? "" : " with uncommitted changes"
      }`,
      ...Object.fromEntries(tuple.rows),
    },
    environment: {
      runtime: `Node.js ${process.version}, Nitro node-server preset`,
      machine: `${platform()} ${arch()}`,
      browser: "Chromium (Playwright)",
    },
    fixture: "apps/analog-fixture (production build)",
    http,
    overlap: {
      pairs: pairs.length,
      failureStatuses: pairs.map(([failure]) => failure.status),
      successStatuses: pairs.map(([, success]) => success.status),
      isolated: bodies.every(
        ([failure, success]) =>
          failure.includes('data-recovery-state="expected-failure"') &&
          !failure.includes('data-recovery-state="success"') &&
          success.includes('data-recovery-state="success"') &&
          !success.includes('data-recovery-state="expected-failure"'),
      ),
    },
    hydration: observed,
  };
} finally {
  await server.stop();
}

section("Verdict");

const byId = (id: string): HttpStep => evidence.http.find((entry) => entry.id === id)!;
const { healthy, mismatch } = evidence.hydration;
const refused = mismatch.observations.filter((entry) => entry.outcome !== "committed");

check("a healthy render answers 200 with the repository's content", byId("healthy").status === 200);
check(
  "an expected failure answers 503, no-store, with the generic fallback and nothing private",
  byId("expected-failure").status === 503 &&
    byId("expected-failure").cacheControl === "no-store" &&
    byId("expected-failure").facts["renders the generic fallback"] === true &&
    byId("expected-failure").facts["contains the private value"] === false &&
    byId("expected-failure").facts["names the error or its message"] === false,
);
check(
  "the request after each failure is healthy again",
  byId("recovered").status === 200 && byId("after-unexpected").status === 200,
);
check(
  "an unhandled render failure exposes no stack and no message",
  byId("unexpected-failure").facts["contains a stack trace"] === false &&
    byId("unexpected-failure").facts["names the error message"] === false,
);
check("overlapping failing and healthy requests stay apart", evidence.overlap.isolated);
check(
  "healthy hydration commits every host and every host answers a click",
  healthy.observations.length === 3 &&
    healthy.observations.every(
      (entry) =>
        entry.outcome === "committed" && entry.committedBoundaries === entry.discoveredBoundaries,
    ) &&
    healthy.hosts.every((host) => host.interactive),
  JSON.stringify(healthy),
);
check(
  "the altered host is refused before any island is created, with a category; the other hosts hydrate",
  refused.length === 1 &&
    refused[0]?.outcome === "preflight-refused" &&
    refused[0].committedBoundaries === 0 &&
    refused[0].failureCategory !== null &&
    mismatch.hosts.map((host) => host.interactive).join() === "true,false,true" &&
    mismatch.reportedBoundaryErrors === 1 &&
    healthy.reportedBoundaryErrors === 0,
  JSON.stringify(mismatch),
);
check(
  "recovery is bounded: one document load, no reload, the refused host keeps its server markup",
  mismatch.documentLoads === 1 && (mismatch.hosts[1]?.islands ?? 0) > 0,
  JSON.stringify(mismatch),
);

if (write) {
  // Formatted as the repository formats JSON, so recording never fails the format check.
  writeFileSync(
    EVIDENCE,
    await format(JSON.stringify(evidence), {
      ...(await resolveConfig(EVIDENCE)),
      filepath: EVIDENCE,
    }),
  );
  console.log(`\nwrote ${EVIDENCE}`);
} else {
  const committed = JSON.parse(readFileSync(EVIDENCE, "utf8")) as Evidence;

  check(
    "the committed recording describes the behaviour this run observed",
    JSON.stringify(behaviour(committed)) === JSON.stringify(behaviour(evidence)),
    `run with --write to record again:\n${JSON.stringify(behaviour(evidence), null, 2)}`,
  );
}

finish(TITLE);
