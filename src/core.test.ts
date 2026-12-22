import { describe, expect, test } from "bun:test";

import * as core from "./core";

/** The size of the smallest edit script, from the plain LCS table. */
function distance(a: number[], b: number[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (let x of a) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      let up = row[j]!;
      row[j] = x === b[j - 1] ? diag + 1 : Math.max(up, row[j - 1]!);
      diag = up;
    }
  }
  return a.length + b.length - 2 * row[b.length]!;
}

function random(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

describe("compare", () => {
  test("finds the smallest script around every word boundary", () => {
    let rand = random(7);
    let list = (n: number, kinds: number) =>
      Array.from({ length: n }, () => Math.floor(rand() * kinds));
    for (let n of [1, 2, 31, 32, 33, 63, 64, 65, 200])
      for (let m of [1, 31, 32, 33, 64, 97, 300])
        for (let kinds of [2, 5, 40]) {
          let a = list(n, kinds),
            b = list(m, kinds);
          let [ca, cb] = core.compare(
            Int32Array.from(a),
            Int32Array.from(b),
            0,
            true,
          );
          expect(a.filter((_, i) => !ca[i])).toEqual(
            b.filter((_, i) => !cb[i]),
          );
          let cost = [...ca, ...cb].reduce((sum, x) => sum + x, 0);
          expect(cost).toBe(distance(a, b));
        }
  });
});
