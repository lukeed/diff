type Env = {
  needMin: boolean;
  mxcost: number;
  heurMin: number;
  snakeCnt: number;
};

const MAX = 0x7fffffff;
const K_HEUR = 4;
const KEEP = 1 << 18;

/** Greedy trace buffer, shared across searches up to `KEEP` slots (1 MiB). */
let scratch = new Int32Array(1024);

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
 * Finds the middle snake of the [off1, lim1) x [off2, lim2) box, as in git's xdiff.
 * When the box is too expensive and `needMin` is unset, it falls back to a good split point.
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
): void {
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

  kvdf[fmid + k] = off1;
  kvdb[bmid + k] = lim1;

  for (let ec = 1; ; ec++) {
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
        return;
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
        return;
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
        return;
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
        return;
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
      return;
    }
  }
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

  split(ha1, off1, lim1, ha2, off2, lim2, kvdf, kvdb, k, needMin, env);
  let i1 = splitI1,
    i2 = splitI2,
    minLo = splitMinLo,
    minHi = splitMinHi;
  recurse(ha1, rc1, off1, i1, ha2, rc2, off2, i2, kvdf, kvdb, k, minLo, env);
  recurse(ha1, rc1, i1, lim1, ha2, rc2, i2, lim2, kvdf, kvdb, k, minHi, env);
}

function environment(minimal: boolean, ndiags: number): Env {
  if (minimal)
    return { needMin: true, mxcost: MAX, heurMin: MAX, snakeCnt: MAX };
  return {
    needMin: false,
    mxcost: Math.max(bogosqrt(ndiags), 256),
    heurMin: 256,
    snakeCnt: 20,
  };
}

/** Compare long equal runs in native string operations. The caller scans the remaining <512 units. */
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

/** Keep the last buffer that fits, even if a later row of this search needs a larger one. */
function grow(
  trace: Int32Array<ArrayBuffer>,
  max: number,
): Int32Array<ArrayBuffer> {
  let next = new Int32Array(Math.min(trace.length * 4, max));
  next.set(trace);
  if (next.length <= KEEP) scratch = next;
  return next;
}

/**
 * Forward Myers with a trace of every step. Each snake is walked once, so it beats the
 * linear-space search when D is small. Each edit changes the length by one, so
 * the length difference alone can rule out a solution within `dmax` edits.
 *
 * At depth d, p deletions and d-p insertions put us on diagonal k=2*p-d.
 * To finish within the budget, p and d-p must each fit their final counts:
 * deletes + inserts <= dmax, deletes - inserts = n - m. No predecessor of a
 * retained point is pruned, since the counts can only increase.
 *
 * Pack those rows consecutively. For index base+p the base moves by
 * last(d-1) + 1 - first(d), also used in reverse by backtrack. The total
 * storage is at most (deletes+1)*(inserts+1), one slot per feasible pair.
 * The three loops differ only in how they extend a match; keep them monomorphic.
 */
export function greedy(
  a: Int32Array,
  b: Int32Array,
  dmax: number,
): Int32Array | undefined {
  let n = a.length,
    m = b.length;
  if (Math.abs(n - m) > dmax) return;
  let deletes = (dmax + n - m) >> 1,
    inserts = (dmax + m - n) >> 1;
  let trace = scratch;
  let base = 0;
  for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d - inserts),
      last = Math.min(d, deletes);
    let prev = base;
    base += Math.min(d, deletes + 1) - first;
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
      while (x < n && y < m && a[x] === b[y]) (x++, y++);
      trace[base + p] = x;
      if (x === n && y === m)
        return backtrack(trace, d, n, m, base, deletes, inserts);
    }
  }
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
  let endA = lo + n,
    endB = lo + m;
  let trace = scratch;
  let base = 0;
  for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d - inserts),
      last = Math.min(d, deletes);
    let prev = base;
    base += Math.min(d, deletes + 1) - first;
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
      let probe = x + 24;
      while (x < endA && y < endB && a.charCodeAt(x) === b.charCodeAt(y)) {
        x++;
        y++;
        if (x === probe && x + 512 <= endA && y + 512 <= endB) {
          let skip = blocks(a, b, x, y, Math.min(endA - x, endB - y));
          x += skip;
          y += skip;
        }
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
  let trace = scratch;
  let base = 0;
  for (let d = 0; d <= deletes + inserts; d++) {
    let first = Math.max(0, d - inserts),
      last = Math.min(d, deletes);
    let prev = base;
    base += Math.min(d, deletes + 1) - first;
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
      trace[base + p] = x;
      if (x === n && y === m)
        return backtrack(trace, d, n, m, base, deletes, inserts);
    }
  }
}

