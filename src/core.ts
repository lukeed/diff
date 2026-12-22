import * as tokens from "./tokens";

type Env = {
  needMin: boolean;
  mxcost: number;
  heurMin: number;
  snakeCnt: number;
  /** Token to its row in `masks`, or 0 for a token that is not in the box. */
  slots: Uint16Array;
  masks: Int32Array;
  rows: Int32Array;
};

const MAX = 0x7fffffff;
const K_HEUR = 4;
const KEEP = 1 << 18;

/** Greedy trace buffer, shared across searches up to `KEEP` slots (1 MiB). */
let scratch: Int32Array<ArrayBuffer> | undefined;

let splitI1 = 0;
let splitI2 = 0;
let splitMinLo = false;
let splitMinHi = false;

function bogosqrt(n: number): number {
  let i = 1;
  for (; n > 0; n >>>= 2) i <<= 1;
  return i;
}

/**
 * Finds the middle snake of the [off1, lim1) x [off2, lim2) box, as in git's
 * xdiff. When the box is too expensive and `needMin` is unset, it falls back to
 * a good split point. Returns false when it is on course to take more than
 * `cap` rounds, judged by how much of the box the two sides have covered so
 * far.
 */
function split(
  ha1: Int32Array,
  off1: number,
  lim1: number,
  ha2: Int32Array,
  off2: number,
  lim2: number,
  kvdf: Int32Array,
  kvdb: Int32Array,
  k: number,
  needMin: boolean,
  env: Env,
  cap: number,
): boolean {
  let dmin = off1 - lim2,
    dmax = lim1 - off2;
  let fmid = off1 - off2,
    bmid = lim1 - lim2;
  let odd = (fmid - bmid) & 1;
  let fmin = fmid,
    fmax = fmid;
  let bmin = bmid,
    bmax = bmid;
  let i1 = 0,
    i2 = 0,
    prev1 = 0,
    d = 0;
  let total = lim1 - off1 + (lim2 - off2),
    check = cap / 4;

  kvdf[fmid + k] = off1;
  kvdb[bmid + k] = lim1;

  for (let ec = 1; ; ec++) {
    if (ec > check) {
      let head = 0,
        tail = MAX;
      for (d = fmax; d >= fmin; d -= 2)
        head = Math.max(head, 2 * kvdf[d + k]! - d);
      for (d = bmax; d >= bmin; d -= 2)
        tail = Math.min(tail, 2 * kvdb[d + k]! - d);
      if (ec * total > cap * (total + head - tail)) return false;
      check *= 2;
    }
    let track = !needMin && ec > env.heurMin,
      gotSnake = false;

    if (fmin > dmin) kvdf[--fmin - 1 + k] = -1;
    else ++fmin;
    if (fmax < dmax) kvdf[++fmax + 1 + k] = -1;
    else --fmax;

    // Consecutive diagonals are two apart, so the left neighbor becomes
    // the next right neighbor. Only measure snakes when we can use a heuristic.
    let right = kvdf[fmax + 1 + k]!;
    for (d = fmax; d >= fmin; d -= 2) {
      let left = kvdf[d - 1 + k]!;
      i1 = Math.max(left + 1, right);
      right = left;
      prev1 = i1;
      i2 = i1 - d;
      while (i1 < lim1 && i2 < lim2 && ha1[i1] === ha2[i2]) (i1++, i2++);
      if (track && i1 - prev1 > env.snakeCnt) gotSnake = true;
      kvdf[d + k] = i1;
      if (odd && bmin <= d && d <= bmax && kvdb[d + k]! <= i1) {
        splitI1 = i1;
        splitI2 = i2;
        splitMinLo = splitMinHi = true;
        return true;
      }
    }

    if (bmin > dmin) kvdb[--bmin - 1 + k] = MAX;
    else ++bmin;
    if (bmax < dmax) kvdb[++bmax + 1 + k] = MAX;
    else --bmax;

    right = kvdb[bmax + 1 + k]!;
    for (d = bmax; d >= bmin; d -= 2) {
      let left = kvdb[d - 1 + k]!;
      i1 = Math.min(left, right - 1);
      right = left;
      prev1 = i1;
      i2 = i1 - d;
      while (i1 > off1 && i2 > off2 && ha1[i1 - 1] === ha2[i2 - 1])
        (i1--, i2--);
      if (track && prev1 - i1 > env.snakeCnt) gotSnake = true;
      kvdb[d + k] = i1;
      if (!odd && fmin <= d && d <= fmax && i1 <= kvdf[d + k]!) {
        splitI1 = i1;
        splitI2 = i2;
        splitMinLo = splitMinHi = true;
        return true;
      }
    }

    if (needMin) continue;

    if (gotSnake) {
      let best = 0;
      for (d = fmax; d >= fmin; d -= 2) {
        let dd = d > fmid ? d - fmid : fmid - d;
        i1 = kvdf[d + k]!;
        i2 = i1 - d;
        let v = i1 - off1 + (i2 - off2) - dd;
        if (
          v > K_HEUR * ec &&
          v > best &&
          off1 + env.snakeCnt <= i1 &&
          i1 < lim1 &&
          off2 + env.snakeCnt <= i2 &&
          i2 < lim2
        ) {
          for (let n = 1; ha1[i1 - n] === ha2[i2 - n]; n++) {
            if (n === env.snakeCnt) {
              best = v;
              splitI1 = i1;
              splitI2 = i2;
              break;
            }
          }
        }
      }
      if (best > 0) {
        splitMinLo = true;
        splitMinHi = false;
        return true;
      }

      for (d = bmax; d >= bmin; d -= 2) {
        let dd = d > bmid ? d - bmid : bmid - d;
        i1 = kvdb[d + k]!;
        i2 = i1 - d;
        let v = lim1 - i1 + (lim2 - i2) - dd;
        if (
          v > K_HEUR * ec &&
          v > best &&
          off1 < i1 &&
          i1 <= lim1 - env.snakeCnt &&
          off2 < i2 &&
          i2 <= lim2 - env.snakeCnt
        ) {
          for (let n = 0; ha1[i1 + n] === ha2[i2 + n]; n++) {
            if (n === env.snakeCnt - 1) {
              best = v;
              splitI1 = i1;
              splitI2 = i2;
              break;
            }
          }
        }
      }
      if (best > 0) {
        splitMinLo = false;
        splitMinHi = true;
        return true;
      }
    }

    if (ec >= env.mxcost) {
      let fbest = -1,
        fbest1 = -1;
      for (d = fmax; d >= fmin; d -= 2) {
        i1 = Math.min(kvdf[d + k]!, lim1);
        i2 = i1 - d;
        if (lim2 < i2) {
          i1 = lim2 + d;
          i2 = lim2;
        }
        if (fbest < i1 + i2) {
          fbest = i1 + i2;
          fbest1 = i1;
        }
      }

      let bbest = MAX,
        bbest1 = MAX;
      for (d = bmax; d >= bmin; d -= 2) {
        i1 = Math.max(off1, kvdb[d + k]!);
        i2 = i1 - d;
        if (i2 < off2) {
          i1 = off2 + d;
          i2 = off2;
        }
        if (i1 + i2 < bbest) {
          bbest = i1 + i2;
          bbest1 = i1;
        }
      }

      if (lim1 + lim2 - bbest < fbest - (off1 + off2)) {
        splitI1 = fbest1;
        splitI2 = fbest - fbest1;
        splitMinLo = true;
        splitMinHi = false;
      } else {
        splitI1 = bbest1;
        splitI2 = bbest - bbest1;
        splitMinLo = false;
        splitMinHi = true;
      }
      return true;
    }
  }
}

