import { describe, expect, test } from "bun:test";

import * as diff from ".";

import type { Change } from ".";

const MODES = [false, true];

function source(changes: Change[]): string {
  return changes
    .filter((c) => c[0] <= 0)
    .map((c) => c[1])
    .join("");
}

function target(changes: Change[]): string {
  return changes
    .filter((c) => c[0] >= 0)
    .map((c) => c[1])
    .join("");
}

function wellFormed(changes: Change[]): void {
  for (let i = 0; i < changes.length; i++) {
    let [op, text] = changes[i]!;
    expect(text.length).toBeGreaterThan(0);
    let next = changes[i + 1];
    if (!next) continue;
    expect(next[0]).not.toBe(op);
    if (op === diff.INSERT) expect(next[0]).toBe(diff.EQUAL);
  }
}

function lcs(a: string[], b: string[], weighted = false): number {
  let prev = new Int32Array(b.length + 1);
  let curr = new Int32Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      curr[j] =
        a[i - 1] === b[j - 1]
          ? prev[j - 1]! + (weighted ? a[i - 1]!.length : 1)
          : Math.max(prev[j]!, curr[j - 1]!);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

function cost(changes: Change[], split: (s: string) => string[]): number {
  let total = 0;
  for (let [op, text] of changes)
    if (op !== diff.EQUAL) total += split(text).length;
  return total;
}

function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mutate(
  rand: () => number,
  input: string[],
  alphabet: string[],
  edits: number,
): string[] {
  let out = input.slice();
  for (let i = 0; i < edits; i++) {
    let at = Math.floor(rand() * (out.length + 1));
    let kind = rand();
    let token = alphabet[Math.floor(rand() * alphabet.length)]!;
    if (kind < 0.33) out.splice(at, 1);
    else if (kind < 0.66) out.splice(at, 0, token);
    else out.splice(at, 1, token);
  }
  return out;
}

function sample(
  rand: () => number,
  alphabet: string[],
  length: number,
): string[] {
  return Array.from(
    { length },
    () => alphabet[Math.floor(rand() * alphabet.length)]!,
  );
}

const charsOf = (s: string) => s.split("");
const linesOf = (s: string) => s.match(/[^\n]*\n|[^\n]+/g) ?? [];
const wordsOf = (s: string) =>
  s.match(/[\p{L}\p{M}\p{N}_]+|[^\S\n]+|[^]/gu) ?? [];

describe("chars", () => {
  test("examples", () => {
    expect(diff.chars("abc", "abd")).toEqual([
      [0, "ab"],
      [-1, "c"],
      [1, "d"],
    ]);
    expect(diff.chars("", "")).toEqual([]);
    expect(diff.chars("same", "same")).toEqual([[0, "same"]]);
    expect(diff.chars("", "new")).toEqual([[1, "new"]]);
    expect(diff.chars("old", "")).toEqual([[-1, "old"]]);
    expect(diff.chars("kitten", "sitting")).toEqual([
      [-1, "k"],
      [1, "s"],
      [0, "itt"],
      [-1, "e"],
      [1, "i"],
      [0, "n"],
      [1, "g"],
    ]);
  });

  test("keeps surrogate pairs whole", () => {
    let pairs = [
      ["\u{1F600}", "\u{1F601}"],
      ["a\u{1F600}b", "a\u{1F680}b"],
      ["\u{1F600}\u{1F601}", "\u{1F601}\u{1F600}"],
      ["x\u{1F600}", "x\u{1F600}\u{1F601}"],
      ["\u{20000}\u{20001}\u{20002}", "\u{20001}\u{21000}\u{20002}"],
    ] as const;
    for (let [a, b] of pairs) {
      for (let minimal of MODES) {
        let out = diff.chars(a, b, { minimal });
        expect(source(out)).toBe(a);
        expect(target(out)).toBe(b);
        for (let [, text] of out) expect(text.isWellFormed()).toBe(true);
      }
    }
  });

  test("counts both units of a matching pair", () => {
    for (let minimal of MODES) {
      for (let [a, b] of [
        ["😀😁", "😁😀"],
        ["🐀𐀀", "𐀀🐀"],
      ] as const) {
        let out = diff.chars(a, b, { minimal });
        expect(cost(out, charsOf)).toBe(4);
        expect(source(out)).toBe(a);
        expect(target(out)).toBe(b);
      }
      expect(diff.chars("a😀", "😀a", { minimal })).toEqual([
        [-1, "a"],
        [0, "😀"],
        [1, "a"],
      ]);
    }
  });

  test("never matches a lone surrogate inside a pair", () => {
    for (let half of ["\ud83d", "\ude00"]) {
      expect(diff.chars(half, "😀")).toEqual([
        [-1, half],
        [1, "😀"],
      ]);
      expect(diff.chars("😀", half)).toEqual([
        [-1, "😀"],
        [1, half],
      ]);
      expect(diff.chars(half, "😀" + half + "!")).toEqual([
        [1, "😀"],
        [0, half],
        [1, "!"],
      ]);
    }
  });

  test("random surrogate pairs stay whole and minimal", () => {
    let rand = rng(9);
    let alphabet = ["a", "b", "\u{1F600}", "\u{1F601}", "\u{20000}", "\u00e9"];
    for (let round = 0; round < 2000; round++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 40));
      let b = mutate(rand, a, alphabet, Math.floor(rand() * 12));
      let best = a.join("").length + b.join("").length - 2 * lcs(a, b, true);
      for (let minimal of MODES) {
        let out = diff.chars(a.join(""), b.join(""), { minimal });
        wellFormed(out);
        expect(source(out)).toBe(a.join(""));
        expect(target(out)).toBe(b.join(""));
        expect(cost(out, charsOf)).toBe(best);
        for (let [, text] of out) expect(text.isWellFormed()).toBe(true);
      }
    }
  });

  test("matches whole pairs past the greedy limit", () => {
    let rand = rng(17);
    let alphabet = ["😀", "😁", "🐀", "𐀀", "a", "b"];
    for (let i = 0; i < 30; i++) {
      let a = sample(rand, alphabet, 120);
      let b = sample(rand, alphabet, 140);
      let left = a.join(""),
        right = b.join("");
      let best = left.length + right.length - 2 * lcs(a, b, true);
      expect(best).toBeGreaterThan(64);
      for (let minimal of MODES) {
        let out = diff.chars(left, right, { minimal });
        wellFormed(out);
        expect(source(out)).toBe(left);
        expect(target(out)).toBe(right);
        for (let [, text] of out) expect(text.isWellFormed()).toBe(true);
        if (minimal) expect(cost(out, charsOf)).toBe(best);
      }
    }
  });

  test("random edits are valid and minimal", () => {
    let rand = rng(1);
    let alphabet = "abcdefgh".split("");
    for (let round = 0; round < 300; round++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 80));
      let b = mutate(rand, a, alphabet, Math.floor(rand() * 20));
      let best = a.length + b.length - 2 * lcs(a, b);
      for (let minimal of MODES) {
        let out = diff.chars(a.join(""), b.join(""), { minimal });
        wellFormed(out);
        expect(source(out)).toBe(a.join(""));
        expect(target(out)).toBe(b.join(""));
        expect(cost(out, charsOf)).toBe(best);
      }
    }
  });

  test("many edits stay minimal", () => {
    let rand = rng(6);
    let alphabet = "abcd".split("");
    for (let round = 0; round < 20; round++) {
      let a = sample(rand, alphabet, 200 + Math.floor(rand() * 300));
      let b = mutate(rand, a, alphabet, 100 + Math.floor(rand() * 200));
      let best = a.length + b.length - 2 * lcs(a, b);
      expect(best).toBeGreaterThan(64);
      for (let minimal of MODES) {
        let out = diff.chars(a.join(""), b.join(""), { minimal });
        wellFormed(out);
        expect(source(out)).toBe(a.join(""));
        expect(target(out)).toBe(b.join(""));
        if (minimal) expect(cost(out, charsOf)).toBe(best);
      }
    }
  });

  test("keeps a long repeated match between uneven edits", () => {
    let middle = "abc ".repeat(2048);
    let head = "😀".repeat(7),
      tail = "😁".repeat(11);
    let a = "start" + head + middle + "😀";
    let b = "start😁" + middle + tail;
    for (let minimal of MODES) {
      expect(diff.chars(a, b, { minimal })).toEqual([
        [0, "start"],
        [-1, head],
        [1, "😁"],
        [0, middle],
        [-1, "😀"],
        [1, tail],
      ]);
    }
  });

  test("finds long matches past the greedy and heuristic thresholds", () => {
    let a = "a".repeat(160),
      b = "b".repeat(161);
    let middle = "_".repeat(35_000);
    let c = "c".repeat(300),
      d = "d".repeat(300);
    for (let minimal of MODES) {
      let out = diff.chars(a + middle + c, b + middle + d, { minimal });
      expect(out).toEqual([
        [-1, a],
        [1, b],
        [0, middle],
        [-1, c],
        [1, d],
      ]);
    }
  });

  test("can prove disjointness but keeps a single shared code unit", () => {
    let left = "a\u0000".repeat(260),
      right = "b\u0020".repeat(260);
    for (let minimal of MODES) {
      expect(
        diff.chars("x" + left + "y", "x" + right + "y", { minimal }),
      ).toEqual([
        [0, "x"],
        [-1, left],
        [1, right],
        [0, "y"],
      ]);
      let out = diff.chars(left + "\uffffx", right + "\uffffy", { minimal });
      expect(out).toEqual([
        [-1, left],
        [1, right],
        [0, "\uffff"],
        [-1, "x"],
        [1, "y"],
      ]);
    }
  });

  test("unrelated inputs stay valid", () => {
    let rand = rng(2);
    let a = sample(rand, "abcdefghijklmnop".split(""), 12_000).join("");
    let b = sample(rand, "abcdefghijklmnop".split(""), 12_000).join("");
    for (let minimal of MODES) {
      let out = diff.chars(a, b, { minimal });
      wellFormed(out);
      expect(source(out)).toBe(a);
      expect(target(out)).toBe(b);
    }
  });
});

