import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { cpus, tmpdir, totalmem, type } from "node:os";
import { join } from "node:path";

import * as diff from "../../src";
import * as patch from "../../src/patch";
import { allocated, FLAGS } from "../allocated";
import * as arrays from "../arrays";
import * as fixtures from "../fixtures";

import type { Case } from "../fixtures";

type Call =
  (Case & { fn: string }) | { name: string; array: number; minimal: boolean };
type Section = { title: string; text: string; calls: Call[] };
type Time = { wall: number; cpu: number };

const WARMUP_MS = 500;
const BATCH_MS = 15;
const BATCHES = 9;
const PROCESSES = 5;

let median = (xs: number[]) => xs.sort((x, y) => x - y)[xs.length >> 1]!;

/** Every timed call. For `parse` and `apply`, `b` is the patch text. */
const FNS: Record<string, (a: string, b: string) => unknown> = {
  chars: (a, b) => diff.chars(a, b),
  "chars minimal": (a, b) => diff.chars(a, b, { minimal: true }),
  words: (a, b) => diff.words(a, b),
  "words minimal": (a, b) => diff.words(a, b, { minimal: true }),
  lines: (a, b) => diff.lines(a, b),
  file: (a, b) => diff.file(a, b),
  create: (a, b) => patch.create(a, b),
  parse: (_, b) => patch.parse(b),
  apply: (a, b) => patch.apply(a, b),
  "apply read": (a, b) => {
    let out = patch.apply(a, b)!;
    return out.charCodeAt(out.length >> 1);
  },
};

async function sections(): Promise<Section[]> {
  let items: Section = {
    title: "Arrays",
    text: "Each process builds the arrays before timing. An edit replaces one item. The object case replaces items with new references that have the same fields.",
    calls: arrays.cases.flatMap(({ name }, array) => [
      { name: `\`arrays\` ${name}`, array, minimal: false },
      { name: `\`arrays\` ${name}, minimal`, array, minimal: true },
    ]),
  };
  if (process.env.BENCH_KIND === "arrays") return [items];

  let inputs = await fixtures.cases(["chars", "words", "lines"]);
  let versions = inputs.lines[4]!;
  let heavy = inputs.lines[5]!;
  let local = fixtures.insertion(versions);

  let patches = ({ a, b, name }: Case): Call[] => {
    let text = patch.create(a, b);
    return [
      { name: `\`patch.create\` ${name}`, fn: "create", a, b },
      { name: `\`patch.parse\` ${name}`, fn: "parse", a, b: text },
      { name: `\`patch.apply\` ${name}`, fn: "apply", a, b: text },
      { name: `\`patch.apply\` ${name}, + read`, fn: "apply read", a, b: text },
    ];
  };

  return [
    {
      title: "One insertion in a large file",
      text: "The input is `checker.ts` from TypeScript v5.8.3 (53,015 lines) with one `X` inserted after the first `return` past the midpoint.",
      calls: ["chars", "words", "lines", "file"].map((fn) => ({
        name: `\`${fn}\``,
        fn,
        a: local.a,
        b: local.b,
      })),
    },
    {
      title: "Characters and words",
      text: "The edit counts are seeded mutations, not the length of the resulting edit script. Rows marked `minimal` use `{ minimal: true }`.",
      calls: (["chars", "words"] as const).flatMap((fn) =>
        inputs[fn].flatMap(({ a, b, name }) => [
          { name: `\`${fn}\` ${name}`, fn, a, b },
          { name: `\`${fn}\` ${name}, minimal`, fn: `${fn} minimal`, a, b },
        ]),
      ),
    },
    {
      title: "Lines and files",
      text: "`checker.ts` 5.8→5.9 compares TypeScript v5.8.3 with v5.9.2. The 8,000-edit case applies seeded changes to the v5.8.3 file.",
      calls: ["lines", "file"].flatMap((fn) =>
        inputs.lines.map(({ a, b, name }) => ({
          name: `\`${fn}\` ${name}`,
          fn,
          a,
          b,
        })),
      ),
    },
    {
      title: "Patches",
      text: "`parse` and `apply` use prebuilt patch text. `apply` includes parsing. Rows marked “+ read” also read the middle character of the returned string, which can force the engine to materialize it.",
      calls: [local, versions, heavy].flatMap(patches),
    },
    items,
  ];
}

function time(run: () => unknown): Time {
  let kept: unknown;
  let calls = 0,
    start = performance.now(),
    spent = 0;
  while (spent < WARMUP_MS) {
    kept = run();
    calls++;
    spent = performance.now() - start;
  }
  let size = Math.max(1, Math.ceil((BATCH_MS * calls) / spent));
  let wall: number[] = [],
    cpu: number[] = [];
  for (let i = 0; i < BATCHES; i++) {
    let used = process.cpuUsage();
    let from = performance.now();
    for (let j = 0; j < size; j++) kept = run();
    wall.push(((performance.now() - from) * 1000) / size);
    used = process.cpuUsage(used);
    cpu.push((used.user + used.system) / size);
  }
  if (kept === undefined) throw new Error("The call returned nothing");
  return { wall: median(wall), cpu: median(cpu) };
}