/** The largest table `bits` may build, in 32-bit words: 512 KiB. */
const TABLE = 1 << 17;

/** With a smaller table than this, `bits` always beats a search. */
const TINY = 64;

/**
 * Solves the [off1, lim1) x [off2, lim2) box exactly, 32 cells at a time. Each
 * row of the LCS table grows by 0 or 1 per column, so it fits in one bit per
 * column: 0 where it grows. The first list should be the shorter one. See
 * Hyyrö, "Bit-parallel LCS-length computation revisited" (2004).
 */
function bits(
  ha1: Int32Array,
  rc1: Uint8Array,
  off1: number,
  lim1: number,
  ha2: Int32Array,
  rc2: Uint8Array,
  off2: number,
  lim2: number,
  env: Env,
): void {
  let { slots } = env;
  let n = lim1 - off1,
    m = lim2 - off2;
  let w = (n + 31) >>> 5;
  if (env.rows.length < (m + 1) * w) env.rows = new Int32Array((m + 1) * w);

  let count = 1;
  for (let i = off1; i < lim1; i++) {
    let id = ha1[i]!;
    if (!slots[id]) slots[id] = count++;
  }
  if (env.masks.length < count * w) env.masks = new Int32Array(count * w);
  else env.masks.fill(0, 0, count * w);
  let { rows, masks } = env;
  for (let i = 0; i < n; i++)
    masks[slots[ha1[off1 + i]!]! * w + (i >>> 5)]! |= 1 << (i & 31);

  rows.fill(-1, 0, w);
  for (let j = 0, at = w; j < m; j++) {
    let slot = slots[ha2[off2 + j]!]! * w;
    if (!slot) {
      rows.copyWithin(at, at - w, at);
      at += w;
      continue;
    }
    let carry = 0;
    for (let end = at + w; at < end; at++, slot++) {
      let v = rows[at - w]!;
      let u = v & masks[slot]!;
      let sum = (v + u + carry) | 0;
      carry = ((v & u) | ((v | u) & ~sum)) >>> 31;
      rows[at] = sum | (v ^ u);
    }
  }
  for (let i = off1; i < lim1; i++) slots[ha1[i]!] = 0;

  let i = n,
    j = m;
  while (i && j) {
    let word = (i - 1) >>> 5,
      bit = 1 << ((i - 1) & 31);
    if (rows[j * w + word]! & bit) rc1[off1 + --i] = 1;
    else if (rows[--j * w + word]! & bit) i--;
    else rc2[off2 + j] = 1;
  }
  rc1.fill(1, off1, off1 + i);
  rc2.fill(1, off2, off2 + j);
}

