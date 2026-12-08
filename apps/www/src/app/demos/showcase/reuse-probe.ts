/**
 * Evidence of DOM reuse. Before Angular starts, `recordServerNodes` remembers the element objects
 * the server response produced. A set of objects cannot be serialized or rebuilt: an element is in
 * it after hydration only if hydration kept that very node instead of creating a new one.
 */
const KEY = "__strataServerNodes";
export const REUSE_PROBE = "data-reuse-probe";

type Holder = { [KEY]?: WeakSet<Element> };

export function recordServerNodes(document: Document): void {
  (globalThis as Holder)[KEY] = new WeakSet(document.querySelectorAll(`[${REUSE_PROBE}]`));
}

/** How many marked elements are in the document now, and how many of them the server created. */
export function reuseOf(document: Document): { readonly total: number; readonly reused: number } {
  const recorded = (globalThis as Holder)[KEY];
  const marked = [...document.querySelectorAll(`[${REUSE_PROBE}]`)];

  return {
    total: marked.length,
    reused: recorded ? marked.filter((element) => recorded.has(element)).length : 0,
  };
}
