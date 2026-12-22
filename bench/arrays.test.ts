import { expect, test } from "bun:test";

import * as diff from "../src";
import * as arrays from "./arrays";
import { arrayCost, skip } from "./check";
import * as fixtures from "./fixtures";
import * as registry from "./libs";

test("an arrays-only run skips the text fixtures", async () => {
  let cases = await fixtures.cases(["arrays"]);
  expect(cases.chars).toHaveLength(0);
  expect(cases.words).toHaveLength(0);
  expect(cases.lines).toHaveLength(0);
  expect(cases.arrays.map((c) => c.name)).toEqual(
    arrays.cases.map((c) => c.name),
  );
});

test("array cases replace the stated number of items", () => {
  let expected: [number, number][] = [
    [100, 3],
    [10_000, 50],
    [10_000, 5000],
    [100_000, 2],
    [2000, 2000],
    [10_000, 50],
    [10_000, 50],
  ];
  expect(arrays.cases).toHaveLength(expected.length);
  for (let [i, sample] of arrays.cases.entries()) {
    let { a, b } = sample.create();
    let [length, edits] = expected[i]!;
    expect(a).toHaveLength(length);
    expect(b).toHaveLength(length);
    expect(a.filter((item, i) => item !== b[i])).toHaveLength(edits);
    for (let minimal of [false, true]) {
      let result = diff.arrays<unknown>(a, b, { minimal });
      expect(arrayCost(a, b, result)).toBe(2 * edits);
    }
  }
});

test("strings and objects use the same replacements as integers", () => {
  let changed = (index: number) => {
    let { a, b } = arrays.cases[index]!.create();
    return a.flatMap((value, i) => (value === b[i] ? [] : [i]));
  };
  expect(changed(5)).toEqual(changed(1));
  expect(changed(6)).toEqual(changed(1));
  let { a, b } = arrays.cases[6]!.create();
  expect(a[0]).toEqual(b[0]);
  expect(a[0]).not.toBe(b[0]);
  expect(a[1]).toBe(b[1]);
});

test("array verification checks both sides by identity", () => {
  let x = {},
    y = {};
  expect(
    arrayCost(
      [x],
      [y],
      [
        [-1, [x]],
        [1, [y]],
      ],
    ),
  ).toBe(2);
  expect(() => arrayCost([x], [y], [[0, [x]]])).toThrow();
  expect(() =>
    arrayCost(
      [x],
      [y],
      [
        [-1, [y]],
        [1, [y]],
      ],
    ),
  ).toThrow();
  expect(() => arrayCost([x], [y], [[-1, [x]]])).toThrow();
  expect(() =>
    arrayCost(
      [x],
      [y],
      [{ value: [y], added: false, removed: false, count: 1 }],
    ),
  ).toThrow();
  expect(
    skip({
      kind: "arrays",
      lib: "example",
      case: "objects",
      failure: "invalid: wrong item",
    }),
  ).toBe("invalid: wrong item");
});

let libs = (await registry.libs()).filter((lib) => lib.impls.arrays);

test("array implementations include the native method when available", () => {
  let native = typeof Bun.diff?.arrays === "function";
  expect(libs).toHaveLength(native ? 10 : 9);
  expect(libs.some((lib) => lib.name === "Bun.diff")).toBe(native);
});

for (let { name, impls } of libs) {
  test(`${name} returns the items in each run`, () => {
    let { run } = impls.arrays!;
    let kept = { id: 2 };
    for (let [a, b, cost] of [
      [[], [], 0],
      [[1, 2], [1, 2], 0],
      [[], [1, 2], 2],
      [[1, 2], [], 2],
      [[1, 2], [1, 2, 3], 1],
      [[1, 2, 3], [1, 2], 1],
      [[1, 2, 3, 4], [1, 8, 2, 3, 9], 3],
      [["a", "b", "c"], ["x", "b", "y"], 4],
      [[{ id: 1 }, kept], [{ id: 1 }, kept], 2],
    ] satisfies [unknown[], unknown[], number][]) {
      expect(arrayCost(a, b, run(a, b))).toBe(cost);
    }
  });
}
