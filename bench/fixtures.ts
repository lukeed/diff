import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import * as arrays from "./arrays";

export const KINDS = ["chars", "words", "lines", "arrays"] as const;
export type Kind = (typeof KINDS)[number];
export type Input = Record<Exclude<Kind, "arrays">, string> & {
  arrays: unknown[];
};

export type Case<T = string> = {
  name: string;
  a: T;
  b: T;
};

export type Cases = { [K in Kind]: Case<Input[K]>[] };

let kind = process.env.BENCH_KIND;
export const SELECTED = KINDS.filter((k) => !kind || kind === k);
if (!SELECTED.length) throw new Error(`Unknown benchmark kind: ${kind}`);
export const RESULTS = join(process.cwd(), "results", kind || "");

const CACHE = join(process.cwd(), ".cache");

const SOURCES = {
  "book.txt": "https://www.gutenberg.org/cache/epub/1342/pg1342.txt",
  "checker-5.8.3.ts":
    "https://raw.githubusercontent.com/microsoft/TypeScript/v5.8.3/src/compiler/checker.ts",
  "checker-5.9.2.ts":
    "https://raw.githubusercontent.com/microsoft/TypeScript/v5.9.2/src/compiler/checker.ts",
};

async function load(file: keyof typeof SOURCES): Promise<string> {
  let path = join(CACHE, file);
  if (!existsSync(path)) {
    let res = await fetch(SOURCES[file]);
    if (!res.ok)
      throw new Error(`Failed to fetch ${SOURCES[file]}: ${res.status}`);
    await mkdir(CACHE, { recursive: true });
    await writeFile(path, await res.text());
  }
  let text = await readFile(path, "utf8");
  return text.replace(/\r\n/g, "\n");
}

function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function edit(text: string, edits: number, seed: number): string {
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

function editLines(text: string, edits: number, seed: number): string {
  let rand = rng(seed);
  let rows = text.split("\n");
  for (let i = 0; i < edits; i++) {
    let at = Math.floor(rand() * rows.length);
    let kind = rand();
    let donor = rows[Math.floor(rand() * rows.length)]!;
    if (kind < 0.33) rows.splice(at, 1 + Math.floor(rand() * 3));
    else if (kind < 0.66) rows.splice(at, 0, donor);
    else rows[at] = edit(rows[at]!, 1, seed + i);
  }
  return rows.join("\n");
}

function slice(text: string, start: number, bytes: number): string {
  return text.slice(start, start + bytes);
}

function sliceLines(text: string, start: number, count: number): string {
  return (
    text
      .split("\n")
      .slice(start, start + count)
      .join("\n") + "\n"
  );
}

/**
 * Builds every benchmark case. Deterministic, so all runtimes diff the same
 * inputs.
 */
export async function cases(kinds: readonly Kind[] = KINDS): Promise<Cases> {
  let samples = kinds.includes("arrays")
    ? arrays.cases.map(({ name, create }) => ({ name, ...create() }))
    : [];
  if (kinds.length === 1 && kinds[0] === "arrays")
    return { chars: [], words: [], lines: [], arrays: samples };

  let book = await load("book.txt");
  let older = await load("checker-5.8.3.ts");
  let newer = await load("checker-5.9.2.ts");

  let prose = (bytes: number, edits: number, seed: number): Case => {
    let a = slice(book, 20_000, bytes);
    return {
      name: `${label(bytes)}, ${edits} edits`,
      a,
      b: edit(a, edits, seed),
    };
  };
  let unrelated: Case = {
    name: "2KB unrelated",
    a: slice(book, 20_000, 2048),
    b: slice(book, 400_000, 2048),
  };

  let code = (count: number, edits: number, seed: number): Case => {
    let a = sliceLines(older, 1000, count);
    return {
      name: `${count} lines, ${edits} edits`,
      a,
      b: editLines(a, edits, seed),
    };
  };

  return {
    chars: [
      {
        name: "64B, 1 edit",
        a: slice(book, 20_000, 64),
        b: edit(slice(book, 20_000, 64), 1, 1),
      },
      prose(1024, 5, 2),
      prose(16 * 1024, 20, 3),
      prose(256 * 1024, 50, 4),
      prose(32 * 1024, 2000, 11),
      unrelated,
    ],
    words: [
      prose(1024, 5, 5),
      prose(16 * 1024, 20, 6),
      prose(256 * 1024, 50, 7),
      prose(64 * 1024, 3000, 12),
      unrelated,
    ],
    lines: [
      code(100, 3, 8),
      code(2000, 30, 9),
      code(2000, 400, 13),
      {
        name: "2000 lines unrelated",
        a: sliceLines(older, 1000, 2000),
        b: sliceLines(older, 30_000, 2000),
      },
      { name: "checker.ts 5.8→5.9 (53k lines)", a: older, b: newer },
      {
        name: "checker.ts, 8000 edits",
        a: older,
        b: editLines(older, 8000, 14),
      },
    ],
    arrays: samples,
  };
}

/** One `X` inserted after the first `return` past the midpoint of a file. */
export function insertion({ a }: Case): Case {
  let at = a.indexOf("return ", a.length >> 1);
  if (at === -1) throw new Error("Missing insertion point");
  at += 6;
  return {
    name: "checker.ts, one insertion",
    a,
    b: a.slice(0, at) + "X" + a.slice(at),
  };
}

function label(bytes: number): string {
  return bytes >= 1024 ? `${bytes / 1024}KB` : `${bytes}B`;
}