describe("words", () => {
  test("checks both words when different code points share a surrogate", () => {
    for (let [a, b] of [
      ["a𝛁", "a𝒜"],
      ["🐀a", "𐀀a"],
    ] as const) {
      for (let minimal of MODES) {
        expect(diff.words(a, b, { minimal })).toEqual([
          [-1, a],
          [1, b],
        ]);
        expect(diff.words(b, a, { minimal })).toEqual([
          [-1, b],
          [1, a],
        ]);
      }
    }
  });

  test("keeps letters outside the BMP together when moving an edit", () => {
    expect(diff.words(".𝒜b", ".𝒜\n.𝒜b")).toEqual([
      [0, "."],
      [1, "𝒜\n."],
      [0, "𝒜b"],
    ]);
  });

  test("keeps exact spans for short and long tokens at different offsets", () => {
    for (let n of [1, 12, 13, 4096]) {
      let token = "z".repeat(n);
      expect(diff.words(`a.${token}..`, `long.${token}.!`)).toEqual([
        [-1, "a"],
        [1, "long"],
        [0, `.${token}.`],
        [-1, "."],
        [1, "!"],
      ]);
    }
  });

  test("line breaks are their own tokens", () => {
    expect(diff.words("a\n  b", "a\n  c")).toEqual([
      [0, "a\n  "],
      [-1, "b"],
      [1, "c"],
    ]);
  });

  test("examples", () => {
    expect(diff.words("the quick fox", "the slow fox")).toEqual([
      [0, "the "],
      [-1, "quick"],
      [1, "slow"],
      [0, " fox"],
    ]);
    expect(diff.words("foo(bar)", "foo(baz)")).toEqual([
      [0, "foo("],
      [-1, "bar"],
      [1, "baz"],
      [0, ")"],
    ]);
    expect(diff.words("café au lait", "café olé lait")).toEqual([
      [0, "café "],
      [-1, "au"],
      [1, "olé"],
      [0, " lait"],
    ]);
    expect(diff.words("ab", "abc")).toEqual([
      [-1, "ab"],
      [1, "abc"],
    ]);
  });

  test("random edits are valid and minimal", () => {
    let rand = rng(3);
    let alphabet = [
      "foo",
      "bar",
      "baz",
      " ",
      "  ",
      "\n",
      ".",
      ",",
      "qux",
      "é",
      "𝒜",
      "𝛁",
      "🐀",
      "𐀀",
    ];
    for (let round = 0; round < 300; round++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 60)).join("");
      let b = mutate(rand, wordsOf(a), alphabet, Math.floor(rand() * 15)).join(
        "",
      );
      let best =
        wordsOf(a).length + wordsOf(b).length - 2 * lcs(wordsOf(a), wordsOf(b));
      for (let minimal of MODES) {
        let out = diff.words(a, b, { minimal });
        wellFormed(out);
        expect(source(out)).toBe(a);
        expect(target(out)).toBe(b);
        expect(out.flatMap(([op, s]) => (op <= 0 ? wordsOf(s) : []))).toEqual(
          wordsOf(a),
        );
        expect(out.flatMap(([op, s]) => (op >= 0 ? wordsOf(s) : []))).toEqual(
          wordsOf(b),
        );
        expect(cost(out, wordsOf)).toBe(best);
      }
    }
  });
});