/**
 * Walks the trace back from (n, m) and returns the D edits in forward order.
 * Each edit is `2 * x` for deleting `a[x]`, or `2 * y + 1` for inserting `b[y]`.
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

export function mark(
  steps: Int32Array,
  rc1: Uint8Array,
  rc2: Uint8Array,
): void {
  for (let i = 0; i < steps.length; i++) {
    let s = steps[i]!;
    if (s & 1) rc2[s >> 1] = 1;
    else rc1[s >> 1] = 1;
  }
}

/** The largest D the greedy pass tries before it hands over to the linear-space search. */
export function limit(tokens: number): number {
  return Math.min(tokens, Math.max(64, Math.ceil(Math.sqrt(tokens))));
}

/**
 * Marks every changed token of `a` and `b`. Unmarked tokens form a common subsequence, in order.
 * Tokens are integer IDs in [0, size). A zero `size` skips the pass that drops tokens unique to one side.
 * `tried` says the caller's greedy pass already failed, so it is skipped unless that pass dropped tokens.
 */
export function compare(
  a: Int32Array,
  b: Int32Array,
  size: number,
  minimal: boolean,
  tried = false,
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
  let ix1: Int32Array | undefined;
  let ix2: Int32Array | undefined;

  if (size > 0) {
    let seen1 = new Uint8Array(size);
    let seen2 = new Uint8Array(size);
    for (let i = 0; i < ha1.length; i++) seen1[ha1[i]!] = 1;
    for (let i = 0; i < ha2.length; i++) seen2[ha2[i]!] = 1;

    let n1 = 0,
      n2 = 0;
    for (let i = 0; i < ha1.length; i++) if (seen2[ha1[i]!]) n1++;
    for (let i = 0; i < ha2.length; i++) if (seen1[ha2[i]!]) n2++;

    if (n1 < ha1.length || n2 < ha2.length) {
      let r1 = new Int32Array(n1),
        x1 = new Int32Array(n1);
      let r2 = new Int32Array(n2),
        x2 = new Int32Array(n2);
      for (let i = 0, j = 0; i < ha1.length; i++) {
        if (seen2[ha1[i]!]) ((r1[j] = ha1[i]!), (x1[j++] = off + i));
        else ca[off + i] = 1;
      }
      for (let i = 0, j = 0; i < ha2.length; i++) {
        if (seen1[ha2[i]!]) ((r2[j] = ha2[i]!), (x2[j++] = off + i));
        else cb[off + i] = 1;
      }
      ha1 = r1;
      ha2 = r2;
      ix1 = x1;
      ix2 = x2;
    }
  }

  let n1 = ha1.length,
    n2 = ha2.length;
  let rc1 = ix1 ? new Uint8Array(n1) : ca.subarray(off, off + n1);
  let rc2 = ix2 ? new Uint8Array(n2) : cb.subarray(off, off + n2);

  let steps =
    n1 === 0 || n2 === 0 || (tried && !ix1)
      ? undefined
      : greedy(ha1, ha2, limit(n1 + n2));
  if (n1 === 0 || n2 === 0) {
    rc1.fill(1);
    rc2.fill(1);
  } else if (steps) {
    mark(steps, rc1, rc2);
  } else {
    let ndiags = n1 + n2 + 3;
    let kvdf = new Int32Array(ndiags);
    let kvdb = new Int32Array(ndiags);
    let env = environment(minimal, ndiags);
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

  if (ix1) for (let i = 0; i < n1; i++) if (rc1[i]) ca[ix1[i]!] = 1;
  if (ix2) for (let i = 0; i < n2; i++) if (rc2[i]) cb[ix2[i]!] = 1;
  return [ca, cb];
}
