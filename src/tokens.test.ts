import { describe, expect, test } from "bun:test";

import * as tokens from "./tokens";

describe("table", () => {
  test("equal strings share an ID", () => {
    let ids = tokens.table(0);
    expect(
      ["foo", "bar", "foo", "baz", "bar"].map((t) => ids.id(t, t, 0)),
    ).toEqual([0, 1, 0, 2, 1]);
    expect(ids.size()).toBe(3);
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
  test("splits by class", () => {
    let s = "foo_1  bar,\tété \u{1D49C}x!?";
    let [parts, starts] = tokens.words(s, 0, s.length);
    expect(
      Array.from(parts, (_, i) => s.slice(starts[i], starts[i + 1])),
    ).toEqual(parts);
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
    let [parts] = tokens.words(s, 0, s.length);
    expect(parts).toEqual(["a", " ", "\n", "  ", "b", "\n", "\n", "c"]);
  });
});

describe("lines", () => {
  test("keeps newlines", () => {
    let s = "a\n\nb\nc";
    let [parts, starts] = tokens.lines(s, 0, s.length);
    expect(
      Array.from(parts, (_, i) => s.slice(starts[i], starts[i + 1])),
    ).toEqual(parts);
    expect(parts).toEqual(["a\n", "\n", "b\n", "c"]);
  });
});