describe("lines", () => {
  test("examples", () => {
    expect(diff.lines("a\nb\nc\n", "a\nx\nc\n")).toEqual([
      [0, "a\n"],
      [-1, "b\n"],
      [1, "x\n"],
      [0, "c\n"],
    ]);
    expect(diff.lines("a\nb", "a\nb\n")).toEqual([
      [0, "a\n"],
      [-1, "b"],
      [1, "b\n"],
    ]);
    expect(diff.lines("a\nb\n", "a\nb\nc")).toEqual([
      [0, "a\nb\n"],
      [1, "c"],
    ]);
    expect(diff.lines("abc\n", "abd\n")).toEqual([
      [-1, "abc\n"],
      [1, "abd\n"],
    ]);
    expect(diff.lines("x\na\n", "y\na\n")).toEqual([
      [-1, "x\n"],
      [1, "y\n"],
      [0, "a\n"],
    ]);
  });

  test("random edits are valid and minimal", () => {
    let rand = rng(4);
    let alphabet = ["a\n", "b\n", "c\n", "d\n", "\n", "}\n", "e"];
    for (let round = 0; round < 300; round++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 80)).join("");
      let b = mutate(rand, linesOf(a), alphabet, Math.floor(rand() * 20)).join(
        "",
      );
      let best =
        linesOf(a).length + linesOf(b).length - 2 * lcs(linesOf(a), linesOf(b));
      let out = diff.lines(a, b);
      wellFormed(out);
      expect(source(out)).toBe(a);
      expect(target(out)).toBe(b);
      expect(cost(out, linesOf)).toBe(best);
    }
  });

  test("large unrelated inputs stay valid", () => {
    let rand = rng(5);
    let alphabet = Array.from({ length: 500 }, (_, i) => `line ${i}\n`);
    let a = sample(rand, alphabet, 50_000).join("");
    let b = sample(rand, alphabet, 50_000).join("");
    let out = diff.lines(a, b);
    expect(source(out)).toBe(a);
    expect(target(out)).toBe(b);
  });
});

