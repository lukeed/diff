import { describe, expect, test } from "bun:test";

import * as patch from "./patch";

const OLD = "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\n";

describe("create", () => {
  test("single hunk", () => {
    let out = patch.create(OLD, OLD.replace("five", "FIVE"));
    expect(out).toBe(
      "--- a\n+++ b\n@@ -2,7 +2,7 @@\n two\n three\n four\n-five\n+FIVE\n six\n seven\n eight\n",
    );
  });

  test("names and context", () => {
    let out = patch.create(OLD, OLD.replace("one", "ONE"), {
      from: "x.txt",
      to: "y.txt",
      context: 1,
    });
    expect(out).toBe(
      "--- x.txt\n+++ y.txt\n@@ -1,2 +1,2 @@\n-one\n+ONE\n two\n",
    );
  });

  test("splits far changes into hunks", () => {
    let out = patch.create(
      OLD,
      OLD.replace("one", "ONE").replace("ten", "TEN"),
      { context: 1 },
    );
    expect(out).toBe(
      "--- a\n+++ b\n@@ -1,2 +1,2 @@\n-one\n+ONE\n two\n@@ -9,2 +9,2 @@\n nine\n-ten\n+TEN\n",
    );
  });

  test("missing trailing newline", () => {
    let out = patch.create("a\nb", "a\nb\n");
    expect(out).toBe(
      "--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+b\n",
    );
  });

  test("pure insertion and deletion", () => {
    expect(patch.create("", "a\n")).toBe("--- a\n+++ b\n@@ -0,0 +1 @@\n+a\n");
    expect(patch.create("a\n", "")).toBe("--- a\n+++ b\n@@ -1 +0,0 @@\n-a\n");
  });

  test("merges touching context and skips the middle of a wider gap", () => {
    let old = "1\n2\n3\n4\n5\n6\n7\n8\n9";
    let next = "A\n2\n3\nD\n5\n6\n7\nH\n9";
    expect(patch.create(old, next, { context: 1 })).toBe(
      "--- a\n+++ b\n@@ -1,5 +1,5 @@\n-1\n+A\n 2\n 3\n-4\n+D\n 5\n" +
        "@@ -7,3 +7,3 @@\n 7\n-8\n+H\n 9\n\\ No newline at end of file\n",
    );
  });

  test("zero context uses the previous line for an empty range", () => {
    let old = "a\nb\nc\n",
      next = "a\nx\nb\n";
    expect(patch.create(old, next, { context: 0 })).toBe(
      "--- a\n+++ b\n@@ -1,0 +2 @@\n+x\n@@ -3 +3,0 @@\n-c\n",
    );
  });

  test("uses whole context lines even around repeated text", () => {
    let a = "x\na\na\n",
      b = "x\nb\na\n";
    for (let context of [-1, -Infinity, 0.5, NaN]) {
      let diff = patch.create(a, b, { context });
      expect(patch.apply(a, diff)).toBe(b);
      expect(diff).toBe(patch.create(a, b, { context: 0 }));
    }
    let next = OLD.replace("five", "FIVE");
    expect(patch.create(OLD, next, { context: 1.9 })).toBe(
      patch.create(OLD, next, { context: 1 }),
    );
    expect(patch.create(OLD, next, { context: Infinity })).toBe(
      patch.create(OLD, next, { context: 10 }),
    );
  });

  test("no changes", () => {
    expect(patch.create(OLD, OLD)).toBe("");
  });
});

describe("parse", () => {
  test("reads hunks", () => {
    let text = patch.create(
      OLD,
      OLD.replace("one", "ONE").replace("ten", "TEN"),
      { context: 1 },
    );
    expect(patch.parse(text)).toEqual({
      from: "a",
      to: "b",
      hunks: [
        {
          oldStart: 1,
          oldLines: 2,
          newStart: 1,
          newLines: 2,
          lines: ["-one\n", "+ONE\n", " two\n"],
        },
        {
          oldStart: 9,
          oldLines: 2,
          newStart: 9,
          newLines: 2,
          lines: [" nine\n", "-ten\n", "+TEN\n"],
        },
      ],
    });
  });

  test("rejects malformed input", () => {
    expect(patch.parse("@@ nope @@\n")).toBeUndefined();
    expect(patch.parse("--- a\n+++ b\n@@ -1,2 +1,2 @@\n-a\n")).toBeUndefined();
  });

  test("rejects unknown, misplaced, and duplicate newline markers", () => {
    let header = "--- a\n+++ b\n@@ -1 +1 @@\n";
    let marker = "\\ No newline at end of file\n";
    for (let body of [
      "-a\n+b\n\\oops\n",
      "-a\n+b\n\\ not a marker\n",
      "-a\n+b\n\\ No newline at end of file!\n",
      marker + "-a\n+b\n",
      "-a\n" + marker + marker + "+b\n",
      "-a\n+b\n" + marker + marker,
    ]) {
      expect(patch.parse(header + body)).toBeUndefined();
      expect(patch.apply("a\n", header + body)).toBeUndefined();
    }
  });

  test("accepts LF, CRLF, or EOF after the newline marker", () => {
    let diff = patch.create("a\n", "b\r");
    for (let ending of ["\n", "\r\n", ""]) {
      let text = diff.slice(0, -1) + ending;
      expect(patch.parse(text)?.hunks[0]?.lines).toEqual(["-a\n", "+b\r"]);
      expect(patch.apply("a\n", text)).toBe("b\r");
    }
  });
});

