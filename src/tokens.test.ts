import { describe, expect, test } from "bun:test";

import * as tokens from "./tokens";

function slices(s: string, starts: Int32Array): string[] {
  return Array.from({ length: starts.length - 1 }, (_, i) =>
    s.slice(starts[i]!, starts[i + 1]!),
  );
}

describe("table", () => {
  test("equal strings share an ID", () => {
    let ids = tokens.table(0);
    expect(
      ["foo", "bar", "foo", "baz", "bar"].map((t) => ids.id(t, t, 0)),
    ).toEqual([0, 1, 0, 2, 1]);
    expect(ids.size()).toBe(3);
  });

  test("retains IDs across resizes even with many more distinct tokens than hinted", () => {
    let ids = tokens.table(80);
    for (let i = 0; i < 512; i++) {
      let word = `word${i}`;
      expect(ids.id(word, word, 0)).toBe(i);
    }
    for (let i = 511; i >= 0; i--) {
      let word = `word${i}`;
      expect(ids.id(word, "abc" + word, 3)).toBe(i);
    }
    expect(ids.size()).toBe(512);
  });

  test("survives strings that differ only between samples", () => {
    let ids = tokens.table(0);
    let rows = Array.from(
      { length: 20_000 },
      (_, i) =>
        `${"x".repeat(40)}${String(i).padStart(5, "0")}${"y".repeat(40)}\n`,
    );
    let start = performance.now();
    expect(rows.map((t) => ids.id(t, t, 0))).toEqual(rows.map((_, i) => i));
    expect(rows.map((t) => ids.id(t, t, 0))).toEqual(rows.map((_, i) => i));
    expect(ids.size()).toBe(rows.length);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("words", () => {
  test("keeps the sentinel when token density changes", () => {
    let long = "long_identifier ".repeat(480),
      dense = "!".repeat(8000);
    for (let part of [long + dense, dense + long, dense, ""]) {
      let s = "..." + part + "...";
      let starts = tokens.words(s, 3, 3 + part.length);
      expect(starts[0]).toBe(3);
      expect(starts[starts.length - 1]).toBe(3 + part.length);
      expect(slices(s, starts)).toEqual(part.match(/\w+|./g) ?? []);
    }
  });

  test("same byte in distant Unicode pages does not alias", () => {
    let s = "a\u0100\u2000z\u{1f600}\u{20000}a";
    for (let i = 0; i < 2; i++) {
      let starts = tokens.words(s, 0, s.length);
      expect(slices(s, starts)).toEqual([
        "a\u0100",
        "\u2000",
        "z",
        "\u{1f600}",
        "\u{20000}a",
      ]);
    }
  });

  test("splits by class", () => {
    let s = "foo_1  bar,\tété \u{1D49C}x!?";
    let starts = tokens.words(s, 0, s.length);
    let parts = slices(s, starts);
    expect(starts[0]).toBe(0);
    expect(starts[starts.length - 1]).toBe(s.length);
    expect(parts).toEqual([
      "foo_1",
      "  ",
      "bar",
      ",",
      "\t",
      "été",
      " ",
      "\u{1D49C}x",
      "!",
      "?",
    ]);
  });
});

describe("words with line breaks", () => {
  test("each line break is its own token", () => {
    let s = "a \n  b\n\nc";
    let parts = slices(s, tokens.words(s, 0, s.length));
    expect(parts).toEqual(["a", " ", "\n", "  ", "b", "\n", "\n", "c"]);
  });
});

describe("lines", () => {
  test("keeps newlines", () => {
    let s = "a\n\nb\nc";
    let starts = tokens.lines(s, 0, s.length);
    let parts = slices(s, starts);
    expect(starts[0]).toBe(0);
    expect(starts[starts.length - 1]).toBe(s.length);
    expect(parts).toEqual(["a\n", "\n", "b\n", "c"]);
  });
});
