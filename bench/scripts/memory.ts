import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { allocated } from "../allocated";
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

const BUDGET_MS = 1000;
const KINDS: Kind[] = ["chars", "words", "lines"];

let [lib, kind, index] = process.argv.slice(2);
let cases = await fixtures.cases();
let libs = await registry.libs();

if (lib && kind && index) {
  let impl = libs.find((l) => l.name === lib)?.impls[kind as Kind];
  if (!impl) throw new Error(`Unknown ${lib} / ${kind}`);
  let { a, b } = cases[kind as Kind][Number(index)]!;
  console.log(JSON.stringify(allocated(() => impl.run(a, b))));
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
