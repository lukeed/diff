import * as js from "diff";

import * as diff from "../../src/index";
import * as patch from "../../src/patch";

import type { Change } from "../../src/index";

export type Mode = "chars" | "words" | "lines" | "patch";
export type Lib = "lukeed" | "jsdiff";

export type Job = { mode: Mode; a: string; b: string; minimal: boolean };

export type Message =
  | { type: "result"; id: Lib; out: Change[] | string; first: number }
  | { type: "progress"; id: Lib; median: number; count: number; of: number }
  | { type: "slow"; id: Lib; first: number }
  | { type: "timeout"; id: Lib; limit: number }
  | { type: "error"; id: Lib; message: string }
  | { type: "done" };

type Fn = (a: string, b: string) => Change[] | string | undefined;

type State = {
  fn: Fn;
  samples: number[];
  spent: number;
  n: number;
  off: boolean;
};

// diff gives up after this many ms and returns undefined.
const LIMIT = 10_000;
// A first call slower than this is timed once, not sampled.
const SLOW = 1000;
// Each sample runs a batch that takes about this many ms.
const TARGET = 8;
const SAMPLES = 21;
const BUDGET = 1500;

const send = (msg: Message) => postMessage(msg);
const tick = () => new Promise((r) => setTimeout(r, 0));

function tuples(list: js.ChangeObject<string>[]): Change[] {
  return list.map((c) => [c.removed ? -1 : c.added ? 1 : 0, c.value]);
}

function median(list: number[]): number {
  let sorted = list.toSorted((x, y) => x - y);
  let mid = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function pick(id: Lib, mode: Mode, minimal: boolean): Fn {
  let opts = minimal ? { minimal: true } : undefined;
  if (id === "lukeed") {
    if (mode === "chars") return (a, b) => diff.chars(a, b, opts);
    if (mode === "words") return (a, b) => diff.words(a, b, opts);
    if (mode === "lines") return (a, b) => diff.lines(a, b);
    return (a, b) => patch.create(a, b, { from: "file.txt", to: "file.txt" });
  }
  let limit = { timeout: LIMIT };
  if (mode === "chars")
    return (a, b) => {
      let out = js.diffChars(a, b, limit);
      return out && tuples(out);
    };
  if (mode === "words")
    return (a, b) => {
      let out = js.diffWordsWithSpace(a, b, limit);
      return out && tuples(out);
    };
  if (mode === "lines")
    return (a, b) => {
      let out = js.diffLines(a, b, limit);
      return out && tuples(out);
    };
  return (a, b) =>
    js.createPatch("file.txt", a, b, undefined, undefined, { context: 3 });
}

onmessage = async ({ data }: MessageEvent<Job>) => {
  let { mode, a, b, minimal } = data;
  let ids: Lib[] = ["lukeed", "jsdiff"];
  let state: Partial<Record<Lib, State>> = {};

  for (let id of ids) {
    let fn = pick(id, mode, id === "lukeed" && minimal);
    let start = performance.now();
    try {
      var out = fn(a, b);
    } catch (err) {
      send({
        type: "error",
        id,
        message: String(err instanceof Error ? err.message : err),
      });
      continue;
    }
    let first = performance.now() - start;
    if (out === undefined) {
      send({ type: "timeout", id, limit: LIMIT });
      continue;
    }
    send({ type: "result", id, out, first });
    state[id] = { fn, samples: [], spent: 0, n: 1, off: first > SLOW };
    if (first > SLOW) send({ type: "slow", id, first });
    await tick();
  }

  for (let id of ids) {
    let s = state[id];
    if (!s || s.off) continue;
    let start = performance.now();
    let calls = 0;
    do {
      s.fn(a, b);
      calls++;
    } while (performance.now() - start < 40 && calls < 2000);
    let per = (performance.now() - start) / calls;
    s.n = Math.max(
      1,
      Math.min(50_000, Math.ceil(TARGET / Math.max(per, 0.0002))),
    );
    await tick();
  }

  for (let round = 0; round < SAMPLES; round++) {
    let order: Lib[] = round % 2 ? ["jsdiff", "lukeed"] : ids;
    let any = false;
    for (let id of order) {
      let s = state[id];
      if (!s || s.off || s.spent > BUDGET) continue;
      any = true;
      let start = performance.now();
      for (let k = 0; k < s.n; k++) s.fn(a, b);
      let dt = performance.now() - start;
      s.spent += dt;
      s.samples.push(dt / s.n);
      if (dt < TARGET / 2)
        s.n = Math.min(50_000, Math.ceil((s.n * TARGET) / Math.max(dt, 0.1)));
      send({
        type: "progress",
        id,
        median: median(s.samples),
        count: s.samples.length,
        of: SAMPLES,
      });
      await tick();
    }
    if (!any) break;
  }
  send({ type: "done" });
};