function recurse(
  ha1: Int32Array,
  rc1: Uint8Array,
  off1: number,
  lim1: number,
  ha2: Int32Array,
  rc2: Uint8Array,
  off2: number,
  lim2: number,
  kvdf: Int32Array,
  kvdb: Int32Array,
  k: number,
  needMin: boolean,
  env: Env,
): void {
  while (off1 < lim1 && off2 < lim2 && ha1[off1] === ha2[off2])
    (off1++, off2++);
  while (off1 < lim1 && off2 < lim2 && ha1[lim1 - 1] === ha2[lim2 - 1])
    (lim1--, lim2--);

  if (off1 === lim1) {
    rc2.fill(1, off2, lim2);
    return;
  }
  if (off2 === lim2) {
    rc1.fill(1, off1, lim1);
    return;
  }

  // Search first, unless it is on course to take longer than the table.
  let n = lim1 - off1,
    m = lim2 - off2;
  let words = ((Math.min(n, m) + 31) >>> 5) * Math.max(n, m);
  let cap = words > TABLE ? MAX : words < TINY ? 0 : Math.sqrt(words) / 2;
  if (
    !split(ha1, off1, lim1, ha2, off2, lim2, kvdf, kvdb, k, needMin, env, cap)
  ) {
    if (n > m) bits(ha2, rc2, off2, lim2, ha1, rc1, off1, lim1, env);
    else bits(ha1, rc1, off1, lim1, ha2, rc2, off2, lim2, env);
    return;
  }

  let i1 = splitI1,
    i2 = splitI2,
    minLo = splitMinLo,
    minHi = splitMinHi;
  recurse(ha1, rc1, off1, i1, ha2, rc2, off2, i2, kvdf, kvdb, k, minLo, env);
  recurse(ha1, rc1, i1, lim1, ha2, rc2, i2, lim2, kvdf, kvdb, k, minHi, env);
}

function environment(minimal: boolean, ndiags: number, size: number): Env {
  return {
    needMin: minimal,
    mxcost: minimal ? MAX : Math.max(bogosqrt(ndiags), 256),
    heurMin: minimal ? MAX : 256,
    snakeCnt: minimal ? MAX : 20,
    slots: new Uint16Array(size || 1 << 16),
    masks: new Int32Array(0),
    rows: new Int32Array(0),
  };
}

/**
 * Compare long equal runs in native string operations. The caller scans the
 * remaining <512 units.
 */
export function blocks(
  a: string,
  b: string,
  x: number,
  y: number,
  max: number,
  back = false,
): number {
  let n = 0,
    size = 4096,
    growing = true;
  while (size >= 512) {
    let at = back ? -n - size : n;
    if (
      n + size <= max &&
      a.slice(x + at, x + at + size) === b.slice(y + at, y + at + size)
    )
      n += size;
    else growing = false;
    // Double until a block fails, then bisect that block without skipping the mismatch.
    size = growing ? size * 2 : size / 2;
  }
  return n;
}

