// Browser-only timing probe of the benchmark: fixture code, identical in all four arms. It never
// changes what an island does; the Strata runtime is not instrumented.
export interface ProbeEvent {
  readonly kind: "construct" | "render" | "effect" | "destroy";
  readonly slot: string;
  readonly at: number;
  readonly clickAt?: number;
}

export const now = (): number => (typeof performance === "undefined" ? 0 : performance.now());

export function probe(event: ProbeEvent): void {
  if (typeof window === "undefined") return;

  const target = window as unknown as { __perfProbe?: ProbeEvent[] };

  (target.__perfProbe ??= []).push(event);
}
