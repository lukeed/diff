const WORD = 0;
const SPACE = 1;
const PUNCT = 2;

const WORD_RE = /[\p{L}\p{M}\p{N}_]/u;
const SPACE_RE = /\s/u;

/** Hashes this many evenly spaced chars of a token, until collisions show that is not enough. */
const SAMPLES = 8;

export type Table = {
  /** Returns the ID of `text`, which is `s[start..end)`, adding it when new. IDs are dense, from 0. */
  id: (text: string, s: string, start: number) => number;
  size: () => number;
};

/** Gives equal strings equal integer IDs. Hashes from the flat source string, which is faster than reading a slice. `hint` is the expected token count. */
export function table(hint: number): Table {
  let texts: string[] = [];
  let hashes: number[] = [];
  let mask = 63;
  while (mask < 2 * hint) mask = mask * 2 + 1;
  let slots = new Int32Array(mask + 1);
  let samples = SAMPLES;
  let misses = 0;

  let hash = (s: string, start: number, len: number): number => {
    let step = len > samples ? (len / samples) | 0 : 1;
    let h = len;
    for (let k = start, end = start + len; k < end; k += step)
      h = Math.imul(h ^ s.charCodeAt(k), 0x9e3779b1);
    h = Math.imul(h ^ s.charCodeAt(start + len - 1), 0x85ebca6b);
    return h ^ (h >>> 15);
  };

  let rebuild = () => {
    slots = new Int32Array(mask + 1);
    for (let id = 0; id < hashes.length; id++) {
      let i = hashes[id]! & mask;
      while (slots[i]) i = (i + 1) & mask;
      slots[i] = id + 1;
    }
  };

  let id = (text: string, s: string, start: number): number => {
    let h = hash(s, start, text.length);
    for (let i = h & mask; ; i = (i + 1) & mask) {
      let slot = slots[i]!;
      if (slot === 0) {
        let next = texts.length;
        texts.push(text);
        hashes.push(h);
        slots[i] = next + 1;
        if (texts.length * 2 > mask) {
          mask = mask * 2 + 1;
          rebuild();
        }
        return next;
      }
      if (hashes[slot - 1] !== h) continue;
      if (texts[slot - 1] === text) return slot - 1;
      if (++misses > 64 + (texts.length >> 3) && samples !== Infinity) {
        samples = Infinity;
        for (let k = 0; k < texts.length; k++)
          hashes[k] = hash(texts[k]!, 0, texts[k]!.length);
        rebuild();
        return id(text, s, start);
      }
    }
  };

  return { id, size: () => texts.length };
}

export function isHigh(c: number): boolean {
  return c >= 0xd800 && c <= 0xdbff;
}

export function isLow(c: number): boolean {
  return c >= 0xdc00 && c <= 0xdfff;
}

function classify(cp: number): number {
  if (cp < 128) {
    if (
      (cp >= 48 && cp <= 57) ||
      (cp >= 65 && cp <= 90) ||
      (cp >= 97 && cp <= 122) ||
      cp === 95
    )
      return WORD;
    if (cp === 32 || (cp >= 9 && cp <= 13)) return SPACE;
    return PUNCT;
  }
  let ch = String.fromCodePoint(cp);
  if (WORD_RE.test(ch)) return WORD;
  if (SPACE_RE.test(ch)) return SPACE;
  return PUNCT;
}

/** Whether a word token starts at `q`; decided by the code points around `q` only. */
export function boundary(s: string, q: number): boolean {
  if (q <= 0 || q >= s.length) return true;
  if (isLow(s.charCodeAt(q))) return false;
  let before =
    isLow(s.charCodeAt(q - 1)) && q > 1
      ? s.codePointAt(q - 2)!
      : s.charCodeAt(q - 1);
  let left = classify(before);
  return left === PUNCT || left !== classify(s.codePointAt(q)!);
}

function grow(
  arr: Int32Array<ArrayBuffer>,
  used: number,
): Int32Array<ArrayBuffer> {
  if (used < arr.length) return arr;
  let next = new Int32Array(arr.length * 2);
  next.set(arr);
  return next;
}

/** Splits `s[start..end)` into lines, each with its `\n`. Returns the lines and their start offsets, plus the end. */
export function lines(
  s: string,
  start: number,
  end: number,
): [string[], Int32Array] {
  let out: string[] = [];
  let starts = new Int32Array(64 + ((end - start) >> 5));
  for (let pos = start; pos < end;) {
    let next = s.indexOf("\n", pos) + 1;
    if (next === 0 || next > end) next = end;
    starts = grow(starts, out.length + 1);
    starts[out.length] = pos;
    out.push(s.slice(pos, next));
    pos = next;
  }
  starts[out.length] = end;
  return [out, starts.subarray(0, out.length + 1)];
}

/**
 * Splits `s[start..end)` into words: runs of letters, digits, and `_`, runs of whitespace,
 * or one other code point. Returns the words and their start offsets, plus the end.
 */
export function words(
  s: string,
  start: number,
  end: number,
): [string[], Int32Array] {
  let out: string[] = [];
  let starts = new Int32Array(64 + ((end - start) >> 2));
  let pos = start;
  while (pos < end) {
    let cp = s.codePointAt(pos)!;
    let kind = classify(cp);
    let next = pos + (cp > 0xffff ? 2 : 1);
    if (kind !== PUNCT) {
      while (next < end) {
        let c = s.codePointAt(next)!;
        if (classify(c) !== kind) break;
        next += c > 0xffff ? 2 : 1;
      }
    }
    if (next > end) next = end;
    starts = grow(starts, out.length + 1);
    starts[out.length] = pos;
    out.push(s.slice(pos, next));
    pos = next;
  }
  starts[out.length] = end;
  return [out, starts.subarray(0, out.length + 1)];
}
