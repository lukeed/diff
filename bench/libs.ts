import { createRequire } from "node:module";

import {
  diffArrays,
  diffChars,
  diffLines,
  diffWords,
  diffWordsWithSpace,
} from "diff";
import fastDiff from "fast-diff";
import DiffMatchPatch from "diff-match-patch";
import { makeDiff } from "@sanity/diff-match-patch";
import {
  diffCharsToLines,
  diffLinesToChars,
  diffMain,
} from "diff-match-patch-es";
import { calcSlices } from "fast-myers-diff";
import { getPatch } from "fast-array-diff";
import * as myers from "myers-diff";
import { line, str, word } from "@jsonjoy.com/diff";
import { SequenceMatcher } from "difflib";
import { Diff as MDiff } from "mdiff";
import { createDiffComputer } from "@vscode/diff";

import * as ours from "../src";

import type { ArrayChange } from "diff";

import type { Input, Kind } from "./fixtures";

/** A replaced range: `a[0..1)` becomes `b[2..3)`, in UTF-16 offsets. */
export type Edit = [aStart: number, aEnd: number, bStart: number, bEnd: number];

type Segment = ours.Change<unknown[]>;
export type ArrayResult = Segment[] | ArrayChange<unknown>[];

export type Impl<K extends Kind> = {
  run: (a: Input[K], b: Input[K]) => K extends "arrays" ? ArrayResult : unknown;
  edits?: (a: Input[K], b: Input[K]) => Edit[];
};

export type Lib = {
  name: string;
  /** The import the bundle size is measured on. */
  entry: string;
  impls: { [K in Kind]?: Impl<K> };
};

const diffSequences: typeof import("@jest/diff-sequences").default =
  createRequire(import.meta.url)("@jest/diff-sequences").default;

const WORD_RE = /[\p{L}\p{M}\p{N}_]+|\s+|[^]/gu;

function splitLines(s: string): string[] {
  let out: string[] = [];
  let pos = 0;
  while (pos < s.length) {
    let next = s.indexOf("\n", pos) + 1 || s.length;
    out.push(s.slice(pos, next));
    pos = next;
  }
  return out;
}

function splitWords(s: string): string[] {
  return s.match(WORD_RE) ?? [];
}

function offsets(tokens: string[]): number[] {
  let out = [0];
  for (let t of tokens) out.push(out[out.length - 1]! + t.length);
  return out;
}

function fromTuples(
  a: string,
  b: string,
  changes: Iterable<readonly [number, string]>,
): Edit[] {
  let out: Edit[] = [];
  let pa = 0,
    pb = 0;
  let open: Edit | undefined;
  for (let [op, text] of changes) {
    if (!text) continue;
    if (op === 0) {
      if (!a.startsWith(text, pa) || !b.startsWith(text, pb))
        throw new Error(`bad equal at ${pa}/${pb}`);
      pa += text.length;
      pb += text.length;
      open = undefined;
      continue;
    }
    if (!open) out.push((open = [pa, pa, pb, pb]));
    if (op < 0) {
      if (!a.startsWith(text, pa)) throw new Error(`bad delete at ${pa}`);
      pa += text.length;
      open[1] = pa;
    } else {
      if (!b.startsWith(text, pb)) throw new Error(`bad insert at ${pb}`);
      pb += text.length;
      open[3] = pb;
    }
  }
  if (pa !== a.length || pb !== b.length)
    throw new Error(`incomplete: ${pa}/${a.length} ${pb}/${b.length}`);
  return out;
}

function fromRanges(
  ta: string[],
  tb: string[],
  ranges: Iterable<readonly [number, number, number, number]>,
): Edit[] {
  let oa = offsets(ta),
    ob = offsets(tb);
  let out: Edit[] = [];
  for (let [as, ae, bs, be] of ranges)
    out.push([oa[as]!, oa[ae]!, ob[bs]!, ob[be]!]);
  return out;
}

function fromCommon(
  n: number,
  m: number,
  common: [number, number, number][],
): [number, number, number, number][] {
  let out: [number, number, number, number][] = [];
  let pa = 0,
    pb = 0;
  for (let [len, ai, bi] of common) {
    if (ai > pa || bi > pb) out.push([pa, ai, pb, bi]);
    pa = ai + len;
    pb = bi + len;
  }
  if (pa < n || pb < m) out.push([pa, n, pb, m]);
  return out;
}

function jsdiff(
  changes: { value: string; added: boolean; removed: boolean }[],
): [number, string][] {
  return changes.map((c) => [c.added ? 1 : c.removed ? -1 : 0, c.value]);
}

