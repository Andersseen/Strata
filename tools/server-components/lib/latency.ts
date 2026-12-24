/** Nearest-rank percentile (no interpolation): the smallest sample ≥ p % of all samples. */
export function percentile(samples: readonly number[], p: number): number | null {
  if (samples.length === 0 || !(p >= 0 && p <= 100)) return null;

  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));

  return sorted[rank - 1]!;
}

export interface Sample {
  /** Milliseconds from a monotonic clock. */
  readonly ms: number;
  /** Whether the response passed the semantic check; invalid responses never enter a percentile. */
  readonly valid: boolean;
  readonly status: number;
}

export interface LatencySummary {
  readonly requests: number;
  readonly valid: number;
  readonly invalid: number;
  readonly statuses: Readonly<Record<string, number>>;
  readonly p50: number | null;
  readonly p90: number | null;
  readonly p95: number | null;
  readonly min: number | null;
  readonly max: number | null;
}

export function summarizeLatency(samples: readonly Sample[]): LatencySummary {
  const valid = samples.filter((sample) => sample.valid).map((sample) => sample.ms);
  const statuses: Record<string, number> = {};

  for (const sample of samples) {
    const key = String(sample.status);

    statuses[key] = (statuses[key] ?? 0) + 1;
  }

  return {
    requests: samples.length,
    valid: valid.length,
    invalid: samples.length - valid.length,
    statuses,
    p50: percentile(valid, 50),
    p90: percentile(valid, 90),
    p95: percentile(valid, 95),
    min: valid.length === 0 ? null : Math.min(...valid),
    max: valid.length === 0 ? null : Math.max(...valid),
  };
}