/**
 * Keep the last buffer that fits, even if a later row of this search needs a
 * larger one.
 */
function grow(
  trace: Int32Array<ArrayBuffer>,
  max: number,
): Int32Array<ArrayBuffer> {
  let next = new Int32Array(Math.min(trace.length * 4, max));
  next.set(trace);
  if (trace === scratch && next.length <= KEEP) scratch = next;
  return next;
}

export function same(a: unknown, b: unknown): boolean {
  return a === b || (a !== a && b !== b);
}

/**
 * Forward Myers with a trace of every step. Each snake is walked once, so it
 * beats the linear-space search when D is small. Each edit changes the length
 * by one, so the length difference alone can rule out a solution within `dmax`
 * edits.
 *
 * At depth d, p deletions and d-p insertions put us on diagonal k=2*p-d. To
 * finish within the budget, p and d-p must each fit their final counts: deletes +
 * inserts <= dmax, deletes - inserts = n - m. No predecessor of a retained
 * point is pruned, since the counts can only increase. Keeping x-p matches
 * tightens both limits without moving the original trace rows.
 *
 * Pack those rows consecutively. For index base+p the base moves by last(d-1) +
 * 1 - first(d), also used in reverse by backtrack. The total storage is at most
 * (deletes+1)*(inserts+1), one slot per feasible pair. The three loops differ
 * only in how they extend a match; keep them monomorphic.
 */
export function greedy(
  a: ArrayLike<unknown>,
  b: ArrayLike<unknown>,
  lo?: number,
  n = a.length,
  m = b.length,
): Int32Array | undefined {
  let dmax = limit(n + m);
  if (Math.abs(n - m) > dmax) return;
  let deletes = (dmax + n - m) >> 1,
    inserts = (dmax + m - n) >> 1;
  let kept = n - deletes;
  let trace = (scratch ??= new Int32Array(1024));
  if (lo !== undefined) scratch = undefined;
  let steps: Int32Array | undefined;
  let base = 0;
  search: for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d + kept - m),
      last = Math.min(d, n - kept);
    let prev = base;
    base += Math.min(d, deletes + 1) - Math.max(0, d - inserts);
    if (base + last >= trace.length)
      trace = grow(trace, (deletes + 1) * (inserts + 1));
    let left = first ? trace[prev + first - 1]! : -1;
    for (let p = first; p <= last; p++) {
      let k = 2 * p - d;
      let down = p < d ? trace[prev + p]! : -1,
        right = left;
      left = down;
      if (down - k > m) down = -1;
      if (right >= 0) right = right + 1 > n ? -1 : right + 1;
      let x = d === 0 ? 0 : Math.max(down, right);
      if (x < 0) {
        trace[base + p] = -1;
        continue;
      }
      let y = x - k;
      if (lo === undefined) {
        while (x < n && y < m && a[x] === b[y]) (x++, y++);
      } else {
        while (x < n && y < m && same(a[lo + x], b[lo + y])) (x++, y++);
      }
      kept = Math.max(kept, x - p);
      trace[base + p] = x;
      if (x === n && y === m) {
        steps = backtrack(trace, d, n, m, base, deletes, inserts);
        break search;
      }
    }
  }
  if (lo !== undefined && trace.length <= KEEP) scratch = trace;
  return steps;
}

