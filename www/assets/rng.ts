/**
 * A seeded random number generator (mulberry32), so every visitor gets the same
 * inputs.
 *
 * @example
 *   let rand = rng(42);
 *   rand(); //=> 0.6011037519201636
 */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Apply `edits` random character edits (delete, insert, or replace) to `text`.
 *
 * @example
 *   edit("the quick brown fox", 2, 7);
 */
export function edit(text: string, edits: number, seed: number): string {
  let rand = rng(seed);
  let out = text;
  for (let i = 0; i < edits; i++) {
    let at = Math.floor(rand() * out.length);
    let len = 1 + Math.floor(rand() * 8);
    let word = Array.from({ length: len }, () =>
      String.fromCharCode(97 + Math.floor(rand() * 26)),
    ).join("");
    let kind = rand();
    if (kind < 0.33) out = out.slice(0, at) + out.slice(at + len);
    else if (kind < 0.66) out = out.slice(0, at) + word + out.slice(at);
    else out = out.slice(0, at) + word + out.slice(at + len);
  }
  return out;
}

/**
 * Apply `edits` random line edits (delete, copy, or change a line) to `text`.
 *
 * @example
 *   lines("a\nb\nc\n", 1, 9);
 */
export function lines(text: string, edits: number, seed: number): string {
  let rand = rng(seed);
  let rows = text.split("\n");
  for (let i = 0; i < edits; i++) {
    let at = Math.floor(rand() * rows.length);
    let kind = rand();
    let donor = rows[Math.floor(rand() * rows.length)] ?? "";
    if (kind < 0.33) rows.splice(at, 1 + Math.floor(rand() * 3));
    else if (kind < 0.66) rows.splice(at, 0, donor);
    else rows[at] = edit(rows[at] ?? "", 1, seed + i);
  }
  return rows.join("\n");
}