function slices<T>(xs: T[], ys: T[]) {
  return [...calcSlices(xs, ys)];
}

function segments(
  a: unknown[],
  b: unknown[],
  scan: (emit: (...range: Edit) => void) => void,
): Segment[] {
  let out: Segment[] = [];
  let at = 0;
  scan((as, ae, bs, be) => {
    if (at < as) out.push([0, a.slice(at, as)]);
    if (as < ae) out.push([-1, a.slice(as, ae)]);
    if (bs < be) out.push([1, b.slice(bs, be)]);
    at = ae;
  });
  if (at < a.length) out.push([0, a.slice(at)]);
  return out;
}

function jestArrays(a: unknown[], b: unknown[]): Segment[] {
  return segments(a, b, (emit) => {
    let pa = 0,
      pb = 0;
    diffSequences(
      a.length,
      b.length,
      (i, j) => a[i] === b[j],
      (len, i, j) => {
        if (pa < i || pb < j) emit(pa, i, pb, j);
        pa = i + len;
        pb = j + len;
      },
    );
    if (pa < a.length || pb < b.length) emit(pa, a.length, pb, b.length);
  });
}

function patchArrays(a: unknown[], b: unknown[]): Segment[] {
  let out: Segment[] = [];
  let at = 0;
  for (let { type, oldPos, items } of getPatch(a, b)) {
    if (at < oldPos) out.push([0, a.slice(at, oldPos)]);
    out.push([type === "remove" ? -1 : 1, items]);
    at = oldPos + (type === "remove" ? items.length : 0);
  }
  if (at < a.length) out.push([0, a.slice(at)]);
  return out;
}

function referenceKeys(a: unknown[], b: unknown[]): [unknown[], unknown[]] {
  if (typeof a[0] !== "object" && typeof b[0] !== "object") return [a, b];
  let ids = new Map<unknown, number>();
  let key = (item: unknown) => {
    let id = ids.get(item);
    if (id === undefined) ids.set(item, (id = ids.size));
    return id;
  };
  return [a.map(key), b.map(key)];
}

function myersArrays(a: unknown[], b: unknown[]): Segment[] {
  let [x, y] = referenceKeys(a, b);
  return segments(a, b, (emit) => {
    let delta = 0;
    for (let { lhs, rhs } of myers.diff(x, y, { compare: "chars" })) {
      let i = lhs.del ? lhs.at : rhs.at - delta;
      let j = rhs.add ? rhs.at : i + delta;
      emit(i, i + lhs.del, j, j + rhs.add);
      delta += rhs.add - lhs.del;
    }
  });
}

function jest<T>(
  xs: ArrayLike<T>,
  ys: ArrayLike<T>,
): [number, number, number][] {
  let common: [number, number, number][] = [];
  diffSequences(
    xs.length,
    ys.length,
    (i, j) => xs[i] === ys[j],
    (n, ai, bi) => void common.push([n, ai, bi]),
  );
  return common;
}

function jestChars(a: string, b: string): [number, number, number][] {
  let common: [number, number, number][] = [];
  diffSequences(
    a.length,
    b.length,
    (i, j) => a.charCodeAt(i) === b.charCodeAt(j),
    (n, ai, bi) => void common.push([n, ai, bi]),
  );
  return common;
}

function arrayPatch<T>(xs: T[], ys: T[]): [number, number, number, number][] {
  let out: [number, number, number, number][] = [];
  let delta = 0;
  for (let p of getPatch(xs, ys)) {
    let len = p.items.length;
    if (p.type === "remove")
      (out.push([p.oldPos, p.oldPos + len, p.oldPos + delta, p.oldPos + delta]),
        (delta -= len));
    else
      (out.push([p.oldPos, p.oldPos, p.newPos, p.newPos + len]),
        (delta += len));
  }
  return out;
}

function mdiffScan<T>(
  xs: T[] | string,
  ys: T[] | string,
): [number, number, number, number][] {
  let out: [number, number, number, number][] = [];
  if (typeof xs === "string" && typeof ys === "string")
    new MDiff(xs, ys).scanDiff(
      (as, ae, bs, be) => void out.push([as, ae, bs, be]),
    );
  else if (typeof xs !== "string" && typeof ys !== "string")
    new MDiff(xs, ys).scanDiff(
      (as, ae, bs, be) => void out.push([as, ae, bs, be]),
    );
  return out;
}