describe("long common runs", () => {
  test("skips only verified matches on shifted diagonals", () => {
    let mid = "x".repeat(4095) + "😀" + "y".repeat(8200);
    let a = "start:A" + mid + "B:end";
    let b = "start:123" + mid + "4:end";
    for (let minimal of MODES) {
      expect(diff.chars(a, b, { minimal })).toEqual([
        [0, "start:"],
        [-1, "A"],
        [1, "123"],
        [0, mid],
        [-1, "B"],
        [1, "4"],
        [0, ":end"],
      ]);
    }
  });

  test("stops at the first mismatch, even at a block boundary", () => {
    for (let n of [4095, 4096, 4097, 12287, 12288, 65536]) {
      let head = "a".repeat(n),
        tail = "b".repeat(n);
      expect(diff.chars(head + "😀" + tail, head + "😁!" + tail)).toEqual([
        [0, head],
        [-1, "😀"],
        [1, "😁!"],
        [0, tail],
      ]);
      expect(diff.chars(head, head + tail)).toEqual([
        [0, head],
        [1, tail],
      ]);
      expect(diff.chars(tail + head, head)).toEqual([
        [-1, tail],
        [0, head],
      ]);
    }
  });

  test("keeps word and line boundaries on both ends", () => {
    let head = "x\n".repeat(6143),
      tail = "\ny".repeat(6144);
    let a = head + "oldName" + tail,
      b = head + "olderName" + tail;
    expect(diff.words(a, b)).toEqual([
      [0, head],
      [-1, "oldName"],
      [1, "olderName"],
      [0, tail],
    ]);
    expect(diff.lines(a, b)).toEqual([
      [0, head],
      [-1, "oldName\n"],
      [1, "olderName\n"],
      [0, tail.slice(1)],
    ]);
  });
});

