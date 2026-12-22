import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import * as fixtures from "../fixtures";
import * as registry from "../libs";

import type { Kind } from "../fixtures";
import type { Check } from "./verify";

/**
 * Bytes one warm call allocates, result included: the median of several calls,
 * or why it was skipped.
 */
export type Memory = {
  kind: Kind;
  case: string;
  lib: string;
  bytes?: number;
  min?: number;
  max?: number;
  skipped?: string;
};

declare const gc: () => void;

const BUDGET_MS = 1000;
const WARMUP_MS = 500;
const RUNS = 7;
const KINDS: Kind[] = ["chars", "words", "lines"];

let kept: unknown;

/**
 * Node only. Runs with `--expose-gc` and a fixed 256MB young space, so no GC
 * runs during a measured call. Each library and case gets its own process, so
 * JIT state and leftovers never leak between them. The measuring code is warmed
 * up too, then the cost of measuring an empty call (about 240 bytes) is
 * subtracted.
 */
function measure(fn: () => unknown): number {
  gc();
  gc();
  let m0 = process.memoryUsage();
  kept = fn();
  let m1 = process.memoryUsage();
  return m1.heapUsed + m1.arrayBuffers - (m0.heapUsed + m0.arrayBuffers);
}

let [lib, kind, index] = process.argv.slice(2);
let cases = await fixtures.cases();
let libs = await registry.libs();

if (lib && kind && index) {
  let impl = libs.find((l) => l.name === lib)?.impls[kind as Kind];
  if (!impl) throw new Error(`Unknown ${lib} / ${kind}`);
  let { a, b } = cases[kind as Kind][Number(index)]!;
  let until = performance.now() + WARMUP_MS;
  for (let i = 0; i < 50 && performance.now() < until; i++) impl.run(a, b);
  let median = (fn: () => unknown) => {
    let xs = Array.from({ length: RUNS }, () => measure(fn)).sort(
      (x, y) => x - y,
    );
    return [xs[RUNS >> 1]!, xs[0]!, xs[RUNS - 1]!];
  };
  let call = () => impl.run(a, b);
  let empty = () => undefined;
  for (let i = 0; i < 20; i++) (measure(empty), measure(call));
  let [med, min, max] = median(call);
  let [base] = median(empty);
  [med, min, max] = [med! - base!, min! - base!, max! - base!];
  console.log(JSON.stringify({ bytes: Math.max(0, med), min, max }));
  process.exit(0);
}

let dir = join(process.cwd(), "results");
let checks: Check[] = JSON.parse(
  await readFile(join(dir, "verify.json"), "utf8"),
);
let rows: Memory[] = [];

for (let kind of KINDS) {
  for (let [i, c] of cases[kind].entries()) {
    for (let { name, impls } of libs) {
      if (!impls[kind]) continue;
      let row: Memory = { kind, case: c.name, lib: name };
      let known = checks.find(
        (r) => r.kind === kind && r.case === c.name && r.lib === name,
      );
      if (
        known?.failure?.startsWith("timeout") ||
        known?.failure?.startsWith("error") ||
        (known?.ms ?? 0) > BUDGET_MS
      ) {
        rows.push({
          ...row,
          skipped: known?.failure ?? `>${BUDGET_MS / 1000}s`,
        });
        continue;
      }
      let child = spawnSync(
        process.execPath,
        [...process.execArgv, process.argv[1]!, name, kind, String(i)],
        {
          encoding: "utf8",
          timeout: 60_000,
        },
      );
      if (child.status !== 0) {
        rows.push({ ...row, skipped: "error" });
        console.log(
          `error ${kind}: ${c.name} / ${name}: ${child.stderr.trim().split("\n")[0]}`,
        );
        continue;
      }
      rows.push({ ...row, ...JSON.parse(child.stdout) });
      console.log(
        `${kind}: ${c.name} / ${name}: ${(rows.at(-1)!.bytes! / 1024).toFixed(1)} KB`,
      );
    }
  }
}

await mkdir(dir, { recursive: true });
await writeFile(
  join(dir, "memory.json"),
  JSON.stringify({ runtime: `node ${process.version}`, rows }, null, "\t"),
);
