import type { Report, Runtime } from "./streaming.ts";

/** 900,000 bytes of a three-byte character: a real socket splits many of them between chunks. */
const EUROS = 300_000;

/** The dev server pretty-prints JSON, so the values are compared and not the text. */
function sameSummary(text: string, expected: unknown): boolean {
  try {
    return JSON.stringify(JSON.parse(text)) === JSON.stringify(expected);
  } catch {
    return false;
  }
}

/** `readText()`, `readJson()` and `readBody()` never corrupt a character split between chunks. */
export async function observeBodies(
  baseUrl: string,
  runtime: Runtime,
  report: Report,
): Promise<void> {
  const value = "€".repeat(EUROS);
  const json = JSON.stringify({ value });
  const cases = [
    { reader: "text", contentType: "application/json", length: json.length },
    { reader: "json", contentType: "application/json", length: EUROS },
    { reader: "body", contentType: "Application/Vnd.Strata+JSON", length: EUROS },
  ];

  for (const { reader, contentType, length } of cases) {
    const response = await fetch(`${baseUrl}/api/strata/bodies/${reader}`, {
      method: "POST",
      headers: { "content-type": contentType },
      body: json,
    });
    const text = await response.text();

    report(
      `${runtime}: the unvalidated ${reader} reader keeps every character of a 900 KB body`,
      response.status === 200 && sameSummary(text, { length, euros: EUROS, replaced: 0 }),
      `${response.status} ${text.slice(0, 300)}`,
    );
  }
}