describe("apply", () => {
  test("round trips", () => {
    let pairs: [string, string][] = [
      [OLD, OLD.replace("five", "FIVE")],
      [OLD, OLD.replace("one", "ONE").replace("ten", "TEN")],
      ["a\nb", "a\nb\n"],
      ["a\nb\n", "a\nb"],
      ["", "x\ny\n"],
      ["x\ny\n", ""],
      [OLD, "totally\ndifferent"],
    ];
    for (let [a, b] of pairs)
      expect(patch.apply(a, patch.create(a, b))).toBe(b);
  });

  test("round trips random edits", () => {
    let seed = 7;
    let rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let pick = () => ["a\n", "b\n", "c\n", "\n", "d"][Math.floor(rand() * 5)]!;
    for (let round = 0; round < 500; round++) {
      let a = Array.from({ length: Math.floor(rand() * 30) }, pick).join("");
      let b = Array.from({ length: Math.floor(rand() * 30) }, pick).join("");
      let context = Math.floor(rand() * 4);
      expect(patch.apply(a, patch.create(a, b, { context }))).toBe(b);
    }
  });

  test("finds hunks that moved", () => {
    let diff = patch.create(OLD, OLD.replace("five", "FIVE"), { context: 2 });
    let moved = "zero\n" + OLD;
    expect(patch.apply(moved, diff)).toBe(
      "zero\n" + OLD.replace("five", "FIVE"),
    );
  });

  test("prefers earlier ties and carries a backward shift to the next hunk", () => {
    let diff = "--- a\n+++ b\n@@ -2 +2 @@\n-x\n+y\n@@ -4 +4 @@\n-x\n+z\n";
    expect(patch.apply("x\na\nx\nx\n", diff)).toBe("y\na\nz\nx\n");
  });

  test("picks the nearest complete match across repeated lines", () => {
    let block = "a\n".repeat(24) + "x\n";
    let gap = "a\n".repeat(71);
    let source = block + gap + block;
    let diff = patch.parse(patch.create(block, "y\n"))!;
    let hunk = diff.hunks[0]!;
    hunk.oldStart = 49;
    expect(patch.apply(source, diff)).toBe("y\n" + gap + block);
    hunk.oldStart++;
    expect(patch.apply(source, diff)).toBe(block + gap + "y\n");
    hunk.oldStart = 300;
    expect(patch.apply(source, diff)).toBe(block + gap + "y\n");
    diff.hunks.push(hunk);
    expect(patch.apply(source, diff)).toBeUndefined();
  });

  test("keeps overlapping matches when searching backward", () => {
    let block = "a\n".repeat(24);
    let diff = patch.parse(patch.create(block, "b\n"))!;
    diff.hunks[0]!.oldStart = 49;
    let source = "a\n".repeat(64) + "end\n" + block;
    expect(patch.apply(source, diff)).toBe(
      "a\n".repeat(40) + "b\nend\n" + block,
    );
  });

  test("skips leading additions when finding a moved hunk", () => {
    let diff =
      "--- a\n+++ b\n@@ -1,25 +1 @@\n+y\n" + "-a\n".repeat(24) + "-x\n";
    let prefix = "a\n".repeat(48);
    expect(patch.apply(prefix + "a\n".repeat(24) + "x\n", diff)).toBe(
      prefix + "y\n",
    );
  });

  test("matches moved context including CRLF and the final line ending", () => {
    let context = "a\r\n".repeat(24);
    let diff = patch.create(context + "old", context + "new", { context: 24 });
    let prefix = context.repeat(4);
    expect(patch.apply(prefix + "old", diff)).toBe(prefix + "new");
    expect(patch.apply(prefix + "old\n", diff)).toBeUndefined();
    expect(patch.apply(prefix + "older", diff)).toBeUndefined();
  });

  test("relocates from EOF without matching a partial line or reusing a line", () => {
    let header = "--- a\n+++ b\n@@ -8 +8 @@\n";
    expect(patch.apply("\nx\nlast", header + "-x\n+y\n")).toBe("\ny\nlast");
    let missing = header + "-x\n\\ No newline at end of file\n+y\n";
    expect(patch.apply("\nx", missing)).toBe("\ny\n");
    expect(patch.apply("\nxy", missing)).toBeUndefined();
    expect(
      patch.apply("x\n", header + "-x\n+y\n@@ -9 +9 @@\n-x\n+z\n"),
    ).toBeUndefined();
  });

  test("fails on conflicts", () => {
    let diff = patch.create(OLD, OLD.replace("five", "FIVE"));
    expect(patch.apply(OLD.replace("five", "5"), diff)).toBeUndefined();
  });
});

describe("parse edge cases", () => {
  test("keeps lookahead across a marker, a second hunk, and trailing whitespace", () => {
    let text =
      "preamble\n--- a\tdate\n+++ b\n@@ -1 +1 @@\n-old\n+new\n\\ No newline at end of file\n@@ -4 +4 @@\n\n\t\n";
    let parsed = patch.parse(text)!;
    expect(parsed.from).toBe("a");
    expect(parsed.hunks.map((h) => h.lines)).toEqual([
      ["-old\n", "+new"],
      [" \n"],
    ]);
    expect(patch.parse(text + "unexpected\n")).toBeUndefined();
  });

  test("ignores trailing blank lines", () => {
    let diff = patch.create("a\n", "b\n") + "\n\n";
    expect(patch.apply("a\n", diff)).toBe("b\n");
  });

  test("strips CRLF from names", () => {
    let parsed = patch.parse(
      "--- old\r\n+++ new\r\n@@ -1 +1 @@\r\n-a\r\n+b\r\n",
    );
    expect(parsed?.from).toBe("old");
    expect(parsed?.to).toBe("new");
    expect(parsed?.hunks[0]?.lines).toEqual(["-a\r\n", "+b\r\n"]);
  });
});
