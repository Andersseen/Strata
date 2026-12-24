import { describe, expect, it } from "vitest";

import { percentile, summarizeLatency } from "./lib/latency.ts";

describe("statistics", () => {
  it("uses nearest-rank percentiles", () => {
    const samples = Array.from({ length: 100 }, (_, i) => i + 1);

    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 90)).toBe(90);
    expect(percentile(samples, 95)).toBe(95);
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([], 50)).toBeNull();
    expect(percentile(samples, 101)).toBeNull();
  });

  it("excludes invalid responses from every percentile but still counts them", () => {
    const summary = summarizeLatency([
      { ms: 1, valid: true, status: 200 },
      { ms: 2, valid: true, status: 200 },
      { ms: 0.01, valid: false, status: 500 },
      { ms: 0.02, valid: false, status: 200 },
    ]);

    expect(summary.requests).toBe(4);
    expect(summary.valid).toBe(2);
    expect(summary.invalid).toBe(2);
    expect(summary.statuses).toEqual({ "200": 3, "500": 1 });
    expect(summary.min).toBe(1);
    expect(summary.p50).toBe(1);
  });

  it("reports no latency at all when every response is invalid", () => {
    const summary = summarizeLatency([{ ms: 0.5, valid: false, status: 500 }]);

    expect(summary.p50).toBeNull();
    expect(summary.p95).toBeNull();
    expect(summary.valid).toBe(0);
  });
});
