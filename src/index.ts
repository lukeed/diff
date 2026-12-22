import * as core from "./core";
import * as tokens from "./tokens";

/** Text only in the old string. */
export const DELETE = -1;
/** Text in both strings. */
export const EQUAL = 0;
/** Text only in the new string. */
export const INSERT = 1;

export type Op = typeof DELETE | typeof EQUAL | typeof INSERT;

/**
 * One diff segment: a string, or a `T[]` from `arrays`. Deletions always come
 * before insertions at the same position.
 */
export type Change<T = string> = [op: Op, value: T];

export type Options = {
  /**
   * Always return the smallest edit script. The worst case is O(N * D). Off,
   * results are still minimal for typical inputs, but very different inputs may
   * get a larger diff, with the cost bounded by git's heuristics.
   *
   * @default false
   */
  minimal?: boolean;
};

function prefix(a: string, b: string): number {
  let max = Math.min(a.length, b.length);
  let i =
    max >= 4096 && a.charCodeAt(0) === b.charCodeAt(0)
      ? core.blocks(a, b, 0, 0, max)
      : 0;
  while (i < max && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

function suffix(a: string, b: string, max: number): number {
  let n = a.length,
    m = b.length;
  let i =
    max >= 4096 && a.charCodeAt(n - 1) === b.charCodeAt(m - 1)
      ? core.blocks(a, b, n, m, max, true)
      : 0;
  while (i < max && a.charCodeAt(n - 1 - i) === b.charCodeAt(m - 1 - i)) i++;
  return i;
}

type Source<T> = {
  readonly length: number;
  slice(start: number, end?: number): T;
};

/** The entire trimmed span is an edit. No sequence or change flags needed. */
function replace<T>(
  a: Source<T>,
  b: Source<T>,
  lo: number,
  hiA: number,
  hiB: number,
): Change<T>[] {
  let out: Change<T>[] = [];
  if (lo) out.push([EQUAL, a.slice(0, lo)]);
  if (lo < hiA) out.push([DELETE, a.slice(lo, hiA)]);
  if (lo < hiB) out.push([INSERT, b.slice(lo, hiB)]);
  if (hiA < a.length) out.push([EQUAL, a.slice(hiA)]);
  return out;
}

function oneLine(s: string, start: number, end: number): boolean {
  let nl = s.indexOf("\n", start);
  return nl < 0 || nl + 1 === end;
}

function emit(
  a: string,
  b: string,
  lo: number,
  ca: Uint8Array,
  cb: Uint8Array,
  ta?: Int32Array,
  tb?: Int32Array,
): Change[] {
  let n = ca.length,
    m = cb.length;
  let out: Change[] = [];
  let eq = 0;
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && !ca[i] && !cb[j]) {
      (i++, j++);
      continue;
    }
    let start = ta ? ta[i]! : lo + i;
    if (start > eq) out.push([EQUAL, a.slice(eq, start)]);
    let si = i,
      sj = j;
    while (i < n && ca[i]) i++;
    while (j < m && cb[j]) j++;
    eq = ta ? ta[i]! : lo + i;
    if (i > si) out.push([DELETE, a.slice(start, eq)]);
    if (j > sj)
      out.push([INSERT, b.slice(tb ? tb[sj]! : lo + sj, tb ? tb[j]! : lo + j)]);
  }
  if (a.length > eq) out.push([EQUAL, a.slice(eq)]);
  return out;
}

/** Compare token ranges first. Intern them only if the greedy pass fails. */
function sequence(
  a: string,
  ta: Int32Array,
  b: string,
  tb: Int32Array,
  minimal: boolean,
): Change[] {
  let n = ta.length - 1,
    m = tb.length - 1;
  let steps = core.greedyTokens(a, ta, b, tb, core.limit(n + m));
  if (steps) return hunks(a, b, 0, steps, ta, tb);

  let ids = tokens.table(n + m);
  let xa = new Int32Array(n);
  let xb = new Int32Array(m);
  for (let i = 0; i < n; i++)
    xa[i] = ids.id(a.slice(ta[i]!, ta[i + 1]!), a, ta[i]!);
  for (let i = 0; i < m; i++)
    xb[i] = ids.id(b.slice(tb[i]!, tb[i + 1]!), b, tb[i]!);
  let [ca, cb] = core.compare(xa, xb, ids.size(), minimal);
  return emit(a, b, 0, ca, cb, ta, tb);
}