describe("lines trimming", () => {
  test("empty sides and single lines keep exact line terminators", () => {
    let head = "first\r\n",
      tail = "last";
    expect(diff.lines(head, head + tail)).toEqual([
      [0, head],
      [1, tail],
    ]);
    expect(diff.lines(head + tail, head)).toEqual([
      [0, head],
      [-1, tail],
    ]);
    expect(diff.lines(head + "x\r\n" + tail, head + "x\n" + tail)).toEqual([
      [0, head],
      [-1, "x\r\n"],
      [1, "x\n"],
      [0, tail],
    ]);
    expect(diff.lines("ab", "ab\n")).toEqual([
      [-1, "ab"],
      [1, "ab\n"],
    ]);
  });

  test("keeps a common suffix that starts on a line", () => {
    expect(diff.lines("x\na\nb\n", "y\na\nb\n")).toEqual([
      [-1, "x\n"],
      [1, "y\n"],
      [0, "a\nb\n"],
    ]);
    expect(diff.lines("x\n", "y\nx\n")).toEqual([
      [1, "y\n"],
      [0, "x\n"],
    ]);
  });
});

describe("greedy trace", () => {
  test("reuses scratch across large and small distances", () => {
    let gap = "-".repeat(1024);
    for (let count of [32, 257, 362, 2]) {
      let a = Array(count).fill("a").join(gap);
      let b = Array(count).fill("b").join(gap);
      let changes = diff.chars(a, b);
      expect(changes.length).toBe(3 * count - 1);
      expect(cost(changes, charsOf)).toBe(2 * count);
      expect(source(changes)).toBe(a);
      expect(target(changes)).toBe(b);
    }
  });

  test("can reach either edge of a row exactly at the limit", () => {
    let left = "x\n".repeat(20),
      right = "y\n".repeat(44);
    let a = "middle\n",
      b = left + a + right;
    expect(diff.lines(a, b)).toEqual([
      [1, left],
      [0, a],
      [1, right],
    ]);
    expect(diff.lines(b, a)).toEqual([
      [-1, left],
      [0, a],
      [-1, right],
    ]);
  });
});

describe("fallback past the greedy limit", () => {
  test("scatters matches between discarded tokens on both sides", () => {
    let gone = "gone\n".repeat(48),
      added = "added\n".repeat(49);
    let a = "same\n" + gone + "A\nB\n" + gone + "tail\n";
    let b = "same\n" + added + "B\nA\n" + added + "tail\n";
    expect(diff.lines(a, b)).toEqual([
      [0, "same\n"],
      [-1, gone + "A\n"],
      [1, added],
      [0, "B\n"],
      [-1, gone],
      [1, "A\n" + added],
      [0, "tail\n"],
    ]);
  });

  test("a large length difference can disappear after filtering one-sided tokens", () => {
    let gone = "gone\n".repeat(70);
    expect(diff.lines(gone + "left\nright\n", "right\nleft\n")).toEqual([
      [-1, gone + "left\n"],
      [0, "right\n"],
      [1, "left\n"],
    ]);
    expect(diff.lines("right\nleft\n", gone + "left\nright\n")).toEqual([
      [-1, "right\n"],
      [1, gone],
      [0, "left\n"],
      [1, "right\n"],
    ]);
  });

  test("words and lines stay valid and minimal", () => {
    let rand = rng(8);
    let cases = [
      [diff.words, wordsOf, ["foo", "bar", " ", ".", "baz"]],
      [diff.lines, linesOf, ["a\n", "b\n", "c\n", "d\n"]],
    ] as const;
    for (let [fn, split, alphabet] of cases) {
      for (let round = 0; round < 10; round++) {
        let a = sample(
          rand,
          [...alphabet],
          300 + Math.floor(rand() * 200),
        ).join("");
        let b = mutate(
          rand,
          split(a),
          [...alphabet],
          150 + Math.floor(rand() * 100),
        ).join("");
        let best =
          split(a).length + split(b).length - 2 * lcs(split(a), split(b));
        expect(best).toBeGreaterThan(64);
        for (let minimal of MODES) {
          let out =
            fn === diff.lines ? diff.lines(a, b) : fn(a, b, { minimal });
          wellFormed(out);
          expect(source(out)).toBe(a);
          expect(target(out)).toBe(b);
          if (minimal && fn !== diff.lines) expect(cost(out, split)).toBe(best);
        }
      }
    }
  });
});