/** Walk the original strings. Only a failed greedy search needs integer copies. */
export function greedyChars(
  a: string,
  b: string,
  lo: number,
  n: number,
  m: number,
  dmax: number,
): Int32Array | undefined {
  if (Math.abs(n - m) > dmax) return;
  let deletes = (dmax + n - m) >> 1,
    inserts = (dmax + m - n) >> 1;
  let kept = n - deletes;
  let endA = lo + n,
    endB = lo + m;
  let trace = (scratch ??= new Int32Array(1024));
  let base = 0;
  for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d + kept - m),
      last = Math.min(d, n - kept);
    let prev = base;
    base += Math.min(d, deletes + 1) - Math.max(0, d - inserts);
    if (base + last >= trace.length)
      trace = grow(trace, (deletes + 1) * (inserts + 1));
    let left = first ? trace[prev + first - 1]! : -1;
    for (let p = first; p <= last; p++) {
      let k = 2 * p - d;
      let down = p < d ? trace[prev + p]! : -1,
        right = left;
      left = down;
      if (down - k > m) down = -1;
      if (right >= 0) right = right + 1 > n ? -1 : right + 1;
      let x = d === 0 ? 0 : Math.max(down, right);
      if (x < 0) {
        trace[base + p] = -1;
        continue;
      }
      x += lo;
      let y = x - k;
      // Most diagonals fail immediately. Only probe blocks once a run looks long.
      if (x < endA && y < endB && a.charCodeAt(x) === b.charCodeAt(y)) {
        if (
          tokens.isLow(a.charCodeAt(x)) &&
          (tokens.isHigh(a.charCodeAt(x - 1)) ||
            tokens.isHigh(b.charCodeAt(y - 1)))
        ) {
          trace[base + p] = x - lo;
          continue;
        }
        let probe = x + 24;
        do {
          x++;
          y++;
          if (x === probe && x + 512 <= endA && y + 512 <= endB) {
            let skip = blocks(a, b, x, y, Math.min(endA - x, endB - y));
            x += skip;
            y += skip;
          }
        } while (x < endA && y < endB && a.charCodeAt(x) === b.charCodeAt(y));
        if (
          tokens.isHigh(a.charCodeAt(x - 1)) &&
          (tokens.isLow(a.charCodeAt(x)) || tokens.isLow(b.charCodeAt(y)))
        )
          (x--, y--);
        kept = Math.max(kept, x - lo - p);
      }
      trace[base + p] = x - lo;
      if (x === endA && y === endB)
        return backtrack(trace, d, n, m, base, deletes, inserts);
    }
  }
}

/** `greedy` on word or line offsets, without materializing both token lists. */
export function greedyTokens(
  a: string,
  ta: Int32Array,
  b: string,
  tb: Int32Array,
  dmax: number,
): Int32Array | undefined {
  let n = ta.length - 1,
    m = tb.length - 1;
  if (Math.abs(n - m) > dmax) return;
  let deletes = (dmax + n - m) >> 1,
    inserts = (dmax + m - n) >> 1;
  let kept = n - deletes;
  let trace = (scratch ??= new Int32Array(1024));
  let base = 0;
  for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d + kept - m),
      last = Math.min(d, n - kept);
    let prev = base;
    base += Math.min(d, deletes + 1) - Math.max(0, d - inserts);
    if (base + last >= trace.length)
      trace = grow(trace, (deletes + 1) * (inserts + 1));
    let left = first ? trace[prev + first - 1]! : -1;
    for (let p = first; p <= last; p++) {
      let k = 2 * p - d;
      let down = p < d ? trace[prev + p]! : -1,
        right = left;
      left = down;
      if (down - k > m) down = -1;
      if (right >= 0) right = right + 1 > n ? -1 : right + 1;
      let x = d === 0 ? 0 : Math.max(down, right);
      if (x < 0) {
        trace[base + p] = -1;
        continue;
      }
      let y = x - k;
      match: while (x < n && y < m) {
        let i = ta[x]!,
          j = tb[y]!,
          end = ta[x + 1]!;
        if (end - i !== tb[y + 1]! - j) break;
        // Short tokens are cheaper to compare in place. Use native equality for long lines.
        if (end - i > 12) {
          if (a.slice(i, end) !== b.slice(j, tb[y + 1]!)) break;
        } else {
          while (i < end)
            if (a.charCodeAt(i++) !== b.charCodeAt(j++)) break match;
        }
        x++;
        y++;
      }
      kept = Math.max(kept, x - p);
      trace[base + p] = x;
      if (x === n && y === m)
        return backtrack(trace, d, n, m, base, deletes, inserts);
    }
  }
}

/**
 * Walks the trace back from (n, m) and returns the D edits in forward order.
 * Each edit is `2 * x` for deleting `a[x]`, or `2 * y + 1` for inserting
 * `b[y]`.
 */
function backtrack(
  trace: Int32Array,
  dmax: number,
  n: number,
  m: number,
  base: number,
  deletes: number,
  inserts: number,
): Int32Array {
  let x = n,
    y = m;
  // dmax is the actual distance; deletes and inserts are the original limits.
  let steps = new Int32Array(dmax);
  for (let d = dmax; d > 0; d--) {
    let k = x - y;
    let p = (d + k) >> 1;
    base -= Math.min(d, deletes + 1) - Math.max(0, d - inserts);
    let down = p < d ? trace[base + p]! : -1;
    let right = p > 0 ? trace[base + p - 1]! : -1;
    if (down - k > m) down = -1;
    if (right >= 0) right = right + 1 > n ? -1 : right + 1;
    if (down >= right) {
      x = down;
      y = down - k - 1;
      steps[d - 1] = 2 * y + 1;
    } else {
      x = right - 1;
      y = right - k;
      steps[d - 1] = 2 * x;
    }
  }
  return steps;
}