function myersEdits(a: string, b: string, kind: "chars" | "lines"): Edit[] {
  let oa =
    kind === "lines" ? offsets(a.split("\n").map((l) => l + "\n")) : undefined;
  let ob =
    kind === "lines" ? offsets(b.split("\n").map((l) => l + "\n")) : undefined;
  let at = (o: number[] | undefined, i: number, len: number) =>
    o ? Math.min(o[i]!, len) : i;
  let delta = 0;
  return myers.diff(a, b, { compare: kind }).map((c) => {
    let as = kind === "lines" ? c.lhs.at : c.lhs.pos;
    let bs = as + delta;
    delta += c.rhs.add - c.lhs.del;
    return [
      at(oa, as, a.length),
      at(oa, as + c.lhs.del, a.length),
      at(ob, bs, b.length),
      at(ob, bs + c.rhs.add, b.length),
    ];
  });
}

function jsonjoyLines(a: string, b: string): Edit[] {
  let la = a.split("\n"),
    lb = b.split("\n");
  let oa = offsets(la.map((l) => l + "\n")),
    ob = offsets(lb.map((l) => l + "\n"));
  let out: Edit[] = [];
  let pa = 0,
    pb = 0;
  for (let [type, src, dst] of line.diff(la, lb)) {
    if (type === 0) {
      pa = src + 1;
      pb = dst + 1;
      continue;
    }
    let as = type === 1 ? pa : src,
      bs = type === -1 ? pb : dst;
    let ae = type === 1 ? pa : src + 1,
      be = type === -1 ? pb : dst + 1;
    let last = out[out.length - 1];
    let edit: Edit = [
      Math.min(oa[as]!, a.length),
      Math.min(oa[ae]!, a.length),
      Math.min(ob[bs]!, b.length),
      Math.min(ob[be]!, b.length),
    ];
    if (last && last[1] === edit[0] && last[3] === edit[2])
      ((last[1] = edit[1]), (last[3] = edit[3]));
    else out.push(edit);
    pa = ae;
    pb = be;
  }
  return out;
}

function dmpLines(dmp: DiffMatchPatch, a: string, b: string) {
  let { chars1, chars2, lineArray } = dmp.diff_linesToChars_(a, b);
  let diffs = dmp.diff_main(chars1, chars2, false);
  dmp.diff_charsToLines_(diffs, lineArray);
  return diffs;
}

function esLines(a: string, b: string) {
  let { chars1, chars2, lineArray } = diffLinesToChars(a, b);
  let diffs = diffMain(chars1, chars2, undefined, false);
  diffCharsToLines(diffs, lineArray);
  return diffs;
}

/**
 * Every library in the comparison, with each mode it can serve. Library
 * defaults throughout.
 */