describe("file", () => {
  test("pairing keeps diagonal ties and unpaired lines on either side", () => {
    let a = "let a = 1;\nlet a = 2;\n",
      b = "other!\nlet a = 3;\n";
    expect(diff.file(a, b)).toEqual([
      [-1, "let a = 1;\n"],
      [1, "other!\n"],
      [0, "let a = "],
      [-1, "2"],
      [1, "3"],
      [0, ";\n"],
    ]);
  });

  test("too many pairs stays whole even below the text size limit", () => {
    let a = "x = 123;\n".repeat(201),
      b = "x = 124;\n".repeat(200);
    expect(diff.file(a, b)).toEqual([
      [-1, a],
      [1, b],
    ]);
  });

  test("a single pair still requires 60% bigram overlap", () => {
    let a = "aaa + xyz\n",
      b = "aaa + 123\n";
    expect(diff.file(a, b)).toEqual([
      [-1, a],
      [1, b],
    ]);
    let c = "aaa + xy\n",
      d = "aaa + 12\n";
    expect(diff.file(c, d)).toEqual([
      [0, "aaa + "],
      [-1, "xy"],
      [1, "12"],
      [0, "\n"],
    ]);
    expect(diff.file("   \n", "\t\n")).toEqual([
      [-1, "   "],
      [1, "\t"],
      [0, "\n"],
    ]);
  });

  test("examples", () => {
    expect(diff.file("a\nfoo bar\nc\n", "a\nfoo baz\nc\n")).toEqual([
      [0, "a\nfoo "],
      [-1, "bar"],
      [1, "baz"],
      [0, "\nc\n"],
    ]);
    expect(diff.file("", "")).toEqual([]);
    expect(diff.file("a\n", "")).toEqual([[-1, "a\n"]]);
    expect(diff.file("a\nb\n", "a\nx\nb\n")).toEqual([
      [0, "a\n"],
      [1, "x\n"],
      [0, "b\n"],
    ]);
  });

  test("keeps changes inside changed lines", () => {
    let a = "same one\nkeep this\nsame two\n";
    let b = "same one\nkeep that\nsame two\n";
    expect(diff.file(a, b)).toEqual([
      [0, "same one\nkeep "],
      [-1, "this"],
      [1, "that"],
      [0, "\nsame two\n"],
    ]);
  });

  test("random edits are valid", () => {
    let rand = rng(10);
    let alphabet = ["foo ", "bar", " baz", "\n", "qux\n", "x"];
    for (let round = 0; round < 500; round++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 80)).join("");
      let b = mutate(rand, wordsOf(a), alphabet, Math.floor(rand() * 20)).join(
        "",
      );
      let out = diff.file(a, b);
      wellFormed(out);
      expect(source(out)).toBe(a);
      expect(target(out)).toBe(b);
    }
  });

  test("lines that mostly differ stay whole lines", () => {
    expect(diff.file("a\nfoo = bar(x)\nz\n", "a\nqux = baz(y)\nz\n")).toEqual([
      [0, "a\n"],
      [-1, "foo = bar(x)\n"],
      [1, "qux = baz(y)\n"],
      [0, "z\n"],
    ]);
    expect(
      diff.file("a\nkeep this line here\nz\n", "a\nkeep this line there\nz\n"),
    ).toEqual([
      [0, "a\nkeep this line "],
      [-1, "here"],
      [1, "there"],
      [0, "\nz\n"],
    ]);
  });

  test("words never match across unrelated lines", () => {
    let a =
      "x\n  args.log.AddRangeError(args.importSource, args.importPathRange,\n}\n";
    let b =
      "x\n  args.log,\n  args.importSource,\n  args.importPathRange,\n}\n";
    expect(diff.file(a, b)).toEqual([
      [0, "x\n"],
      [
        -1,
        "  args.log.AddRangeError(args.importSource, args.importPathRange,\n",
      ],
      [1, "  args.log,\n  args.importSource,\n  args.importPathRange,\n"],
      [0, "}\n"],
    ]);
  });

  test("pairs each changed line with its most similar line", () => {
    let a = "{\n  one: 1,\n  two: 2,\n}\n";
    let b = "{\n  zero: 0,\n  one: 10,\n  two: 20,\n}\n";
    expect(diff.file(a, b)).toEqual([
      [0, "{\n"],
      [1, "  zero: 0,\n"],
      [0, "  one: "],
      [-1, "1"],
      [1, "10"],
      [0, ",\n  two: "],
      [-1, "2"],
      [1, "20"],
      [0, ",\n}\n"],
    ]);
  });

  test("large rewrites stay whole lines", () => {
    let a = "x\n" + "old line\n".repeat(3000);
    let b = "x\n" + "new line\n".repeat(3000);
    expect(diff.file(a, b)).toEqual([
      [0, "x\n"],
      [-1, "old line\n".repeat(3000)],
      [1, "new line\n".repeat(3000)],
    ]);
  });
});

