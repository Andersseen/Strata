import { describe, expect, it } from "vitest";

import {
  MAX_BOUNDARY_ARRAY_LENGTH,
  MAX_BOUNDARY_DEPTH,
  MAX_BOUNDARY_NODES,
  MAX_BOUNDARY_OBJECT_KEYS,
  MAX_BOUNDARY_PROPS,
  checkBoundaryProps,
  checkParsedBoundaryProps,
} from "./boundary-protocol.js";

/**
 * The browser validates parsed JSON with a smaller walker than the server. For
 * any `JSON.parse` result the two must give the same verdict, the same message
 * and the same copy; the descriptor-based walker is the reference.
 */

/** Deterministic generator (mulberry32), so a failure names a reproducible case. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYS = ["a", "b", "long".repeat(60), "__proto__", "constructor", "prototype", "", "x.y"];
const LEAVES = ['"s"', "1", "-0", "1e999", "-1e999", "true", "null", "0.5"];

function json(next: () => number, depth: number): string {
  const roll = next();
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;

  if (depth > MAX_BOUNDARY_DEPTH + 2 || roll < 0.45) return pick(LEAVES);
  const size = Math.floor(next() * 4);
  const children = Array.from({ length: size }, () => json(next, depth + 1));

  if (roll < 0.65) return `[${children.join(",")}]`;
  const key = () => JSON.stringify(next() < 0.85 ? `k${Math.floor(next() * 9)}` : pick(KEYS));

  return `{${children.map((child) => `${key()}:${child}`).join(",")}}`;
}

const nest = (levels: number): string => "[".repeat(levels) + "1" + "]".repeat(levels);
const list = (count: number, item = "1"): string => `[${Array(count).fill(item).join(",")}]`;
const object = (count: number): string =>
  `{${Array.from({ length: count }, (_, index) => `"k${index}":1`).join(",")}}`;

const EDGES = [
  "null",
  "1",
  '"text"',
  "[]",
  "{}",
  object(MAX_BOUNDARY_PROPS),
  object(MAX_BOUNDARY_PROPS + 1),
  `{"a":${object(MAX_BOUNDARY_OBJECT_KEYS + 1)}}`,
  `{"a":${list(MAX_BOUNDARY_ARRAY_LENGTH)}}`,
  `{"a":${list(MAX_BOUNDARY_ARRAY_LENGTH + 1)}}`,
  `{"a":${nest(MAX_BOUNDARY_DEPTH)}}`,
  `{"a":${nest(MAX_BOUNDARY_DEPTH + 1)}}`,
  `{"a":${list(8, list(Math.ceil(MAX_BOUNDARY_NODES / 8)))}}`,
  '{"__proto__":1}',
  '{"a":{"__proto__":{"polluted":true}}}',
  '{"a":[{"constructor":1}]}',
  '{"a":1e999}',
];

function compare(text: string): boolean {
  let accepted = false;

  for (const structured of [true, false]) {
    const expected = checkBoundaryProps(JSON.parse(text), structured);
    const actual = checkParsedBoundaryProps(JSON.parse(text), structured);

    // toStrictEqual also compares prototypes: nested objects stay null-prototype.
    expect(actual, `${structured ? "v2" : "v1"} ${text.slice(0, 300)}`).toStrictEqual(expected);
    accepted ||= actual.ok;
  }

  return accepted;
}

describe("parsed-payload validation matches the reference walker", () => {
  it.each(EDGES)("at the limit case %#", (text) => {
    compare(text);
  });

  it("over 20 000 generated payloads, both accepted and refused", () => {
    const next = random(0x57a7a);
    let accepted = 0;

    for (let index = 0; index < 20_000; index++) {
      if (compare(`{"p":${json(next, 0)},"q":${json(next, 1)}}`)) accepted++;
    }

    expect(accepted).toBeGreaterThan(4_000);
    expect(accepted).toBeLessThan(19_000);
  });
});