let [mode, input] = process.argv.slice(2);

function prepare(call: Call) {
  if ("array" in call) {
    let { a, b } = arrays.cases[call.array]!.create();
    return call.minimal
      ? () => diff.arrays<unknown>(a, b, { minimal: true })
      : () => diff.arrays<unknown>(a, b);
  }
  let { fn, a, b } = call;
  let run = FNS[fn];
  if (!run) throw new Error(`Unknown call ${fn}`);
  return () => run(a, b);
}

if (mode && input) {
  let run = prepare(JSON.parse(await readFile(input, "utf8")));
  console.log(JSON.stringify(mode === "time" ? time(run) : allocated(run)));
  process.exit(0);
}

let file = join(process.cwd(), "results.md");
let version = spawnSync("node", ["--version"], { encoding: "utf8" });
let cores = cpus();
let machine = `${type()} ${process.arch} (${cores[0]!.model}, ${cores.length} vCPUs, ${Math.ceil(totalmem() / 2 ** 30)} GB) with Node ${version.stdout.trim()} and Bun ${Bun.version}`;
let saved: string[] = [];
if (process.env.BENCH_KIND) {
  if (process.env.BENCH_KIND !== "arrays")
    throw new Error("Only arrays can be timed separately with bench calls");
  let [header, ...tables] = (await readFile(file, "utf8")).split(/(?=^## )/m);
  if (
    !header?.includes(`Measured on ${machine}.`) ||
    !tables.pop()?.startsWith("## Method\n")
  )
    throw new Error("Run bench calls in full to refresh the environment");
  saved = tables
    .filter((s) => !s.startsWith("## Arrays\n"))
    .map((s) => s.trimEnd() + "\n");
}

// Each process loads one input. Building them all there would grow its heap and skew the times.
let dir = await mkdtemp(join(tmpdir(), "calls-"));
let all = await sections();
let total = 0;
for (let { calls } of all)
  for (let call of calls)
    await writeFile(join(dir, `${total++}.json`), JSON.stringify(call));

function child<T>(bin: string, flags: string[], mode: string, at: number): T {
  let out = spawnSync(
    bin,
    [...flags, process.argv[1]!, mode, join(dir, `${at}.json`)],
    {
      encoding: "utf8",
      timeout: 60_000,
    },
  );
  if (out.status !== 0) throw new Error(out.stderr || `${bin} timed out`);
  return JSON.parse(out.stdout);
}

function micros(us: number): string {
  let digits = us < 10 ? 3 : us < 100 ? 2 : us < 1000 ? 1 : 0;
  return us.toLocaleString("en", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

let times: Record<"node" | "bun", Time[][]> = { node: [], bun: [] };

// One pass over every case per round, so a slow spell never hits all runs of one case.
for (let round = 0; round < PROCESSES; round++) {
  for (let i = 0; i < total; i++) {
    (times.node[i] ??= []).push(child<Time>("node", [], "time", i));
    (times.bun[i] ??= []).push(child<Time>(process.execPath, [], "time", i));
  }
  console.log(`timed ${round + 1}/${PROCESSES}`);
}

let at = 0;
let body = all.map(({ title, text, calls }) => {
  let rows = calls.map(({ name }) => {
    let mid = (runs: Time[], key: keyof Time) =>
      micros(median(runs.map((run) => run[key])));
    let node = times.node[at]!,
      bun = times.bun[at]!;
    let { bytes } = child<{ bytes: number }>("node", FLAGS, "memory", at++);
    return `| ${name} | ${mid(node, "wall")} | ${mid(bun, "wall")} | ${mid(node, "cpu")} | ${mid(bun, "cpu")} | ${bytes.toLocaleString("en")} |`;
  });
  return `## ${title}

${text}

| Case | Node elapsed (µs) | Bun elapsed (µs) | Node CPU (µs) | Bun CPU (µs) | Node allocation (B) |
| :--- | ---: | ---: | ---: | ---: | ---: |
${rows.join("\n")}
`;
});

await rm(dir, { recursive: true });

await writeFile(
  file,
  `<!-- Generated by \`bun bench calls\`. Do not edit. -->

# @lukeed/diff per-call results

Measured on ${machine}. The tables show median times and estimated allocation per warm call. Lower is better.

Times are in microseconds (µs). CPU includes user and system time across process threads, so it can exceed elapsed time. Allocation is in bytes (B), including the result and typed array buffers, not peak or retained memory.

${[...saved, ...body].join("\n")}
## Method

- **Timing:** ${PROCESSES} fresh processes per case and runtime. Each process warms up for at least ${WARMUP_MS} ms, then runs ${BATCHES} calibrated batches. The tables report the median of the process medians. Imports and input preparation are outside the timed region.
- **Allocation:** a separate Node process per case, measured as in the [cross-library memory runs](readme.md#method).
- **Inputs:** see [fixtures.ts](fixtures.ts) for text, [arrays.ts](arrays.ts) for arrays, and [scripts/calls.ts](scripts/calls.ts) for the calls. The [cross-library results](readme.md#results) are mitata averages from one shared process, so they differ from these.
`,
);
console.log(`wrote ${file}`);