/**
 * Emit straight from the greedy edits, without per-token flags or another full
 * scan. Character edits use absolute positions; token edits have an offset
 * table per side. The character search already keeps surrogate pairs whole.
 */
function hunks<T>(
  a: Source<T>,
  b: Source<T>,
  lo: number,
  steps: Int32Array,
  ta?: Int32Array,
  tb?: Int32Array,
): Change<T>[] {
  let out: Change<T>[] = [];
  let eq = 0;
  let i = lo,
    j = lo;
  for (let k = 0; k < steps.length;) {
    let first = steps[k]!;
    let skip = lo + (first >> 1) - (first & 1 ? j : i);
    i += skip;
    j += skip;
    let i0 = i,
      j0 = j;
    for (; k < steps.length; k++) {
      let s = steps[k]!;
      let at = lo + (s >> 1);
      if (s & 1) {
        if (at !== j) break;
        j++;
      } else {
        if (at !== i) break;
        i++;
      }
    }
    let start = ta ? ta[i0]! : i0;
    if (start > eq) out.push([EQUAL, a.slice(eq, start)]);
    eq = ta ? ta[i]! : i;
    if (i > i0) out.push([DELETE, a.slice(start, eq)]);
    if (j > j0) out.push([INSERT, b.slice(tb ? tb[j0]! : j0, tb ? tb[j]! : j)]);
  }
  if (a.length > eq) out.push([EQUAL, a.slice(eq)]);
  return out;
}

/** How far `slide` may move an edit, in UTF-16 units. */
const SLIDE_MAX = 1024;

