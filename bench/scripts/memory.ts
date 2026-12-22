import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { allocated } from "../allocated";
import { skip } from "../check";
import * as fixtures from "../fixtures";
import * as registry from "../libs";

import type { Check } from "../check";
import type { Kind } from "../fixtures";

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

let [lib, mode, index] = process.argv.slice(2);
let cases = await fixtures.cases(fixtures.SELECTED);
let libs = await registry.libs();

function measure<K extends Kind>(kind: K) {
  let impl = libs.find((l) => l.name === lib)?.impls[kind];
  if (!impl) throw new Error(`Unknown ${lib} / ${kind}`);
  let { a, b } = cases[kind][Number(index)]!;
  return allocated(() => impl.run(a, b));
}

if (lib && mode && index) {
  let kind = fixtures.KINDS.find((k) => k === mode);
  if (!kind) throw new Error(`Unknown ${mode}`);
  console.log(JSON.stringify(measure(kind)));
  process.exit(0);
}

let dir = fixtures.RESULTS;
let checks: Check[] = JSON.parse(
  await readFile(join(dir, "verify.json"), "utf8"),
);
let rows: Memory[] = [];

for (let kind of fixtures.SELECTED) {
  for (let [i, c] of cases[kind].entries()) {
    for (let { name, impls } of libs) {
      if (!impls[kind]) continue;
      let row: Memory = { kind, case: c.name, lib: name };
      let skipped = skip(
        checks.find(
          (r) => r.kind === kind && r.case === c.name && r.lib === name,
        ),
      );
      if (skipped) {
        rows.push({ ...row, skipped });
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
