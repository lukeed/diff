import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { bench, do_not_optimize, group, run, summary } from "mitata";

import { BUDGET_MS, skip } from "../check";
import * as fixtures from "../fixtures";
import * as registry from "../libs";

import type { Check } from "../check";
import type { Kind } from "../fixtures";

/** One benchmark row: mean time in nanoseconds, or why it was skipped. */
export type Result = {
  kind: Kind;
  case: string;
  lib: string;
  avg?: number;
  skipped?: string;
};

const WARMUP_MS = 250;

let runtime =
  typeof Bun === "undefined" ? `node ${process.version}` : `bun ${Bun.version}`;
let only = fixtures.SELECTED.filter((kind) =>
  process.argv.slice(2).includes(kind),
);

let dir = fixtures.RESULTS;
let checks: Check[] = JSON.parse(
  await readFile(join(dir, "verify.json"), "utf8"),
);
let kinds = only.length ? only : fixtures.SELECTED;
let cases = await fixtures.cases(kinds);
let libs = await registry.libs();
let rows: Result[] = [];
let order: Result[] = [];

console.log(`runtime: ${runtime}\n`);

function register<K extends Kind>(kind: K) {
  for (let c of cases[kind]) {
    summary(() => {
      group(`${kind}: ${c.name}`, () => {
        for (let lib of libs) {
          let impl = lib.impls[kind];
          if (!impl) continue;
          let skipped = skip(
            checks.find(
              (r) => r.kind === kind && r.case === c.name && r.lib === lib.name,
            ),
          );
          if (skipped) {
            rows.push({ kind, case: c.name, lib: lib.name, skipped });
            continue;
          }
          let start = performance.now();
          impl.run(c.a, c.b);
          let ms = performance.now() - start;
          if (ms > BUDGET_MS) {
            rows.push({
              kind,
              case: c.name,
              lib: lib.name,
              skipped: `>${BUDGET_MS / 1000}s (${Math.round(ms)}ms)`,
            });
            console.log(
              `skip ${kind}: ${c.name} / ${lib.name}: one call took ${Math.round(ms)}ms`,
            );
            continue;
          }
          let { run: fn } = impl;
          let { a, b } = c;
          for (
            let i = 0, until = performance.now() + WARMUP_MS;
            i < 1000 && performance.now() < until;
            i++
          )
            fn(a, b);
          bench(lib.name, () => do_not_optimize(fn(a, b)));
          order.push({ kind, case: c.name, lib: lib.name });
        }
      });
    });
  }
}

for (let kind of kinds) register(kind);
let { benchmarks } = await run();

benchmarks.forEach((trial, i) => {
  let row = order[i]!;
  if (trial.alias !== row.lib)
    throw new Error(`Result order mismatch: ${trial.alias} vs ${row.lib}`);
  let stats = trial.runs[0]?.stats;
  rows.push(stats ? { ...row, avg: stats.avg } : { ...row, skipped: "error" });
});

await mkdir(dir, { recursive: true });
let file = join(dir, `${typeof Bun === "undefined" ? "node" : "bun"}.json`);
await writeFile(file, JSON.stringify({ runtime, rows }, null, "\t"));
console.log(`\nwrote ${file}`);
