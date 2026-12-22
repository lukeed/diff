import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { arrayCost } from "../check";
import * as fixtures from "../fixtures";
import * as registry from "../libs";

import type { Check } from "../check";
import type { Edit } from "../libs";

const TIMEOUT_MS = 20_000;

function check(a: string, b: string, edits: Edit[]): number {
  let pa = 0,
    pb = 0,
    cost = 0;
  for (let [as, ae, bs, be] of edits) {
    if (as < pa || bs < pb || ae < as || be < bs)
      throw new Error(`unordered edit at ${as}/${bs}`);
    if (as - pa !== bs - pb || a.slice(pa, as) !== b.slice(pb, bs))
      throw new Error(`unequal gap before ${as}/${bs}`);
    cost += ae - as + (be - bs);
    pa = ae;
    pb = be;
  }
  if (a.length - pa !== b.length - pb || a.slice(pa) !== b.slice(pb))
    throw new Error("unequal tail");
  return cost;
}

function verify<T>(run: () => T, cost?: (result: T) => number) {
  let start = performance.now();
  try {
    var result = run();
  } catch (err) {
    return {
      failure: `error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  let ms = performance.now() - start;
  if (!cost) return { ms, failure: "unverified" };
  try {
    return { ms, cost: cost(result) };
  } catch (err) {
    return {
      ms,
      failure: `invalid: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

let [lib, mode, index] = process.argv.slice(2);
let cases = await fixtures.cases(fixtures.SELECTED);
let libs = await registry.libs();

if (lib && mode && index) {
  let kind = fixtures.KINDS.find((k) => k === mode);
  let impls = libs.find((l) => l.name === lib)?.impls;
  if (!kind || !impls?.[kind]) throw new Error(`Unknown ${lib} / ${mode}`);
  if (kind === "arrays") {
    let { a, b } = cases.arrays[Number(index)]!;
    let { run } = impls.arrays!;
    console.log(
      JSON.stringify(
        verify(
          () => run(a, b),
          (result) => arrayCost(a, b, result),
        ),
      ),
    );
  } else {
    let { a, b } = cases[kind][Number(index)]!;
    let { run, edits } = impls[kind]!;
    let result = edits
      ? verify(
          () => edits(a, b),
          (result) => check(a, b, result),
        )
      : verify(() => run(a, b));
    console.log(JSON.stringify(result));
  }
  process.exit(0);
}

let results: Check[] = [];
for (let kind of fixtures.SELECTED) {
  console.log(`\n## ${kind}\n`);
  console.log(`| library | ${cases[kind].map((c) => c.name).join(" | ")} |`);
  console.log(`| --- | ${cases[kind].map(() => "---:").join(" | ")} |`);
  for (let { name, impls } of libs) {
    if (!impls[kind]) continue;
    let cells: string[] = [];
    for (let [i, c] of cases[kind].entries()) {
      let child = Bun.spawn(["bun", import.meta.path, name, kind, String(i)], {
        stdout: "pipe",
        stderr: "inherit",
        timeout: TIMEOUT_MS,
      });
      let output = await new Response(child.stdout).text();
      await child.exited;
      let row: Check = { kind, case: c.name, lib: name };
      if (child.signalCode) row.failure = `timeout (>${TIMEOUT_MS / 1000}s)`;
      else Object.assign(row, JSON.parse(output));
      results.push(row);
      let time =
        row.ms === undefined
          ? ""
          : ` (${row.ms < 10 ? row.ms.toFixed(1) : Math.round(row.ms)}ms)`;
      cells.push(
        row.failure
          ? `${row.failure}${time}`
          : `${row.cost!.toLocaleString("en")}${time}`,
      );
    }
    console.log(`| ${name} | ${cells.join(" | ")} |`);
  }
}

let dir = fixtures.RESULTS;
await mkdir(dir, { recursive: true });
await writeFile(join(dir, "verify.json"), JSON.stringify(results, null, "\t"));
