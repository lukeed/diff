import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Kind } from "../fixtures";
import type { Result } from "./run";
import type { Memory } from "./memory";
import type { Check } from "./verify";

type Run = { runtime: string; rows: Result[] };

const DIR = join(process.cwd(), "results");
const KINDS: Kind[] = ["chars", "words", "lines"];
const BASE = "@lukeed/diff";
/** Built into a runtime, so it is not compatible with the others. */
const NATIVE = new Set(["Bun.diff"]);

const label = (lib: string) => (NATIVE.has(lib) ? `${lib} †` : lib);

async function json<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(join(DIR, file), "utf8"));
}

function rate(ns: number): string {
  let ops = 1e9 / ns;
  if (ops >= 1e6) return `${(ops / 1e6).toFixed(2)}M`;
  if (ops >= 1e3) return `${(ops / 1e3).toFixed(ops >= 1e5 ? 0 : 1)}K`;
  return ops >= 10 ? ops.toFixed(0) : ops.toFixed(2);
}

function cell(run: Run, kind: Kind, name: string, lib: string): string {
  let row = run.rows.find(
    (r) => r.kind === kind && r.case === name && r.lib === lib,
  );
  if (!row) return "–";
  if (row.avg === undefined)
    return row.skipped?.startsWith("timeout")
      ? "timeout"
      : row.skipped?.startsWith("error")
        ? "error"
        : "skipped";
  let base = run.rows.find(
    (r) => r.kind === kind && r.case === name && r.lib === BASE,
  )?.avg;
  if (!base || lib === BASE) return `**${rate(row.avg)}**`;
  let ratio = base / row.avg;
  return `${rate(row.avg)} (${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)}×)`;
}

function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 2 : 1)} MB`;
}

let checks = await json<Check[]>("verify.json");
let memory = await json<{ runtime: string; rows: Memory[] }>("memory.json");
let runs = await Promise.all(
  ["bun.json", "node.json"].map((file) => json<Run>(file)),
);

console.log(
  "> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.",
);

for (let kind of KINDS) {
  let cases = [
    ...new Set(checks.filter((c) => c.kind === kind).map((c) => c.case)),
  ];
  let libs = [
    ...new Set(checks.filter((c) => c.kind === kind).map((c) => c.lib)),
  ];

  for (let run of runs) {
    console.log(
      `\n### ${kind}: ${run.runtime} (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)\n`,
    );
    console.log(`| library | ${cases.join(" | ")} |`);
    console.log(`| --- | ${cases.map(() => "---:").join(" | ")} |`);
    for (let lib of libs)
      console.log(
        `| ${label(lib)} | ${cases.map((c) => cell(run, kind, c, lib)).join(" | ")} |`,
      );
  }

  console.log(
    `\n### ${kind}: memory per call, ${memory.runtime} (bytes allocated by one warm call, result included; lower is better)\n`,
  );
  console.log(`| library | ${cases.join(" | ")} |`);
  console.log(`| --- | ${cases.map(() => "---:").join(" | ")} |`);
  for (let lib of libs) {
    let cells = cases.map((name) => {
      let row = memory.rows.find(
        (r) => r.kind === kind && r.case === name && r.lib === lib,
      );
      if (!row) return "–";
      if (row.bytes === undefined)
        return row.skipped?.startsWith("timeout")
          ? "timeout"
          : row.skipped?.startsWith("error")
            ? "error"
            : "skipped";
      return lib === BASE ? `**${bytes(row.bytes)}**` : bytes(row.bytes);
    });
    console.log(`| ${label(lib)} | ${cells.join(" | ")} |`);
  }

  console.log(
    `\n### ${kind}: edit cost (UTF-16 units marked changed; lower is better)\n`,
  );
  console.log(`| library | ${cases.join(" | ")} |`);
  console.log(`| --- | ${cases.map(() => "---:").join(" | ")} |`);
  for (let lib of libs) {
    let cells = cases.map((name) => {
      let check = checks.find(
        (c) => c.kind === kind && c.case === name && c.lib === lib,
      );
      if (!check) return "–";
      if (check.failure)
        return check.failure.split(":")[0]!.replace(/ \(.*/, "");
      return check.cost!.toLocaleString("en");
    });
    console.log(`| ${label(lib)} | ${cells.join(" | ")} |`);
  }
}
