import { gzipSync } from "node:zlib";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

// Angular's own runtime errors (hydration mismatches, NG0xxx codes, duplicate
// component or selector collisions). Unrelated console noise is not a failure.
const ANGULAR_ERROR = /hydrat|NG0\d{3}|duplicate|selector|multiple components match/i;

function collectAngularErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (
      (message.type() === "error" || message.type() === "warning") &&
      ANGULAR_ERROR.test(message.text())
    ) {
      errors.push(`console.${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

  return errors;
}

const DEMOS = [
  ["/demos/markdown", "An article without its Markdown parser"],
  ["/demos/controllers", "Controllers playground"],
  ["/demos/server-components", "Server Components showcase"],
  ["/demos/security", "A marked module cannot reach the browser"],
  ["/demos/recovery", "SSR and recovery"],
] as const;

test("the demonstration index links every demonstration, and the header marks the area", async ({
  page,
}) => {
  const errors = collectAngularErrors(page);

  await page.goto("/demos");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See each layer work.");

  for (const [path] of DEMOS) {
    await expect(page.locator(`.demo-index a[href="${path}"]`)).toBeVisible();
  }

  // The desktop navigation is hidden on narrow viewports, where the drawer carries the same link.
  const desktopLink = page.locator('.nav-links a[href="/demos"]');

  if (await desktopLink.isVisible()) {
    await expect(desktopLink).toHaveAttribute("aria-current", "page");
  } else {
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator('.mobile-menu a[href="/demos"]')).toHaveAttribute(
      "aria-current",
      "page",
    );
  }

  expect(errors).toEqual([]);
});

for (const [path, title] of DEMOS) {
  test(`${path} renders on the server with its heading and navigation`, async ({
    page,
    request,
  }) => {
    const errors = collectAngularErrors(page);
    const served = await request.get(path);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(title);

    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(
      page.getByRole("navigation", { name: "Demonstrations" }).locator('[aria-current="page"]'),
    ).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------------------
// Controllers playground

async function openPlayground(page: Page): Promise<Locator> {
  await page.goto("/demos/controllers");

  const playground = page.locator(".playground");

  await expect(playground).toHaveAttribute("data-ready", "true");

  return playground;
}

/** Clicks a control and returns the HTTP response the browser really received for it. */
async function exchange(page: Page, act: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse((candidate) => candidate.url().includes("/api/playground/")),
    act(),
  ]);

  await expect(page.locator(".playground")).toHaveAttribute("data-busy", "false");

  return response;
}

const button = (page: Page, name: string | RegExp): Locator => page.getByRole("button", { name });

test("the playground shows the real exchange of a valid request", async ({ page }) => {
  const errors = collectAngularErrors(page);

  await openPlayground(page);

  const response = await exchange(page, () => button(page, "List notes").click());
  const sandbox = response.request().headers()["x-playground-sandbox"];

  expect(response.status()).toBe(200);
  expect(sandbox).toMatch(/^[a-z0-9-]{16,64}$/);
  // What the page displays is what travelled, not a prepared value.
  await expect(page.getByTestId("playground-request")).toContainText("GET /api/playground/notes");
  await expect(page.getByTestId("playground-request")).toContainText(
    `x-playground-sandbox: ${sandbox}`,
  );
  await expect(page.getByTestId("playground-status")).toContainText("200");
  expect(JSON.parse(await page.getByTestId("playground-response").innerText())).toEqual(
    await response.json(),
  );
  await expect(page.getByTestId("playground-stages").locator("li")).toHaveText([
    "Guard: sandbox",
    "Interceptor enters",
    "Factory builds the controller",
    "Handler",
  ]);
  expect(errors).toEqual([]);
});

test("the playground mutates its sandbox on the server and keeps sandboxes apart", async ({
  page,
  browser,
}) => {
  await openPlayground(page);
  await exchange(page, () => button(page, "Clear notes").click());

  const title = `Note ${String(Date.now())}`;

  await page.getByLabel("Note title").fill(title);

  const created = await exchange(page, () => button(page, "Create note").click());

  expect(created.status()).toBe(200);
  expect(created.request().postDataJSON()).toEqual({ title });
  await expect(page.getByRole("table", { name: "Notes in this sandbox" })).toContainText(title);
  await expect(page.getByTestId("playground-count")).toContainText("1 of 5 notes");
  await expect(page.getByLabel("Note title")).toHaveValue("");

  // The note is server state: a reload of the same tab reads it back from the endpoint.
  await page.reload();
  await expect(page.locator(".playground")).toHaveAttribute("data-ready", "true");
  await exchange(page, () => button(page, "List notes").click());
  await expect(page.getByRole("table", { name: "Notes in this sandbox" })).toContainText(title);

  // Another browser context is another sandbox and sees none of it.
  const other = await browser.newContext();
  const otherPage = await other.newPage();

  try {
    await openPlayground(otherPage);

    const listed = await exchange(otherPage, () => button(otherPage, "List notes").click());

    expect(await listed.json()).toMatchObject({ notes: [] });
    await expect(otherPage.getByTestId("playground-empty")).toBeVisible();
  } finally {
    await other.close();
  }

  await exchange(page, () => button(page, "Clear notes").click());
  await expect(page.getByTestId("playground-empty")).toBeVisible();
});

test("the playground shows validation refusals without leaking the validator's message", async ({
  page,
}) => {
  await openPlayground(page);

  const empty = await exchange(page, () => button(page, "Create note").click());

  expect(empty.status()).toBe(400);
  expect(await empty.json()).toEqual({ error: "invalid_request", source: "body" });
  await expect(page.getByTestId("playground-status")).toContainText("400");
  await expect(page.getByTestId("playground-response")).toContainText("invalid_request");
  await expect(page.getByTestId("playground-response")).not.toContainText("Expected");

  const wrongType = await exchange(page, () => button(page, "Send a number as the title").click());

  expect(wrongType.status()).toBe(400);
  expect(wrongType.request().postDataJSON()).toEqual({ title: 7 });
  await expect(page.getByTestId("playground-request")).toContainText('{"title":7}');
});

test("the playground answers a full sandbox with a code and no server-side detail", async ({
  page,
}) => {
  await openPlayground(page);
  await exchange(page, () => button(page, "Clear notes").click());

  for (let index = 1; index <= 5; index++) {
    await page.getByLabel("Note title").fill(`Note ${String(index)}`);
    expect((await exchange(page, () => button(page, "Create note").click())).status()).toBe(200);
  }

  await page.getByLabel("Note title").fill("One too many");

  const refused = await exchange(page, () => button(page, "Create note").click());

  expect(refused.status()).toBe(409);
  expect(JSON.stringify(await refused.json())).toContain("notes_limit_reached");
  expect(JSON.stringify(await refused.json())).not.toContain("sandbox holds");
  await expect(page.getByTestId("playground-count")).toContainText("5 of 5 notes");
  await exchange(page, () => button(page, "Clear notes").click());
});

test("the playground shows both guards refusing and allowing", async ({ page }) => {
  await openPlayground(page);

  const noSandbox = await exchange(page, () => button(page, "Request without a sandbox").click());

  expect(noSandbox.status()).toBe(401);
  expect(noSandbox.request().headers()["x-playground-sandbox"]).toBeUndefined();
  await expect(page.getByTestId("playground-status")).toContainText("401");
  await expect(page.getByTestId("playground-stages")).toHaveCount(0);

  const noRole = await exchange(page, () => button(page, "Request the guarded report").click());

  expect(noRole.status()).toBe(403);
  await expect(page.getByTestId("playground-status")).toContainText("403");

  await page.getByRole("switch").click();

  const allowed = await exchange(page, () => button(page, "Request the guarded report").click());

  expect(allowed.status()).toBe(200);
  expect(allowed.request().headers()["x-playground-role"]).toBe("demo-maintainer");
  await expect(page.getByTestId("playground-stages").locator("li")).toHaveText([
    "Guard: sandbox",
    "Guard: role",
    "Interceptor enters",
    "Factory builds the controller",
    "Handler",
  ]);
});

test("the playground reports the whole lifecycle of the previous request, cleanups last", async ({
  page,
}) => {
  await openPlayground(page);
  await exchange(page, () => button(page, "List notes").click());

  const previous = await exchange(page, () =>
    button(page, "Show the previous request's full lifecycle").click(),
  );

  expect(await previous.json()).toEqual({
    previous: {
      route: "GET /api/playground/notes",
      stages: [
        "guard:sandbox",
        "interceptor:enter",
        "factory",
        "handler",
        "interceptor:leave",
        "cleanup:factory",
        "cleanup:guard",
      ],
    },
  });
  await expect(page.getByTestId("playground-stages").locator("li")).toHaveText([
    "Guard: sandbox",
    "Interceptor enters",
    "Factory builds the controller",
    "Handler",
    "Interceptor leaves",
    "Cleanup: factory",
    "Cleanup: guard",
  ]);
});

test("the playground works from the keyboard and shows the code it runs", async ({
  page,
  browserName,
}) => {
  await openPlayground(page);

  await page.getByLabel("Note title").fill("Typed and submitted with Enter");

  const created = await exchange(page, () => page.keyboard.press("Enter"));

  expect(created.status()).toBe(200);
  await exchange(page, () => button(page, "Clear notes").click());

  // WebKit's default Tab order skips buttons, like Safari without full keyboard access.
  if (browserName !== "webkit") {
    await page.getByLabel("Note title").focus();
    await page.keyboard.press("Tab");
    await expect(button(page, "Create note")).toBeFocused();
    expect(
      await page.locator(":focus").evaluate((element) => {
        const style = getComputedStyle(element);

        return style.outlineStyle !== "none" || style.boxShadow !== "none";
      }),
    ).toBe(true);
  }

  const code = page.locator(".playground-code");

  await expect(code).toContainText('@Controller("/api/playground")');
  await code.getByRole("tab", { name: "Registration" }).click();
  await expect(code).toContainText("registerControllers(nitroApp.router");
});

// ---------------------------------------------------------------------------
// Server Components showcase

async function openShowcase(page: Page, path = "/demos/server-components"): Promise<void> {
  await page.goto(path);
  await expect(page.locator("[data-reuse-state]")).toHaveAttribute("data-reuse-state", "reused");
}

test("the showcase is server-rendered and hydrates five independent islands", async ({
  page,
  request,
}) => {
  const errors = collectAngularErrors(page);
  const html = await (await request.get("/demos/server-components")).text();

  // Server-rendered content and island markup are in the document before any script runs.
  expect(html).toContain("Release checklist");
  expect(html).toContain("Freeze the dependency tuple");
  expect(html.match(/data-strata-client=/g)).toHaveLength(5);
  expect(html).not.toContain("STRATA_WWW_SHOWCASE_SERVER_CANARY");

  await openShowcase(page);

  const approvals = page.locator('[data-counter="Approvals"]');
  const blockers = page.locator('[data-counter="Blockers"]');

  await expect(approvals.locator("output")).toHaveText("3 · odd");
  await expect(blockers.locator("output")).toHaveText("10 · even");

  // Signals: one click moves offset, and count and parity follow. The other instance does not.
  await approvals.getByRole("button", { name: "Increase Approvals" }).click();
  await expect(approvals.locator("output")).toHaveText("4 · even");
  await expect(blockers.locator("output")).toHaveText("10 · even");
  await blockers.getByRole("button", { name: "Decrease Blockers" }).click();
  await expect(blockers.locator("output")).toHaveText("5 · odd");
  await expect(approvals.locator("output")).toHaveText("4 · even");

  const filter = page.locator(".showcase-filter");

  await expect(filter.locator("output")).toHaveText("7 of 7 tasks");
  await filter.getByRole("button", { name: "runtime" }).click();
  await expect(filter.locator("output")).toHaveText("3 of 7 tasks");
  await expect(filter.getByRole("button", { name: "runtime" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await filter.getByRole("switch").click();
  await expect(filter.locator("output")).toHaveText("1 of 7 tasks");
  await expect(filter.locator(".showcase-tasks li")).toHaveText([/Measure hydration/]);
  // The counters kept their state through another island's updates.
  await expect(approvals.locator("output")).toHaveText("4 · even");

  expect(errors).toEqual([]);
});

test("the showcase keeps the server's DOM nodes and the server's render time", async ({
  page,
  request,
}) => {
  const html = await (await request.get("/demos/server-components")).text();
  const marked = html.match(/data-reuse-probe=/g)?.length ?? 0;

  expect(marked).toBeGreaterThanOrEqual(10);

  // An object reference taken before any script runs, compared after hydration.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { early: Element[] }).early = [
        ...document.querySelectorAll("[data-reuse-probe]"),
      ];
    });
  });
  await openShowcase(page);

  const independent = await page.evaluate(() => {
    const early = (window as unknown as { early: Element[] }).early;
    const now = [...document.querySelectorAll("[data-reuse-probe]")];

    return { early: early.length, same: now.filter((node, index) => node === early[index]).length };
  });

  expect(independent).toEqual({ early: marked, same: marked });
  await expect(page.locator("[data-reuse-state] .island-count")).toHaveText(
    `${String(marked)} of ${String(marked)} marked nodes are the server's own`,
  );

  // The browser never re-renders server-owned content: the time shown is the response's own.
  const renderedAt = /data-testid="showcase-rendered-at">([^<]+)</.exec(html)?.[1];
  const shown = await page.getByTestId("showcase-rendered-at").innerText();

  expect(renderedAt).toBeDefined();
  expect(Date.parse(shown)).toBeGreaterThan(Date.parse(renderedAt ?? ""));
  await approvalsClick(page);
  await expect(page.getByTestId("showcase-rendered-at")).toHaveText(shown);
});