describe("slide", () => {
  test("rotates the edit without rebuilding long unchanged neighbors", () => {
    let left = "abc. ".repeat(4000) + "x,\n",
      right = "  ];\n" + "xyz. ".repeat(4000);
    let a = left + right,
      b = left + "  y,\n" + right;
    expect(diff.words(a, b)).toEqual([
      [0, left],
      [1, "  y,\n"],
      [0, right],
    ]);
    expect(diff.words(b, a)).toEqual([
      [0, left],
      [-1, "  y,\n"],
      [0, right],
    ]);
  });

  test("can shift farther than the length of an edit", () => {
    let a = " a.a,.,.\na ",
      b = "\na.a,.,.,.\na ";
    for (let fn of [diff.chars, diff.words]) {
      expect(fn(a, b)).toEqual([
        [-1, " "],
        [1, "\n"],
        [0, "a.a,.,."],
        [1, ",."],
        [0, "\na "],
      ]);
    }
  });

  test("puts inserted lines on line starts", () => {
    expect(diff.words("x,\n  ];", "x,\n  y,\n  ];")).toEqual([
      [0, "x,\n"],
      [1, "  y,\n"],
      [0, "  ];"],
    ]);
    expect(diff.chars("a\nb\n", "a\nb\nb\n")).toEqual([
      [0, "a\nb\n"],
      [1, "b\n"],
    ]);
    expect(diff.words("one\nthree\n", "one\ntwo\nthree\n")).toEqual([
      [0, "one\n"],
      [1, "two\n"],
      [0, "three\n"],
    ]);
  });

  test("moves the only edit in chars", () => {
    let a = "<li>one</li>\n<li>two</li>\n",
      b = "<li>one</li>\n<li>new</li>\n<li>two</li>\n";
    expect(diff.chars(a, b)).toEqual([
      [0, "<li>one</li>\n"],
      [1, "<li>new</li>\n"],
      [0, "<li>two</li>\n"],
    ]);
    expect(diff.chars(b, a)).toEqual([
      [0, "<li>one</li>\n"],
      [-1, "<li>new</li>\n"],
      [0, "<li>two</li>\n"],
    ]);
  });

  test("moves both edits around a contained middle in chars", () => {
    let a = "<a>\n<b>\n<c>\n",
      b = "<a>\n<x>\n<b>\n<y>\n<c>\n";
    expect(diff.chars(a, b)).toEqual([
      [0, "<a>\n"],
      [1, "<x>\n"],
      [0, "<b>\n"],
      [1, "<y>\n"],
      [0, "<c>\n"],
    ]);
  });

  test("puts deleted lines on line starts", () => {
    expect(diff.words("x,\n  y,\n  ];", "x,\n  ];")).toEqual([
      [0, "x,\n"],
      [-1, "  y,\n"],
      [0, "  ];"],
    ]);
  });
});