export async function libs(): Promise<Lib[]> {
  let dmp = new DiffMatchPatch();
  let vsts = await createDiffComputer();
  let vswasm = await createDiffComputer({ useWasm: true });
  let vscode =
    (computer: typeof vsts) =>
    (a: string, b: string): Edit[] => {
      let delta = 0;
      return computer.computeDiff(a, b).edits.replacements.map((r) => {
        let edit: Edit = [
          r.range.start,
          r.range.endExclusive,
          r.range.start + delta,
          r.range.start + delta + r.newText.length,
        ];
        delta += r.newText.length - (r.range.endExclusive - r.range.start);
        return edit;
      });
    };

  return [
    ...[false, true].map((minimal): Lib => ({
      name: minimal ? "@lukeed/diff (minimal)" : "@lukeed/diff",
      entry: `export { chars, words, lines } from "@lukeed/diff";`,
      impls: {
        arrays: {
          run: minimal ? (a, b) => ours.arrays(a, b, { minimal }) : ours.arrays,
        },
        chars: {
          run: (a, b) => ours.chars(a, b, { minimal }),
          edits: (a, b) => fromTuples(a, b, ours.chars(a, b, { minimal })),
        },
        words: {
          run: (a, b) => ours.words(a, b, { minimal }),
          edits: (a, b) => fromTuples(a, b, ours.words(a, b, { minimal })),
        },
        ...(!minimal && {
          lines: {
            run: ours.lines,
            edits: (a: string, b: string) => fromTuples(a, b, ours.lines(a, b)),
          },
        }),
      },
    })),
    {
      name: "@lukeed/diff (file)",
      entry: `export { file } from "@lukeed/diff";`,
      impls: {
        lines: {
          run: ours.file,
          edits: (a, b) => fromTuples(a, b, ours.file(a, b)),
        },
      },
    },
    {
      name: "diff",
      entry: `export { diffChars, diffWords, diffLines } from "diff";`,
      impls: {
        arrays: { run: diffArrays },
        chars: {
          run: diffChars,
          edits: (a, b) => fromTuples(a, b, jsdiff(diffChars(a, b))),
        },
        words: { run: diffWords },
        lines: {
          run: diffLines,
          edits: (a, b) => fromTuples(a, b, jsdiff(diffLines(a, b))),
        },
      },
    },
    {
      name: "diff (diffWordsWithSpace)",
      entry: `export { diffWordsWithSpace } from "diff";`,
      impls: {
        words: {
          run: diffWordsWithSpace,
          edits: (a, b) => fromTuples(a, b, jsdiff(diffWordsWithSpace(a, b))),
        },
      },
    },
    ...(typeof Bun !== "undefined" && Bun.diff
      ? [
          {
            name: "Bun.diff",
            entry: "",
            impls: {
              ...(typeof Bun.diff.arrays === "function" && {
                arrays: { run: Bun.diff.arrays },
              }),
              chars: {
                run: Bun.diff.chars,
                edits: (a: string, b: string) =>
                  fromTuples(a, b, jsdiff(Bun.diff.chars(a, b))),
              },
              words: {
                run: Bun.diff.words,
                edits: (a: string, b: string) =>
                  fromTuples(a, b, jsdiff(Bun.diff.words(a, b))),
              },
              lines: {
                run: Bun.diff.lines,
                edits: (a: string, b: string) =>
                  fromTuples(a, b, jsdiff(Bun.diff.lines(a, b))),
              },
            },
          },
        ]
      : []),
    {
      name: "fast-diff",
      entry: `export { default } from "fast-diff";`,
      impls: {
        chars: {
          run: fastDiff,
          edits: (a, b) => fromTuples(a, b, fastDiff(a, b)),
        },
      },
    },
    {
      name: "diff-match-patch",
      entry: `export { default } from "diff-match-patch";`,
      impls: {
        chars: {
          run: (a, b) => dmp.diff_main(a, b),
          edits: (a, b) => fromTuples(a, b, dmp.diff_main(a, b)),
        },
        lines: {
          run: (a, b) => dmpLines(dmp, a, b),
          edits: (a, b) => fromTuples(a, b, dmpLines(dmp, a, b)),
        },
      },
    },
    {
      name: "@sanity/diff-match-patch",
      entry: `export { makeDiff } from "@sanity/diff-match-patch";`,
      impls: {
        chars: {
          run: makeDiff,
          edits: (a, b) => fromTuples(a, b, makeDiff(a, b)),
        },
      },
    },
    {
      name: "diff-match-patch-es",
      entry: `export { diffMain, diffLinesToChars, diffCharsToLines } from "diff-match-patch-es";`,
      impls: {
        chars: {
          run: (a, b) => diffMain(a, b),
          edits: (a, b) => fromTuples(a, b, diffMain(a, b)),
        },
        lines: {
          run: esLines,
          edits: (a, b) => fromTuples(a, b, esLines(a, b)),
        },
      },
    },
    {
      name: "fast-myers-diff",
      entry: `export { calcSlices } from "fast-myers-diff";`,
      impls: {
        arrays: { run: slices },
        chars: {
          run: (a, b) => [...calcSlices(a, b)],
          edits: (a, b) => fromTuples(a, b, calcSlices(a, b)),
        },
        words: {
          run: (a, b) => slices(splitWords(a), splitWords(b)),
          edits: (a, b) =>
            fromTuples(
              a,
              b,
              slices(splitWords(a), splitWords(b)).map(
                ([op, xs]) => [op, xs.join("")] as const,
              ),
            ),
        },
        lines: {
          run: (a, b) => slices(splitLines(a), splitLines(b)),
          edits: (a, b) =>
            fromTuples(
              a,
              b,
              slices(splitLines(a), splitLines(b)).map(
                ([op, xs]) => [op, xs.join("")] as const,
              ),
            ),
        },
      },
    },
    {
      name: "@jest/diff-sequences",
      entry: `export { default } from "@jest/diff-sequences";`,
      impls: {
        arrays: { run: jestArrays },
        chars: {
          run: jestChars,
          edits: (a, b) =>
            fromCommon(a.length, b.length, jestChars(a, b)).map(
              ([as, ae, bs, be]) => [as, ae, bs, be],
            ),
        },
        words: {
          run: (a, b) => jest(splitWords(a), splitWords(b)),
          edits: (a, b) => {
            let ta = splitWords(a),
              tb = splitWords(b);
            return fromRanges(
              ta,
              tb,
              fromCommon(ta.length, tb.length, jest(ta, tb)),
            );
          },
        },
        lines: {
          run: (a, b) => jest(splitLines(a), splitLines(b)),
          edits: (a, b) => {
            let ta = splitLines(a),
              tb = splitLines(b);
            return fromRanges(
              ta,
              tb,
              fromCommon(ta.length, tb.length, jest(ta, tb)),
            );
          },
        },
      },
    },
    {
      name: "fast-array-diff",
      entry: `export { getPatch } from "fast-array-diff";`,
      impls: {
        arrays: { run: patchArrays },
        chars: {
          run: (a, b) => getPatch(a.split(""), b.split("")),
          edits: (a, b) => arrayPatch(a.split(""), b.split("")),
        },
        words: {
          run: (a, b) => getPatch(splitWords(a), splitWords(b)),
          edits: (a, b) => {
            let ta = splitWords(a),
              tb = splitWords(b);
            return fromRanges(ta, tb, arrayPatch(ta, tb));
          },
        },
        lines: {
          run: (a, b) => getPatch(splitLines(a), splitLines(b)),
          edits: (a, b) => {
            let ta = splitLines(a),
              tb = splitLines(b);
            return fromRanges(ta, tb, arrayPatch(ta, tb));
          },
        },
      },
    },
    {
      name: "myers-diff",
      entry: `export { diff } from "myers-diff";`,
      impls: {
        arrays: { run: myersArrays },
        chars: {
          run: (a, b) => myers.diff(a, b, { compare: "chars" }),
          edits: (a, b) => myersEdits(a, b, "chars"),
        },
        words: { run: (a, b) => myers.diff(a, b, { compare: "words" }) },
        lines: {
          run: (a, b) => myers.diff(a, b),
          edits: (a, b) => myersEdits(a, b, "lines"),
        },
      },
    },
    {
      name: "mdiff",
      entry: `export { Diff } from "mdiff";`,
      impls: {
        arrays: {
          run: (a, b) =>
            segments(a, b, (emit) => new MDiff(a, b).scanDiff(emit)),
        },
        chars: { run: mdiffScan, edits: mdiffScan },
        words: {
          run: (a, b) => mdiffScan(splitWords(a), splitWords(b)),
          edits: (a, b) => {
            let ta = splitWords(a),
              tb = splitWords(b);
            return fromRanges(ta, tb, mdiffScan(ta, tb));
          },
        },
        lines: {
          run: (a, b) => mdiffScan(splitLines(a), splitLines(b)),
          edits: (a, b) => {
            let ta = splitLines(a),
              tb = splitLines(b);
            return fromRanges(ta, tb, mdiffScan(ta, tb));
          },
        },
      },
    },
    {
      name: "@jsonjoy.com/diff",
      entry: `export { str, word, line } from "@jsonjoy.com/diff";`,
      impls: {
        chars: {
          run: str.diff,
          edits: (a, b) => fromTuples(a, b, str.diff(a, b)),
        },
        words: {
          run: word.diff,
          edits: (a, b) => fromTuples(a, b, word.diff(a, b)),
        },
        lines: {
          run: (a, b) => line.diff(a.split("\n"), b.split("\n")),
          edits: jsonjoyLines,
        },
      },
    },
    {
      name: "difflib",
      entry: `export { SequenceMatcher } from "difflib";`,
      impls: {
        arrays: {
          run: (a, b) =>
            segments(a, b, (emit) => {
              let [x, y] = referenceKeys(a, b);
              for (let [op, i, end, j, next] of new SequenceMatcher(
                null,
                x,
                y,
              ).getOpcodes())
                if (op !== "equal") emit(i, end, j, next);
            }),
        },
        lines: {
          run: (a, b) =>
            new SequenceMatcher(
              null,
              splitLines(a),
              splitLines(b),
            ).getOpcodes(),
          edits: (a, b) => {
            let ta = splitLines(a),
              tb = splitLines(b);
            let ops = new SequenceMatcher(null, ta, tb)
              .getOpcodes()
              .filter((op) => op[0] !== "equal");
            return fromRanges(
              ta,
              tb,
              ops.map(([, as, ae, bs, be]) => [as, ae, bs, be] as const),
            );
          },
        },
      },
    },
    {
      name: "@vscode/diff",
      entry: `export { createDiffComputer } from "@vscode/diff";`,
      impls: {
        lines: { run: (a, b) => vsts.computeDiff(a, b), edits: vscode(vsts) },
      },
    },
    {
      name: "@vscode/diff (wasm)",
      entry: `export { createDiffComputer } from "@vscode/diff";`,
      impls: {
        lines: {
          run: (a, b) => vswasm.computeDiff(a, b),
          edits: vscode(vswasm),
        },
      },
    },
  ];
}
