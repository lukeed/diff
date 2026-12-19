// A real change to src/tokens.ts, from 8f30b72 to 001ef61.
export const before = `export function isHigh(c: number): boolean {
  return c >= 0xd800 && c <= 0xdbff;
}

export function isLow(c: number): boolean {
  return c >= 0xdc00 && c <= 0xdfff;
}

const ASCII = Uint8Array.from({ length: 128 }, (_, c) =>
  (c >= 48 && c <= 57) ||
  (c >= 65 && c <= 90) ||
  (c >= 97 && c <= 122) ||
  c === 95
    ? WORD
    : c === 32 || c === 9 || c === 11 || c === 12 || c === 13
      ? SPACE
      : PUNCT,
);

const CLASSES = new Map<number, number>();

function classify(cp: number): number {
  if (cp < 128) return ASCII[cp]!;
  let kind = CLASSES.get(cp);
  if (kind !== undefined) return kind;
  let ch = String.fromCodePoint(cp);
  kind = WORD_RE.test(ch) ? WORD : SPACE_RE.test(ch) ? SPACE : PUNCT;
  CLASSES.set(cp, kind);
  return kind;
}

/** Whether a word token boundary falls between code units \`prev\` and \`next\`. */
export function cut(prev: number, next: number): boolean {
  if (isHigh(prev) && isLow(next)) return false;
  let kind = classify(prev);
  return kind === PUNCT || kind !== classify(next);
}

/** Whether a word token starts at \`q\`; decided by the code points around \`q\` only. */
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
`;

export const after = `export function isHigh(c: number): boolean {
  return c >= 0xd800 && c <= 0xdbff;
}

export function isLow(c: number): boolean {
  return c >= 0xdc00 && c <= 0xdfff;
}

const ASCII = Uint8Array.from({ length: 128 }, (_, c) =>
  (c >= 48 && c <= 57) ||
  (c >= 65 && c <= 90) ||
  (c >= 97 && c <= 122) ||
  c === 95
    ? WORD
    : c === 32 || c === 9 || c === 11 || c === 12 || c === 13
      ? SPACE
      : PUNCT,
);

// Lazy 2 KiB pages keep even the highest code point within a small index.
// Zero means not classified yet.
const CLASSES: Uint8Array[] = [];

function classify(cp: number): number {
  if (cp < 128) return ASCII[cp]!;
  let page = (CLASSES[cp >> 11] ??= new Uint8Array(2048));
  let cached = page[cp & 2047]!;
  if (cached) return cached - 1;
  let ch = String.fromCodePoint(cp);
  let kind = WORD_RE.test(ch) ? WORD : SPACE_RE.test(ch) ? SPACE : PUNCT;
  page[cp & 2047] = kind + 1;
  return kind;
}

/** Whether a word token boundary falls between code units \`prev\` and \`next\`. */
export function cut(prev: number, next: number): boolean {
  if (isHigh(prev) && isLow(next)) return false;
  let kind = classify(prev);
  return kind === PUNCT || kind !== classify(next);
}

/** Whether a word token starts at \`q\`; decided by the code points around \`q\` only. */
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
`;