async function approvalsClick(page: Page): Promise<void> {
  await page
    .locator('[data-counter="Approvals"]')
    .getByRole("button", { name: "Increase Approvals" })
    .click();
}

test("the showcase moves between its two Server Components by document navigation", async ({
  page,
}) => {
  const errors = collectAngularErrors(page);

  await openShowcase(page);
  await approvalsClick(page);
  await expect(page.locator('[data-counter="Approvals"] output')).toHaveText("4 · even");

  const first = Number(await page.locator("[data-visits]").getAttribute("data-visits"));
  const [served] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/demos/server-components/ownership") &&
        response.request().resourceType() === "document",
    ),
    page.getByTestId("showcase-to-ownership").click(),
  ]);

  expect(served.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Server and client ownership");
  await expect(page.locator("[data-reuse-state]")).toHaveAttribute("data-reuse-state", "reused");
  await expect(page.locator("[data-visits]")).toHaveAttribute("data-visits", String(first + 1));
  await expect(page.getByRole("table")).toContainText("ShowcaseRepository");

  await page.getByTestId("showcase-to-overview").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Server Components showcase");
  await expect(page.locator("[data-reuse-state]")).toHaveAttribute("data-reuse-state", "reused");
  // A new document: the island starts from the server's props again.
  await expect(page.locator('[data-counter="Approvals"] output')).toHaveText("3 · odd");
  await expect(page.locator("[data-visits]")).toHaveAttribute("data-visits", String(first + 2));

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Server and client ownership");
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Server Components showcase");
  await expect(page.locator('[data-counter="Approvals"]')).toBeVisible();

  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------
// Security demonstration

test("the security demonstration shows the example and the diagnostic the build produces", async ({
  page,
}) => {
  const errors = collectAngularErrors(page);

  await page.goto("/demos/security");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  const example = page.locator("strata-security-example");

  await expect(example.locator('[data-file="repository"]')).toContainText(
    'import "@strata-sc/server-components/server-only";',
  );
  await expect(example.locator('[data-file="chart"]')).toContainText(
    'import { invoiceTotals } from "./billing.repository";',
  );
  await expect(example.locator('[data-file="fixed"]')).toContainText(
    "renderChart(totals: readonly number[])",
  );

  const diagnostic = page.getByTestId("security-diagnostic");

  await expect(diagnostic).toContainText(
    "[strata] Server-only module entered the browser graph: src/app/billing.repository.ts",
  );
  await expect(diagnostic).toContainText("Imported from: src/app/totals-chart.ts");
  await expect(diagnostic).toContainText("1. src/main.ts");
  await expect(diagnostic).toContainText("2. src/app/totals-chart.ts (import)");
  await expect(diagnostic).toContainText(
    '3. src/app/billing.repository.ts (import "./billing.repository")  <- refused here, declares server-only',
  );
  await expect(diagnostic).toContainText(
    "Boundary to correct: the import of src/app/billing.repository.ts in src/app/totals-chart.ts (step 2 to 3).",
  );
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------
// Composition: every supported shape, built for production and used in a browser

test("every supported composition shape renders on the server and works in the browser", async ({
  page,
  request,
}) => {
  const errors = collectAngularErrors(page);
  const html = await (await request.get("/demos/server-components/composition")).text();

  // Server evidence: control flow ran on the server and wrote exactly the boundaries it produced.
  expect(html.match(/data-strata-client="strata-composition-toggle"/g)).toHaveLength(8);
  expect(html).toContain("Projected by the Server Component.");
  expect(html).toContain("Server-rendered inside an island's slot.");
  expect(html).not.toContain(">Disabled: off<");
  expect(html).not.toContain(">Stable: off<");

  await openShowcase(page, "/demos/server-components/composition");

  const toggle = (name: string): Locator =>
    page.locator(`[data-island="${name}"]`).getByRole("button");
  const press = async (name: string): Promise<void> => {
    await expect(toggle(name)).toHaveText(`${name}: off`);
    await toggle(name).click();
    await expect(toggle(name)).toHaveText(`${name}: on`);
    await expect(toggle(name)).toHaveAttribute("aria-pressed", "true");
  };

  // Sibling islands: independent state.
  await press("Left");
  await expect(toggle("Right")).toHaveText("Right: off");
  await press("Right");

  // @for: one hydrated island per item of the server's data, each on its own.
  await expect(page.locator('[data-case="for"] [data-island]')).toHaveCount(3);
  await press("South");
  await expect(toggle("North")).toHaveText("North: off");
  await expect(toggle("East")).toHaveText("East: off");

  // @if and @switch: only the branch the server took exists, and it is interactive.
  await expect(page.locator('[data-case="if"] [data-island]')).toHaveCount(1);
  await press("Enabled");
  await expect(page.locator('[data-case="switch"] [data-island]')).toHaveCount(1);
  await press("Candidate");

  // A server-owned component with projected static content and an island two levels down.
  await expect(page.getByTestId("composition-projected-server")).toBeVisible();
  await press("Nested");

  // Static content projected into an island: the island hides and shows the server's own node.
  const projected = page.getByTestId("composition-projected-island");
  const frame = page.locator('[data-island="frame"]').getByRole("button");

  await expect(projected).toBeVisible();
  await projected.evaluate((node) => {
    (node as unknown as { probe: string }).probe = "same node";
  });
  await frame.click();
  await expect(projected).toBeHidden();
  await expect(frame).toHaveAttribute("aria-expanded", "false");
  await frame.click();
  await expect(projected).toBeVisible();
  expect(await projected.evaluate((node) => (node as unknown as { probe?: string }).probe)).toBe(
    "same node",
  );

  // Signal inputs and outputs: the island handles its children's outputs.
  const total = page.locator('[data-island="total"]');

  await expect(total.locator("output")).toHaveText("Total: 0");
  await total.getByRole("button", { name: "Step by 5" }).click();
  await total.getByRole("button", { name: "Step by 1" }).click();
  await expect(total.locator("output")).toHaveText("Total: 6");

  // Nothing above re-created a server node.
  await expect(page.locator("[data-reuse-state]")).toHaveAttribute("data-reuse-state", "reused");
  expect(errors).toEqual([]);
});

test("the composition matrix names every status and the showcase links to it", async ({ page }) => {
  await page.goto("/demos/server-components");
  await page.getByTestId("showcase-to-composition").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "What composes, and what the build refuses",
  );

  const matrix = page.getByRole("table", { name: "Composition matrix" });

  for (const status of ["supported", "experimental", "refused", "upstream-blocked"]) {
    await expect(matrix.locator(`[data-status="${status}"]`).first()).toBeVisible();
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1);
});

test("the recovery demonstration shows the recorded failure, recovery and containment", async ({
  page,
}) => {
  const errors = collectAngularErrors(page);

  await page.goto("/demos/recovery");
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");

  // The page reports recorded evidence; it never fails a request of the documentation app.
  await expect(page.getByTestId("recovery-overlap")).toContainText(
    "No response carried the other's content.",
  );
  await expect(page.getByTestId("recovery-overlap")).toContainText("503");

  const observations = page.getByTestId("recovery-observations");

  await expect(observations).toContainText("committed");
  await expect(observations).toContainText("preflight-refused");
  await expect(observations).toContainText("category protocol");

  const hosts = page.getByRole("table", { name: "Hydration result per host" });

  await expect(hosts.locator("[data-host]")).toHaveCount(3);
  await expect(page.getByTestId("recovery-bounds")).toContainText(
    "Document loads during the altered run",
  );
  expect(errors).toEqual([]);
});

test("both article pages show the same content, and only the one with Strata skips its code", async ({
  browser,
  request,
}) => {
  // One browser context per page, so the second one cannot reuse what the first downloaded.
  const visit = async (path: string, row: string) => {
    const page = await (await browser.newContext()).newPage();
    const errors = collectAngularErrors(page);
    const scripts = new Map<string, Promise<string>>();

    page.on("response", (response) => {
      if (response.request().resourceType() === "script") {
        scripts.set(response.url(), response.text());
      }
    });
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
    // From the middle of the euro sign to right before it, and back.
    await expect(page.getByTestId("article-naive")).toHaveText(/\uFFFD/);
    await page.getByRole("button", { name: "Cut earlier" }).click();
    await page.getByRole("button", { name: "Cut earlier" }).click();
    await expect(page.getByTestId("article-naive")).toHaveText("¡€!");
    await page.getByRole("button", { name: "Cut later" }).click();
    await expect(page.getByTestId("article-naive")).toHaveText(/\uFFFD/);
    await expect(page.getByTestId("article-streamed")).toHaveText("¡€!");

    // The page works, so everything it needs has arrived.
    await page.waitForLoadState("load");

    const code = await Promise.all(scripts.values());
    const kib = code.reduce((sum, text) => sum + gzipSync(text, { level: 9 }).length, 0) / 1024;

    const article = await page.locator(".article").innerHTML();
    const shown = await page.locator(`[data-page="${row}"] td`).last().innerText();

    // The number on the page is that of the files the browser just downloaded.
    expect(Math.abs(Number.parseFloat(shown) - kib)).toBeLessThan(0.2);
    expect(errors).toEqual([]);
    await page.context().close();

    return { code: code.join("\n"), kib, article };
  };

  const strata = await visit("/demos/markdown", "strata");
  const analog = await visit("/demos/markdown-without-strata", "analog");

  expect(strata.article).toBe(analog.article);
  expect(strata.article).toContain('class="token keyword"');
  expect(analog.kib - strata.kib).toBeGreaterThan(15);

  // The article's text and the Markdown parser, by a name that only `marked` has. Compared as
  // booleans: a failure must not print a megabyte of code.
  for (const text of ["The network cuts it wherever a packet ends", "blockquoteStart"]) {
    expect({ text, sent: analog.code.includes(text) }).toEqual({ text, sent: true });
    expect({ text, sent: strata.code.includes(text) }).toEqual({ text, sent: false });
  }

  // One page for search engines, and the old address leads to it.
  expect(await (await request.get("/demos/markdown-without-strata")).text()).toContain(
    'href="https://strata.andersseen.dev/demos/markdown"',
  );
  const old = await request.get("/demos/performance", { maxRedirects: 0 });

  expect(old.status()).toBe(301);
  expect(old.headers()["location"]).toBe("/demos/markdown");
});
