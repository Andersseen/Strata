/**
 * The controlled example behind /demos/security: three small files and the diagnostic a production
 * browser build answers them with. security-example.spec.ts writes these exact files to a temporary
 * project, runs a real Vite build with the Strata plugin and compares the result with
 * `SECURITY_DIAGNOSTIC`, so the page cannot drift from what the build does.
 *
 * The canary is synthetic: it protects nothing and exists so a scan has something to look for.
 */
export const SECURITY_CANARY = "SYNTHETIC_BILLING_CANARY_7f3a";

export const SECURITY_FILES = {
  "src/app/billing.repository.ts": `import "@strata-sc/server-components/server-only";

// Synthetic. A real module would hold a database client or a credential here.
export const BILLING_CANARY = "${SECURITY_CANARY}";

export function invoiceTotals(): number[] {
  return [120, 80, 45];
}
`,
  "src/app/totals-chart.ts": `// Browser code: the import below is the mistake.
import { invoiceTotals } from "./billing.repository";

export function renderChart(): string {
  return invoiceTotals().join(", ");
}
`,
  "src/main.ts": `import { renderChart } from "./app/totals-chart";

document.body.textContent = renderChart();
`,
} as const;

/** The same browser code after the fix: it receives plain data instead of importing the module. */
export const SECURITY_FIXED_FILES = {
  ...SECURITY_FILES,
  "src/app/totals-chart.ts": `// Browser code: it receives the totals as data.
export function renderChart(totals: readonly number[]): string {
  return totals.join(", ");
}
`,
  "src/main.ts": `import { renderChart } from "./app/totals-chart";

// In an application these arrive as an island's props, serialized by the Server Component.
document.body.textContent = renderChart([120, 80, 45]);
`,
} as const;

export const SECURITY_DIAGNOSTIC = `[strata] Server-only module entered the browser graph: src/app/billing.repository.ts
Imported from: src/app/totals-chart.ts
Reason: the module declares \`import "@strata-sc/server-components/server-only";\`.
Move the dependency behind the Server Component boundary (use it only from a @ServerComponent() or the server-owned components it renders, and pass plain data to the island through [strataClient]), or remove the browser import.
Import chain, from an entry of the browser build (the shortest the bundler reported; ties broken by module id):
  1. src/main.ts
  2. src/app/totals-chart.ts (import)
  3. src/app/billing.repository.ts (import "./billing.repository")  <- refused here, declares server-only
Boundary to correct: the import of src/app/billing.repository.ts in src/app/totals-chart.ts (step 2 to 3).`;