function isSpace(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

function isAlnum(c: number): boolean {
  return (
    (c >= 48 && c <= 57) ||
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    c >= 128
  );
}

/** How readable a cut between two code units is. Line starts score best. */
function cutScore(prev: number, next: number): number {
  if (prev !== prev || next !== next) return 6;
  if (prev === 10) return 5;
  if (next === 10) return 3;
  if (isSpace(prev) || isSpace(next)) return 2;
  if (!isAlnum(prev) || !isAlnum(next)) return 1;
  return 0;
}

/**
 * Moves each lone insertion or deletion to the most readable of its equally
 * minimal positions, such as the start of a line. The cost never changes; only
 * ties are resolved.
 */
function slide(out: Change[], cut: Cut): Change[] {
  for (let i = 1; i + 1 < out.length; i++) {
    if (
      out[i]![0] === EQUAL ||
      out[i - 1]![0] !== EQUAL ||
      out[i + 1]![0] !== EQUAL
    )
      continue;
    let l = out[i - 1]![1],
      e = out[i]![1],
      r = out[i + 1]![1];
    if (
      l.charCodeAt(l.length - 1) === e.charCodeAt(e.length - 1) ||
      r.charCodeAt(0) === e.charCodeAt(0)
    )
      shift(out, i, cut);
  }
  return out;
}

/** Whether an edit may start or end between code units `prev` and `next`. */
type Cut = (prev: number, next: number) => boolean;

/** For `chars`: anywhere except inside a surrogate pair. */
function unitCut(prev: number, next: number): boolean {
  return !(tokens.isHigh(prev) && tokens.isLow(next));
}

/** Code unit `p` of `l + e + r`, without building it. */
function unit(l: string, e: string, r: string, p: number): number {
  let n = l.length;
  if (p < n) return l.charCodeAt(p);
  p -= n;
  return p < e.length ? e.charCodeAt(p) : r.charCodeAt(p - e.length);
}

/**
 * Readability of placing `e` at `p` within `l + e + r`, or -1 when that would
 * split a token.
 */
function placement(
  l: string,
  e: string,
  r: string,
  p: number,
  cut: Cut,
): number {
  let n = e.length;
  let a = unit(l, e, r, p - 1),
    b = unit(l, e, r, p),
    c = unit(l, e, r, p + n - 1),
    d = unit(l, e, r, p + n);
  if (cut !== unitCut && (a | b | c | d) >= 0xd800) {
    if (tokens.isLow(a)) a = tokens.pair(unit(l, e, r, p - 2), a) ?? a;
    if (tokens.isHigh(b)) b = tokens.pair(b, unit(l, e, r, p + 1)) ?? b;
    if (tokens.isLow(c)) c = tokens.pair(unit(l, e, r, p + n - 2), c) ?? c;
    if (tokens.isHigh(d)) d = tokens.pair(d, unit(l, e, r, p + n + 1)) ?? d;
  }
  if (!cut(a, b) || !cut(c, d) || !cut(a, d)) return -1;
  return cutScore(a, b) + cutScore(c, d);
}

/** Moves the edit at `out[i]` to its best equally minimal position. */
function shift(out: Change[], i: number, cut: Cut): void {
  let l = out[i - 1]![1],
    e = out[i]![1],
    r = out[i + 1]![1];
  let n = e.length,
    base = l.length;
  let lo = base,
    hi = base;
  let min = Math.max(1, base - SLIDE_MAX),
    max = Math.min(base + r.length - 1, base + SLIDE_MAX);
  while (lo > min && unit(l, e, r, lo - 1) === unit(l, e, r, lo - 1 + n)) lo--;
  while (hi < max && unit(l, e, r, hi) === unit(l, e, r, hi + n)) hi++;
  if (lo === hi) return;

  let best = base,
    top = placement(l, e, r, base, cut);
  for (let p = lo; p <= hi; p++) {
    let s = placement(l, e, r, p, cut);
    if (s > top) ((top = s), (best = p));
  }
  if (best === base) return;

  // The skipped units match across the edit, so moving the cut rotates e.
  // Avoid flattening both equal runs just to move a short fragment.
  let delta = best - base;
  if (delta > 0) {
    out[i - 1]![1] = l + r.slice(0, delta);
    out[i + 1]![1] = r.slice(delta);
  } else {
    out[i - 1]![1] = l.slice(0, best);
    out[i + 1]![1] = l.slice(best) + r;
  }
  let at = delta % n;
  if (at) out[i]![1] = e.slice(at) + e.slice(0, at);
}

function add(out: Change[], op: Op, text: string): void {
  if (!text) return;
  let last = out[out.length - 1];
  if (last && last[0] === op) last[1] += text;
  else out.push([op, text]);
}

function trivial(a: string, b: string): Change[] | undefined {
  if (a === b) return a ? [[EQUAL, a]] : [];
  if (!a) return [[INSERT, b]];
  if (!b) return [[DELETE, a]];
}

/** Only build the code-unit bitmap if the first unit alone didn't prove overlap. */
function disjoint(
  a: string,
  b: string,
  lo: number,
  n: number,
  m: number,
): boolean {
  let at = b.indexOf(a[lo]!, lo);
  if (at >= 0 && at < lo + m) return false;
  let seen = new Uint32Array(2048);
  for (let i = lo; i < lo + n; i++) {
    let c = a.charCodeAt(i);
    seen[c >>> 5]! |= 1 << (c & 31);
  }
  for (let i = lo; i < lo + m; i++) {
    let c = b.charCodeAt(i);
    if (seen[c >>> 5]! & (1 << (c & 31))) return false;
  }
  return true;
}

/**
 * Diffs two strings by UTF-16 code unit, never splitting a surrogate pair.
 *
 * @example
 *   ```ts
 *   import * as diff from "@lukeed/diff";
 *
 *   diff.chars("kitten", "sitting");
 *   //=> [[-1, "k"], [1, "s"], [0, "itt"], [-1, "e"], [1, "i"], [0, "n"], [1, "g"]]
 *   ```
 */
export function chars(a: string, b: string, options?: Options): Change[] {
  let early = trivial(a, b);
  if (early) return early;

  let lo = prefix(a, b);
  if (lo > 0 && tokens.isHigh(a.charCodeAt(lo - 1))) lo--;
  let tail = suffix(a, b, Math.min(a.length, b.length) - lo);
  if (tail > 0 && tokens.isLow(a.charCodeAt(a.length - tail))) tail--;

  let n = a.length - tail - lo;
  let m = b.length - tail - lo;

  if (n === 1 && m === 1) {
    let out: Change[] = [];
    if (lo) out.push([EQUAL, a.slice(0, lo)]);
    out.push([DELETE, a[lo]!], [INSERT, b[lo]!]);
    if (tail) out.push([EQUAL, a.slice(lo + 1)]);
    return out;
  }
  if (!n || !m) return slide(replace(a, b, lo, lo + n, lo + m), unitCut);
  return charEdits(a, b, lo, n, m, options);
}

const PAIR = /[\ud800-\udbff][\udc00-\udfff]/;

/** Keep search and fallback off the cold path for simple edits. */
function charEdits(
  a: string,
  b: string,
  lo: number,
  n: number,
  m: number,
  options?: Options,
): Change[] {
  if (n !== m) {
    let long = n < m ? b : a,
      short = n < m ? a : b;
    let len = Math.min(n, m);
    let at = long.indexOf(short.slice(lo, lo + len), lo);
    if (at < 0 || at > lo + Math.abs(n - m)) {
      if (len === 1) return replace(a, b, lo, lo + n, lo + m);
    } else if (
      unitCut(long.charCodeAt(at - 1), long.charCodeAt(at)) &&
      unitCut(long.charCodeAt(at + len - 1), long.charCodeAt(at + len))
    ) {
      let out: Change[] = [];
      let op: Op = n < m ? INSERT : DELETE;
      add(out, EQUAL, a.slice(0, lo));
      add(out, op, long.slice(lo, at));
      add(out, EQUAL, long.slice(at, at + len));
      add(out, op, long.slice(at + len, lo + Math.max(n, m)));
      add(out, EQUAL, a.slice(lo + n));
      return slide(out, unitCut);
    }
  }

  let steps = core.greedyChars(a, b, lo, n, m, core.limit(n + m));
  if (steps) return slide(hunks(a, b, lo, steps), unitCut);

  if (n + m >= 1024 && disjoint(a, b, lo, n, m))
    return replace(a, b, lo, lo + n, lo + m);

  let minimal = !!options?.minimal;
  if (PAIR.test(a.slice(lo, lo + n)) || PAIR.test(b.slice(lo, lo + m)))
    return paired(a, b, lo, n, m, minimal);

  let xa = new Int32Array(n);
  let xb = new Int32Array(m);
  let max = 0;
  for (let i = 0; i < n; i++) {
    let unit = a.charCodeAt(lo + i);
    xa[i] = unit;
    max = Math.max(max, unit);
  }
  for (let i = 0; i < m; i++) {
    let unit = b.charCodeAt(lo + i);
    xb[i] = unit;
    max = Math.max(max, unit);
  }

  let [ca, cb] = core.compare(xa, xb, 0, minimal, max + 1);
  return slide(emit(a, b, lo, ca, cb), unitCut);
}

function paired(
  a: string,
  b: string,
  lo: number,
  n: number,
  m: number,
  minimal: boolean,
): Change[] {
  let ids = new Map<number, number>();
  let size = 0;
  function encode(text: string, length: number): Int32Array {
    let list = new Int32Array(length);
    for (let i = 0; i < length; i++) {
      let cp = text.codePointAt(lo + i)!;
      let id = ids.get(cp);
      if (id === undefined) {
        ids.set(cp, (id = size));
        size += cp > 0xffff ? 2 : 1;
      }
      list[i] = id;
      if (cp > 0xffff) list[++i] = id + 1;
    }
    return list;
  }

  function align(text: string, flags: Uint8Array): void {
    for (let i = 0; i < flags.length; i++) {
      if (text.codePointAt(lo + i)! > 0xffff) {
        flags[i + 1] = flags[i]!;
        i++;
      }
    }
  }

  let xa = encode(a, n);
  let xb = encode(b, m);
  let [ca, cb] = core.compare(xa, xb, size, minimal);
  align(a, ca);
  align(b, cb);
  return slide(emit(a, b, lo, ca, cb), unitCut);
}

/**
 * Diffs two strings by word. A token is a run of letters, digits, and
 * underscores, a run of whitespace other than line breaks, or one other
 * character, such as a line break.
 *
 * @example
 *   ```ts
 *   import * as diff from "@lukeed/diff";
 *
 *   diff.words("the quick fox", "the slow fox");
 *   //=> [[0, "the "], [-1, "quick"], [1, "slow"], [0, " fox"]]
 *   ```
 */
export function words(a: string, b: string, options?: Options): Change[] {
  let early = trivial(a, b);
  if (early) return early;

  let lo = prefix(a, b);
  if (lo > 0) lo--;
  while (lo > 0 && (!tokens.boundary(a, lo) || !tokens.boundary(b, lo))) lo--;

  let n = a.length,
    m = b.length;
  let tail = suffix(a, b, Math.min(n, m) - lo);
  if (tail > 0) tail--;
  while (
    tail > 0 &&
    (!tokens.boundary(a, n - tail) || !tokens.boundary(b, m - tail))
  )
    tail--;

  let ta = tokens.words(a, lo, n - tail);
  let tb = tokens.words(b, lo, m - tail);
  return slide(sequence(a, ta, b, tb, !!options?.minimal), tokens.cut);
}

/**
 * Diffs two strings by line. Each line keeps its trailing `\n`.
 *
 * @example
 *   ```ts
 *   import * as diff from "@lukeed/diff";
 *
 *   diff.lines("a\nb\nc\n", "a\nx\nc\n");
 *   //=> [[0, "a\n"], [-1, "b\n"], [1, "x\n"], [0, "c\n"]]
 *   ```
 */
export function lines(a: string, b: string): Change[] {
  let early = trivial(a, b);
  if (early) return early;

  let lo = prefix(a, b);
  lo = lo > 0 ? a.lastIndexOf("\n", lo - 1) + 1 : 0;

  let n = a.length,
    m = b.length;
  let tail = suffix(a, b, Math.min(n, m) - lo);
  let nl = tail > 0 ? a.indexOf("\n", n - tail) : -1;
  let hiA = nl < 0 ? n : nl + 1;
  if (
    tail > 0 &&
    n - tail > lo &&
    a.charCodeAt(n - tail - 1) === 10 &&
    b.charCodeAt(m - tail - 1) === 10
  )
    hiA = n - tail;
  let hiB = m - (n - hiA);

  if (hiA === lo || hiB === lo || (oneLine(a, lo, hiA) && oneLine(b, lo, hiB)))
    return replace(a, b, lo, hiA, hiB);
  let ta = tokens.lines(a, lo, hiA);
  let tb = tokens.lines(b, lo, hiB);
  return sequence(a, ta, b, tb, false);
}

/**
 * Diffs two arrays by item. Items are equal when `===` says so, or when both
 * are `NaN`. Objects therefore match by reference; map them to keys to match by
 * content. The inputs are not changed.
 *
 * @example
 *   ```ts
 *   import * as diff from "@lukeed/diff";
 *
 *   diff.arrays([1, 2, 3], [1, 4, 3]);
 *   //=> [[0, [1]], [-1, [2]], [1, [4]], [0, [3]]]
 *   ```
 */
export function arrays<T>(
  a: readonly T[],
  b: readonly T[],
  options?: Options,
): Change<T[]>[] {
  let n = a.length,
    m = b.length;
  let lo = 0,
    max = Math.min(n, m);
  while (lo < max && a[lo] === b[lo]) lo++;
  let hiA = n,
    hiB = m;
  while (hiA > lo && hiB > lo && a[hiA - 1] === b[hiB - 1]) (hiA--, hiB--);

  if (
    hiA === lo ||
    hiB === lo ||
    (hiA === lo + 1 && hiB === lo + 1 && !core.same(a[lo], b[lo]))
  )
    return replace(a, b, lo, hiA, hiB);

  n = hiA - lo;
  m = hiB - lo;
  let steps = core.greedy(a, b, lo, n, m);
  if (steps) return hunks(a, b, lo, steps);

  let ids = new Map<T, number>();
  let short = n <= m ? a : b,
    long = n <= m ? b : a;
  let x = new Int32Array(Math.min(n, m));
  let y = new Int32Array(Math.max(n, m));
  for (let i = 0; i < x.length; i++) {
    let item = short[lo + i]!;
    let id = ids.get(item);
    if (id === undefined) ids.set(item, (id = ids.size));
    x[i] = id;
  }
  let missing = ids.size;
  for (let i = 0; i < y.length; i++) y[i] = ids.get(long[lo + i]!) ?? missing;
  let [ca, cb] = core.compare(
    n <= m ? x : y,
    n <= m ? y : x,
    missing + 1,
    !!options?.minimal,
  );
  let out: Change<T[]>[] = [];
  let eq = 0;
  for (let i = lo, j = lo; i < hiA || j < hiB;) {
    let i0 = i,
      j0 = j;
    while (i < hiA && ca[i - lo]) i++;
    while (j < hiB && cb[j - lo]) j++;
    if (i > i0 || j > j0) {
      if (i0 > eq) out.push([EQUAL, a.slice(eq, i0)]);
      if (i > i0) out.push([DELETE, a.slice(i0, i)]);
      if (j > j0) out.push([INSERT, b.slice(j0, j)]);
      eq = i;
    }
    while (i < hiA && j < hiB && !ca[i - lo] && !cb[j - lo]) (i++, j++);
  }
  if (a.length > eq) out.push([EQUAL, a.slice(eq)]);
  return out;
}

/**
 * Changed blocks larger than this, in UTF-16 units, stay as whole-line
 * replacements.
 */
const REFINE_MAX = 16_384;

/**
 * Two changed lines are paired only when at least this share of their character
 * pairs match, ignoring whitespace.
 */
const SIMILAR = 0.6;

/**
 * Blocks with more line pairs than this to score skip pairing and stay whole
 * lines.
 */
const PAIRS_MAX = 40_000;

/**
 * A line's non-space text as sorted character pairs (bigrams). A single
 * character counts as one pair.
 */
function bigrams(
  line: string,
  start = 0,
  end = line.length,
  keys = new Int32Array(end),
): Int32Array {
  let prev = -1,
    count = start;
  for (let k = start; k < end; k++) {
    let c = line.charCodeAt(k);
    if (isSpace(c)) continue;
    if (prev >= 0) keys[count++] = prev * 65536 + c;
    prev = c;
  }
  if (count === start && prev >= 0) keys[count++] = prev;
  return keys.subarray(start, count).sort();
}

/** All lines on a side share a buffer, with disjoint space for each sorted list. */
function lineBigrams(text: string, starts: Int32Array): Int32Array[] {
  let keys = new Int32Array(text.length);
  let out = new Array<Int32Array>(starts.length - 1);
  for (let i = 0; i < out.length; i++)
    out[i] = bigrams(text, starts[i]!, starts[i + 1]!, keys);
  return out;
}

/** Exact Dice score for eligible pairs. Two blank lines match fully. */
function similarity(x: Int32Array, y: Int32Array): number {
  let nx = x.length,
    ny = y.length;
  if (nx + ny === 0) return 1;
  let need = Math.ceil((SIMILAR * (nx + ny)) / 2);
  if (Math.min(nx, ny) < need) return 0;
  // A line can miss at most length - need pairs and still qualify.
  let dx = nx - need,
    dy = ny - need,
    common = 0;
  for (let i = 0, j = 0; i < nx && j < ny;) {
    if (x[i]! < y[j]!) {
      if (--dx < 0) return 0;
      i++;
    } else if (x[i]! > y[j]!) {
      if (--dy < 0) return 0;
      j++;
    } else (i++, j++, common++);
  }
  return (2 * common) / (nx + ny);
}

/** A single candidate only needs to meet the threshold, not an exact score. */
function similarLine(a: string, b: string): boolean {
  let n = a.length,
    m = b.length,
    max = Math.min(n, m);
  let lo = 0,
    hi = 0,
    head = 0,
    tail = 0;
  while (lo < max && a.charCodeAt(lo) === b.charCodeAt(lo)) {
    if (!isSpace(a.charCodeAt(lo))) head++;
    lo++;
  }
  while (
    lo + hi < max &&
    a.charCodeAt(n - 1 - hi) === b.charCodeAt(m - 1 - hi)
  ) {
    if (!isSpace(a.charCodeAt(n - 1 - hi))) tail++;
    hi++;
  }

  // The disjoint ends guarantee these matching bigrams even if every unit
  // in the middle contributes a new, unmatched bigram. Otherwise score as usual.
  let common = Math.max(0, head - 1) + Math.max(0, tail - 1);
  let spaces = lo + hi - head - tail;
  let upper = n + m - 2 * spaces - 2;
  if (common && 2 * common >= SIMILAR * upper) return true;
  return similarity(bigrams(a), bigrams(b)) >= SIMILAR;
}

/** Return the highest scoring ordered pairs, last to first. */
function pair(ob: Int32Array[], nb: Int32Array[]): [number, number][] {
  let n = ob.length,
    m = nb.length;
  let w = m + 1;
  // Traceback needs all the choices but only a single row of scores.
  let best = new Float64Array(w);
  let pick = new Uint8Array((n + 1) * w);
  for (let i = 1; i <= n; i++) {
    let prev = 0,
      left = 0,
      at = i * w;
    let x = ob[i - 1]!;
    for (let j = 1; j <= m; j++) {
      let up = best[j]!;
      let score = similarity(x, nb[j - 1]!);
      let diag = score >= SIMILAR ? prev + score : -1;
      prev = up;
      if (diag >= up && diag >= left) {
        left = diag;
        pick[at + j] = 3;
      } else if (up >= left) {
        left = up;
        pick[at + j] = 1;
      } else pick[at + j] = 2;
      best[j] = left;
    }
  }

  let pairs: [number, number][] = [];
  for (let i = n, j = m; i > 0 && j > 0;) {
    let p = pick[i * w + j]!;
    if (p === 3) pairs.push([--i, --j]);
    else if (p === 1) i--;
    else j--;
  }
  return pairs;
}

/**
 * Pairs the lines of one changed block, then word-diffs each pair on its own.
 * Lines are paired one to one, in order, maximizing total similarity; unpaired
 * lines stay whole. So words never match across unrelated lines.
 */
function refine(del: string, ins: string): Change[] {
  if (oneLine(del, 0, del.length) && oneLine(ins, 0, ins.length)) {
    return similarLine(del, ins)
      ? words(del, ins, { minimal: true })
      : [
          [DELETE, del],
          [INSERT, ins],
        ];
  }

  let old = tokens.lines(del, 0, del.length);
  let next = tokens.lines(ins, 0, ins.length);
  let n = old.length - 1,
    m = next.length - 1;
  if (n * m > PAIRS_MAX)
    return [
      [DELETE, del],
      [INSERT, ins],
    ];

  let pairs = pair(lineBigrams(del, old), lineBigrams(ins, next));
  if (!pairs.length)
    return [
      [DELETE, del],
      [INSERT, ins],
    ];

  let out: Change[] = [];
  let dels = "",
    inss = "";
  let push = (op: Op, text: string) => {
    if (op === DELETE) dels += text;
    else if (op === INSERT) inss += text;
    else if (text) {
      add(out, DELETE, dels);
      add(out, INSERT, inss);
      dels = inss = "";
      add(out, EQUAL, text);
    }
  };
  let i = 0,
    j = 0;
  // Pairs are in reverse order. Finish with the unpaired tails.
  for (let k = pairs.length - 1; k >= -1; k--) {
    let pi = k < 0 ? n : pairs[k]![0],
      pj = k < 0 ? m : pairs[k]![1];
    if (i < pi) push(DELETE, del.slice(old[i]!, old[pi]!));
    if (j < pj) push(INSERT, ins.slice(next[j]!, next[pj]!));
    if (pi < n)
      for (let [o, t] of words(
        del.slice(old[pi]!, old[pi + 1]!),
        ins.slice(next[pj]!, next[pj + 1]!),
        { minimal: true },
      ))
        push(o, t);
    i = pi + 1;
    j = pj + 1;
  }
  add(out, DELETE, dels);
  add(out, INSERT, inss);
  return out;
}

/**
 * Diffs two files: by line first, then by word inside each changed block.
 * Changes stay inside the lines that changed. Lines that are mostly rewritten,
 * and large rewrites, stay whole lines, so the result reads like a code review
 * diff and stays fast on large files.
 *
 * @example
 *   ```ts
 *   import * as diff from "@lukeed/diff";
 *
 *   diff.file("a\nfoo bar\nc\n", "a\nfoo baz\nc\n");
 *   //=> [[0, "a\nfoo "], [-1, "bar"], [1, "baz"], [0, "\nc\n"]]
 *   ```
 */
export function file(a: string, b: string): Change[] {
  let out: Change[] = [];
  let changes = lines(a, b);
  for (let i = 0; i < changes.length; i++) {
    let [op, text] = changes[i]!;
    if (op === EQUAL) {
      add(out, EQUAL, text);
      continue;
    }
    let del = op === DELETE ? text : "";
    let ins =
      op === INSERT
        ? text
        : changes[i + 1]?.[0] === INSERT
          ? changes[++i]![1]
          : "";
    if (!del || !ins || del.length + ins.length > REFINE_MAX) {
      add(out, DELETE, del);
      add(out, INSERT, ins);
      continue;
    }
    for (let [o, t] of refine(del, ins)) add(out, o, t);
  }
  return out;
}
