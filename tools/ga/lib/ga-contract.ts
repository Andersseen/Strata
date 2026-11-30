import { GA_CRITERIA } from "./ga-catalog.ts";
import type { GaCriterion } from "./ga-catalog.ts";

/**
 * docs/RELEASE-1.0.md is the human-readable exit contract; the catalog is its executable copy. This
 * module reads the document's checkboxes so neither side can change without the other.
 */

export interface ContractItem {
  readonly checked: boolean;
  /** The item's text with its continuation lines, whitespace collapsed. */
  readonly text: string;
}

const normalize = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Every top-level checkbox in document order, with its indented continuation lines. */
export function parseContract(markdown: string): readonly ContractItem[] {
  const items: { checked: boolean; text: string }[] = [];
  let current: { checked: boolean; text: string } | null = null;

  for (const line of markdown.split("\n")) {
    const match = /^- \[( |x)\] (.*)$/.exec(line);

    if (match) {
      current = { checked: match[1] === "x", text: match[2]! };
      items.push(current);
    } else if (current && /^\s+\S/.test(line)) {
      current.text += ` ${line.trim()}`;
    } else {
      current = null;
    }
  }

  return items.map(({ checked, text }) => ({ checked, text: normalize(text) }));
}

/** Whether a document item states exactly this criterion (its evidence notes may follow). */
export const statesCriterion = (item: ContractItem, criterion: GaCriterion): boolean =>
  item.text === normalize(criterion.wording) ||
  item.text.startsWith(`${normalize(criterion.wording)} `);

/**
 * Drift between the document and the catalog: a different number or order of criteria, changed wording,
 * or a tick that the ledger does not back with PASS (or a PASS the document does not tick).
 */
export function contractProblems(
  markdown: string,
  passed: ReadonlySet<string>,
  criteria: readonly GaCriterion[] = GA_CRITERIA,
): string[] {
  const items = parseContract(markdown);
  const problems: string[] = [];

  if (items.length !== criteria.length) {
    problems.push(`RELEASE-1.0.md has ${items.length} criteria, the catalog ${criteria.length}`);
  }

  criteria.forEach((criterion, index) => {
    const item = items[index];

    if (!item) return;
    if (!statesCriterion(item, criterion)) {
      problems.push(
        `criterion ${criterion.criterion} (${criterion.id}) is worded differently in RELEASE-1.0.md: "${item.text.slice(0, 120)}"`,
      );
    } else if (item.checked !== passed.has(criterion.id)) {
      problems.push(
        item.checked
          ? `criterion ${criterion.criterion} (${criterion.id}) is ticked in RELEASE-1.0.md but not PASS in the ledger`
          : `criterion ${criterion.criterion} (${criterion.id}) is PASS in the ledger but not ticked in RELEASE-1.0.md`,
      );
    }
  });

  return problems;
}

/** The document's state of one criterion, found by wording (older revisions may have other items). */
export function tickOf(markdown: string | null, criterion: GaCriterion): boolean | null {
  if (markdown === null) return null;

  const item = parseContract(markdown).find((candidate) => statesCriterion(candidate, criterion));

  return item ? item.checked : null;
}