describe("arrays", () => {
  function sides<T>(changes: Change<T[]>[]): [T[], T[]] {
    return [
      changes.filter((c) => c[0] <= 0).flatMap((c) => c[1]),
      changes.filter((c) => c[0] >= 0).flatMap((c) => c[1]),
    ];
  }

  test("examples", () => {
    expect(diff.arrays([1, 2, 3], [1, 4, 3])).toEqual([
      [0, [1]],
      [-1, [2]],
      [1, [4]],
      [0, [3]],
    ]);
    expect(diff.arrays([], [])).toEqual([]);
    expect(diff.arrays([1, 2], [1, 2])).toEqual([[0, [1, 2]]]);
    expect(diff.arrays([], [1])).toEqual([[1, [1]]]);
    expect(diff.arrays([1], [])).toEqual([[-1, [1]]]);
    expect(diff.arrays([1, 2], [1, 9, 2])).toEqual([
      [0, [1]],
      [1, [9]],
      [0, [2]],
    ]);
  });

  test("matches objects by reference", () => {
    let x = { id: 1 };
    let y = { id: 2 };
    let copy = { id: 2 };
    let out = diff.arrays([x, y], [x, copy]);
    expect(out.map((c) => c[0])).toEqual([0, -1, 1]);
    expect(out[1]![1][0]).toBe(y);
    expect(out[2]![1][0]).toBe(copy);
  });

  test("tells types apart and matches NaN", () => {
    expect(diff.arrays<unknown>([1, null], ["1", undefined])).toEqual([
      [-1, [1, null]],
      [1, ["1", undefined]],
    ]);
    expect(diff.arrays([1, NaN, 2], [3, NaN, 4])).toEqual([
      [-1, [1]],
      [1, [3]],
      [0, [NaN]],
      [-1, [2]],
      [1, [4]],
    ]);
    expect(diff.arrays([NaN], [NaN])).toEqual([[0, [NaN]]]);
    expect(diff.arrays([NaN], [1, NaN, NaN])).toEqual([
      [1, [1]],
      [0, [NaN]],
      [1, [NaN]],
    ]);
  });

  test("keeps the search intact when an item getter runs another diff", () => {
    let a = Array.from({ length: 128 }, (_, i) => i);
    let b = a.map((i) => (i % 6 ? i : -i - 1));
    let expected = diff.arrays(a, b);
    Object.defineProperty(a, 95, {
      get() {
        diff.chars("a".repeat(24), "b".repeat(24));
        return 95;
      },
    });
    expect(diff.arrays(a, b)).toEqual(expected);
  });

  test("keeps the shared item between long runs of one-sided items", () => {
    let head = Array.from({ length: 80 }, (_, i) => i);
    let tail = Array.from({ length: 80 }, (_, i) => i + 80);
    let a = [-1, NaN, -2];
    let b = [...head, NaN, ...tail];
    for (let minimal of MODES) {
      expect(diff.arrays(a, b, { minimal })).toEqual([
        [-1, [-1]],
        [1, head],
        [0, [NaN]],
        [-1, [-2]],
        [1, tail],
      ]);
      expect(diff.arrays(b, a, { minimal })).toEqual([
        [-1, head],
        [1, [-1]],
        [0, [NaN]],
        [-1, tail],
        [1, [-2]],
      ]);
    }
  });

  test("does not change or return the inputs", () => {
    let a = Object.freeze([1, 2, 3]);
    let b = Object.freeze([3, 2, 1]);
    diff.arrays(a, b);
    let same = [1, 2];
    expect(diff.arrays(same, same)[0]![1]).not.toBe(same);
  });

  test("random arrays round-trip and are minimal on request", () => {
    let rand = rng(99);
    let alphabet = [..."abcdefgh"];
    for (let i = 0; i < 100; i++) {
      let a = sample(rand, alphabet, Math.floor(rand() * 150));
      let b =
        i % 2
          ? mutate(rand, a, alphabet, Math.floor(rand() * 12))
          : sample(rand, alphabet, Math.floor(rand() * 150));
      for (let minimal of MODES) {
        let out = diff.arrays(a, b, { minimal });
        expect(sides(out)).toEqual([a, b]);
        for (let k = 1; k < out.length; k++) {
          expect(out[k]![0]).not.toBe(out[k - 1]![0]);
          if (out[k - 1]![0] === diff.INSERT)
            expect(out[k]![0]).toBe(diff.EQUAL);
        }
        if (!minimal) continue;
        let edits = out.reduce((n, [op, v]) => n + (op ? v.length : 0), 0);
        expect(edits).toBe(a.length + b.length - 2 * lcs(a, b));
      }
    }
  });
});