function mark(steps: Int32Array, rc1: Uint8Array, rc2: Uint8Array): void {
  for (let i = 0; i < steps.length; i++) {
    let s = steps[i]!;
    if (s & 1) rc2[s >> 1] = 1;
    else rc1[s >> 1] = 1;
  }
}

/**
 * The largest D the greedy pass tries before it hands over to the linear-space
 * search.
 */
export function limit(tokens: number): number {
  return Math.min(tokens, Math.max(64, Math.ceil(Math.sqrt(tokens))));
}

/** Compact private ID lists in place. Use the output flags as the index map. */
function filter(
  ids: Int32Array,
  seen: Uint8Array,
  flags: Uint8Array,
  off: number,
): Int32Array {
  let kept = 0;
  for (let i = 0; i < ids.length; i++) {
    let id = ids[i]!;
    if (seen[id]) ids[kept++] = id;
    else flags[off + i] = 1;
  }
  return kept === ids.length ? ids : ids.subarray(0, kept);
}

/** Copy flags for surviving IDs into the unmarked positions. */
function scatter(
  flags: Uint8Array,
  off: number,
  end: number,
  kept: Uint8Array,
): void {
  for (let i = off, j = 0; i < end; i++) if (!flags[i]) flags[i] = kept[j++]!;
}

/**
 * Marks every changed token of `a` and `b`. Unmarked tokens form a common
 * subsequence, in order. Called after the initial greedy search fails. ID lists
 * in [0, size) may be compacted. A zero size denotes raw code units: don't
 * discard or overwrite them.
 */
export function compare(
  a: Int32Array,
  b: Int32Array,
  size: number,
  minimal: boolean,
  alphabet = size,
): [Uint8Array, Uint8Array] {
  let n = a.length,
    m = b.length;
  let ca = new Uint8Array(n);
  let cb = new Uint8Array(m);

  let off = 0;
  while (off < n && off < m && a[off] === b[off]) off++;
  let la = n,
    lb = m;
  while (la > off && lb > off && a[la - 1] === b[lb - 1]) (la--, lb--);

  if (off === la) {
    cb.fill(1, off, lb);
    return [ca, cb];
  }
  if (off === lb) {
    ca.fill(1, off, la);
    return [ca, cb];
  }

  let ha1 = a.subarray(off, la);
  let ha2 = b.subarray(off, lb);

  if (size > 0) {
    let seen1 = new Uint8Array(size);
    let seen2 = new Uint8Array(size);
    for (let i = 0; i < ha1.length; i++) seen1[ha1[i]!] = 1;
    for (let i = 0; i < ha2.length; i++) seen2[ha2[i]!] = 1;

    ha1 = filter(ha1, seen2, ca, off);
    ha2 = filter(ha2, seen1, cb, off);
  }

  let n1 = ha1.length,
    n2 = ha2.length;
  let drop1 = n1 !== la - off,
    drop2 = n2 !== lb - off;
  let rc1 = drop1 ? new Uint8Array(n1) : ca.subarray(off, la);
  let rc2 = drop2 ? new Uint8Array(n2) : cb.subarray(off, lb);

  // Retry only if filtering might have reduced the edit distance.
  let steps = n1 && n2 && (drop1 || drop2) ? greedy(ha1, ha2) : undefined;
  if (!n1 || !n2) {
    rc1.fill(1);
    rc2.fill(1);
  } else if (steps) {
    mark(steps, rc1, rc2);
  } else {
    let ndiags = n1 + n2 + 3;
    let kvdf = new Int32Array(ndiags);
    let kvdb = new Int32Array(ndiags);
    let env = environment(minimal, ndiags, alphabet);
    recurse(
      ha1,
      rc1,
      0,
      n1,
      ha2,
      rc2,
      0,
      n2,
      kvdf,
      kvdb,
      n2 + 1,
      env.needMin,
      env,
    );
  }

  if (drop1) scatter(ca, off, la, rc1);
  if (drop2) scatter(cb, off, lb, rc2);
  return [ca, cb];
}
