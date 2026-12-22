import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import * as fixtures from "../fixtures";
import * as registry from "../libs";

import type { Kind } from "../fixtures";
import type { Edit } from "../libs";

/**
 * Outcome of one library on one case: edit cost in UTF-16 units plus one cold
 * call, or why it failed.
 */
export type Check = {
  kind: Kind;
  case: string;
  lib: string;
  cost?: number;
  ms?: number;
  failure?: string;
};

const TIMEOUT_MS = 20_000;
const KINDS: Kind[] = ["chars", "words", "lines"];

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

let [lib, kind, index] = process.argv.slice(2);
let cases = await fixtures.cases();
let libs = await registry.libs();

if (lib && kind && index) {
  let impl = libs.find((l) => l.name === lib)?.impls[kind as Kind];
  let c = cases[kind as Kind][Number(index)]!;
  if (!impl) throw new Error(`Unknown ${lib} / ${kind}`);
  if (!impl.edits) {
    let start = performance.now();
    impl.run(c.a, c.b);
    console.log(
      JSON.stringify({ ms: performance.now() - start, failure: "unverified" }),
    );
    process.exit(0);
  }
  let start = performance.now();
  try {
    var edits = impl.edits(c.a, c.b);
  } catch (err) {
    console.log(
      JSON.stringify({
        failure: `error: ${err instanceof Error ? err.message : String(err)}`,
      }),
    );
    process.exit(0);
  }
  let ms = performance.now() - start;
  try {
    var cost = check(c.a, c.b, edits);
  } catch (err) {
    console.log(
      JSON.stringify({
        ms,
        failure: `invalid: ${err instanceof Error ? err.message : String(err)}`,
      }),
    );
    process.exit(0);
  }
  console.log(JSON.stringify({ ms, cost }));
  process.exit(0);
}

let results: Check[] = [];
for (let kind of KINDS) {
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

let dir = join(process.cwd(), "results");
await mkdir(dir, { recursive: true });
await writeFile(join(dir, "verify.json"), JSON.stringify(results, null, "\t"));
