import * as textdiff from ".";

export type Patch = {
  from: string;
  to: string;
  hunks: Patch.Hunk[];
};

export namespace Patch {
  export type Hunk = {
    oldStart: number;
    oldLines: number;
    newStart: number;
    newLines: number;
    /** Each line keeps its `" "`, `"-"`, or `"+"` prefix and its own `\n`, if it had one. */
    lines: string[];
  };

  export type Options = {
    /** @default "a" */
    from?: string;
    /** @default "b" */
    to?: string;
    /**
     * Unchanged lines around each change.
     * @default 3
     */
    context?: number;
  };
}

const MARKER = "\\ No newline at end of file";
const HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function split(text: string): string[] {
  let out: string[] = [];
  let pos = 0;
  while (pos < text.length) {
    let next = text.indexOf("\n", pos) + 1 || text.length;
    out.push(text.slice(pos, next));
    pos = next;
  }
  return out;
}

function range(start: number, count: number): string {
  return count === 1 ? `${start}` : `${start},${count}`;
}

/**
 * Creates a unified diff that turns `a` into `b`. Returns `""` when they are equal.
 *
 * @example
 * ```ts
 * import * as patch from "textdiff/patch";
 *
 * patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });
 * //=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"
 * ```
 */
export function create(a: string, b: string, options?: Patch.Options): string {
  let context = options?.context ?? 3;
  let rows: string[] = [];
  for (let [op, text] of textdiff.lines(a, b)) {
    let prefix =
      op === textdiff.EQUAL ? " " : op === textdiff.DELETE ? "-" : "+";
    for (let line of split(text)) rows.push(prefix + line);
  }

  let out = "";
  let oldBefore = 0,
    newBefore = 0;
  let i = 0;
  while (i < rows.length) {
    let first = i;
    while (first < rows.length && rows[first]![0] === " ") first++;
    if (first === rows.length) break;

    let last = first;
    for (let j = first; j < rows.length; j++) {
      if (rows[j]![0] !== " ") last = j;
      else if (j - last > 2 * context) break;
    }

    let start = Math.max(i, first - context);
    let end = Math.min(rows.length, last + 1 + context);
    for (let j = i; j < start; j++) (oldBefore++, newBefore++);

    let oldLines = 0,
      newLines = 0,
      body = "";
    for (let j = start; j < end; j++) {
      let row = rows[j]!;
      if (row[0] !== "+") oldLines++;
      if (row[0] !== "-") newLines++;
      body += row.endsWith("\n") ? row : `${row}\n${MARKER}\n`;
    }

    let oldStart = oldLines ? oldBefore + 1 : oldBefore;
    let newStart = newLines ? newBefore + 1 : newBefore;
    out += `@@ -${range(oldStart, oldLines)} +${range(newStart, newLines)} @@\n${body}`;
    oldBefore += oldLines;
    newBefore += newLines;
    i = end;
  }

  if (!out) return "";
  return `--- ${options?.from ?? "a"}\n+++ ${options?.to ?? "b"}\n${out}`;
}

/**
 * Parses a single-file unified diff. Returns `undefined` when it is malformed.
 *
 * @example
 * ```ts
 * import * as patch from "textdiff/patch";
 *
 * patch.parse("--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n");
 * //=> { from: "a", to: "b", hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ["-x\n", "+y\n"] }] }
 * ```
 */
export function parse(text: string): Patch | undefined {
  let rows = split(text);
  let i = 0;
  while (i < rows.length && !rows[i]!.startsWith("--- ")) i++;
  if (!rows[i + 1]?.startsWith("+++ ")) return;
  let name = (row: string) =>
    row
      .slice(4)
      .replace(/\r?\n$/, "")
      .split("\t")[0]!;
  let patch: Patch = {
    from: name(rows[i]!),
    to: name(rows[i + 1]!),
    hunks: [],
  };

  for (i += 2; i < rows.length;) {
    let header = HEADER.exec(rows[i]!);
    if (!header)
      return rows.slice(i).every((row) => !row.trim()) ? patch : undefined;
    let hunk: Patch.Hunk = {
      oldStart: Number(header[1]),
      oldLines: header[2] === undefined ? 1 : Number(header[2]),
      newStart: Number(header[3]),
      newLines: header[4] === undefined ? 1 : Number(header[4]),
      lines: [],
    };
    let oldLeft = hunk.oldLines,
      newLeft = hunk.newLines;
    for (
      i++;
      i < rows.length &&
      (oldLeft > 0 || newLeft > 0 || rows[i]!.startsWith("\\"));
      i++
    ) {
      let row = rows[i]!;
      if (row.startsWith("\\")) {
        let prev = hunk.lines.length - 1;
        if (prev < 0) return;
        hunk.lines[prev] = hunk.lines[prev]!.replace(/\n$/, "");
        continue;
      }
      if (row === "\n") row = " \n";
      if (row[0] === " ") (oldLeft--, newLeft--);
      else if (row[0] === "-") oldLeft--;
      else if (row[0] === "+") newLeft--;
      else return;
      hunk.lines.push(row);
    }
    if (oldLeft !== 0 || newLeft !== 0) return;
    patch.hunks.push(hunk);
  }
  return patch;
}

/**
 * Applies a unified diff to `source`. A hunk may have moved; it must still match exactly.
 * An empty diff, as `create` returns for equal inputs, leaves `source` as is.
 * Returns `undefined` when the patch is malformed or a hunk does not fit.
 *
 * @example
 * ```ts
 * import * as patch from "textdiff/patch";
 *
 * let diff = patch.create("a\nb\n", "a\nc\n");
 * patch.apply("a\nb\n", diff); //=> "a\nc\n"
 * ```
 */
export function apply(
  source: string,
  diff: string | Patch,
): string | undefined {
  if (diff === "") return source;
  let parsed = typeof diff === "string" ? parse(diff) : diff;
  if (!parsed) return;

  let rows = split(source);
  let out = "";
  let done = 0,
    shift = 0;
  for (let hunk of parsed.hunks) {
    let before = hunk.lines.filter((l) => l[0] !== "+").map((l) => l.slice(1));
    let after = hunk.lines.filter((l) => l[0] !== "-").map((l) => l.slice(1));
    let expected = (hunk.oldLines ? hunk.oldStart - 1 : hunk.oldStart) + shift;
    let max = rows.length - before.length;
    let fits = (at: number) =>
      at >= done &&
      at <= max &&
      before.every((line, k) => rows[at + k] === line);

    let at = -1;
    for (
      let delta = 0;
      at < 0 && (expected - delta >= done || expected + delta <= max);
      delta++
    ) {
      if (fits(expected - delta)) at = expected - delta;
      else if (fits(expected + delta)) at = expected + delta;
    }
    if (at < 0) return;

    for (let k = done; k < at; k++) out += rows[k];
    out += after.join("");
    done = at + before.length;
    shift = at - (expected - shift);
  }
  for (let k = done; k < rows.length; k++) out += rows[k];
  return out;
}
