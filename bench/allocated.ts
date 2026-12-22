/** Bytes one warm call allocates, result included, over several calls. */
export type Allocation = {
  bytes: number;
  min: number;
  max: number;
};

declare const gc: () => void;

/** V8 flags `allocated` needs: a young space so large that no GC runs in it. */
export const FLAGS = [
  "--expose-gc",
  "--min-semi-space-size=256",
  "--max-semi-space-size=256",
];

const WARMUP_MS = 500;
const RUNS = 7;

let kept: unknown;

function measure(fn: () => unknown): number {
  gc();
  gc();
  let m0 = process.memoryUsage();
  kept = fn();
  let m1 = process.memoryUsage();
  return m1.heapUsed + m1.arrayBuffers - (m0.heapUsed + m0.arrayBuffers);
}

/**
 * Median bytes one warm call allocates. Node only, started with `FLAGS`. Use a
 * new process per call site, so JIT state and leftovers never leak between
 * them. The measuring code is warmed up too, then the cost of measuring an
 * empty call (about 240 bytes) is subtracted.
 */
export function allocated(call: () => unknown): Allocation {
  let until = performance.now() + WARMUP_MS;
  for (let i = 0; i < 50 && performance.now() < until; i++) call();
  let median = (fn: () => unknown) => {
    let xs = Array.from({ length: RUNS }, () => measure(fn)).sort(
      (x, y) => x - y,
    );
    return [xs[RUNS >> 1]!, xs[0]!, xs[RUNS - 1]!];
  };
  let empty = () => undefined;
  for (let i = 0; i < 20; i++) (measure(empty), measure(call));
  let [med, min, max] = median(call);
  let [base] = median(empty);
  return {
    bytes: Math.max(0, med! - base!),
    min: min! - base!,
    max: max! - base!,
  };
}
