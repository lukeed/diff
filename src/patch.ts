import * as base from ".";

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
 * import * as patch from "@lukeed/diff/patch";
 *
 * patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });
 * //=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"
 * ```
 */
export function create(a: string, b: string, options?: Patch.Options): string {
  let context = options?.context ?? 3;
  let changes = base.lines(a, b);
  if (
    changes.length === 0 ||
    (changes.length === 1 && changes[0]![0] === base.EQUAL)
  )
    return "";
  let out = "",
    body = "";
  let oldBefore = 0,
    newBefore = 0,
    oldLines = 0,
    newLines = 0;

  function flush(): void {
    if (!body) return;
    const oldStart = oldLines ? oldBefore + 1 : oldBefore;
    const newStart = newLines ? newBefore + 1 : newBefore;
    out += `@@ -${range(oldStart, oldLines)} +${range(newStart, newLines)} @@\n${body}`;
    oldBefore += oldLines;
    newBefore += newLines;
    oldLines = newLines = 0;
    body = "";
  }

  function append(
    op: base.Op,
    text: string,
    start = 0,
    count = Infinity,
  ): void {
    const prefix = op === base.EQUAL ? " " : op === base.DELETE ? "-" : "+";
    while (start < text.length && count-- > 0) {
      const end = text.indexOf("\n", start) + 1;
      if (op !== base.INSERT) oldLines++;
      if (op !== base.DELETE) newLines++;
      if (!end) {
        body += `${prefix}${text.slice(start)}\n${MARKER}\n`;
        return;
      }
      body += prefix + text.slice(start, end);
      start = end;
    }
  }

  for (let i = 0; i < changes.length; i++) {
    const [op, text] = changes[i]!;
    if (op !== base.EQUAL) {
      append(op, text);
      continue;
    }
    // No following hunk needs a line number. Don't scan the rest of the file.
    if (i + 1 === changes.length) {
      append(op, text, 0, context);
      break;
    }

    let n = 0;
    for (let pos = 0; pos < text.length;) {
      ++n;
      pos = text.indexOf("\n", pos) + 1;
      if (!pos) break;
    }
    // Overlapping or touching windows form one hunk. For a wider gap,
    // emit just the context at each end and count the omitted lines.
    let left = body ? context : 0;
    if (n <= left + context) {
      append(op, text);
      continue;
    }
    if (left) append(op, text, 0, left);
    flush();
    oldBefore += n - left - context;
    newBefore += n - left - context;
    if (context) {
      let pos = text.length;
      for (let r = 0; r < context; r++)
        pos = text.lastIndexOf("\n", pos - 2) + 1;
      append(op, text, pos);
    }
  }
  flush();
  return `--- ${options?.from ?? "a"}\n+++ ${options?.to ?? "b"}\n${out}`;
}

/**
 * Parses a single-file unified diff. Returns `undefined` when it is malformed.
 *
 * @example
 * ```ts
 * import * as patch from "@lukeed/diff/patch";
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

/** End offset of a complete line-for-line match, or -1. */
function fit(source: string, pos: number, before: string[]): number {
  for (let line of before) {
    if (pos >= source.length) return -1;
    let end = source.indexOf("\n", pos) + 1 || source.length;
    if (source.slice(pos, end) !== line) return -1;
    pos = end;
  }
  return pos;
}

/**
 * Applies a unified diff to `source`. A hunk may have moved; it must still match exactly.
 * An empty diff, as `create` returns for equal inputs, leaves `source` as is.
 * Returns `undefined` when the patch is malformed or a hunk does not fit.
 *
 * @example
 * ```ts
 * import * as patch from "@lukeed/diff/patch";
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

  // done and used track the same boundary in line numbers and string offsets.
  let out = "",
    done = 0,
    used = 0,
    shift = 0;
  for (const hunk of parsed.hunks) {
    let before: string[] = [],
      after = "";
    for (const row of hunk.lines) {
      const text = row.slice(1);
      if (row[0] !== "+") before.push(text);
      if (row[0] !== "-") after += text;
    }
    let original = hunk.oldLines ? hunk.oldStart - 1 : hunk.oldStart;
    let expected = original + shift;
    // Begin at the expected line or the closest legal cursor, whichever exists.
    let pos = used,
      at = done;
    while (at < expected && pos < source.length) {
      pos = source.indexOf("\n", pos) + 1 || source.length;
      ++at;
    }

    let end = fit(source, pos, before);
    if (end < 0) {
      // Check the earlier position first on ties. Never reuse consumed lines.
      let lo = pos,
        hi = pos;
      for (let d = 1; lo > used || hi < source.length; d++) {
        if (lo > used) {
          lo = lo < 2 ? 0 : source.lastIndexOf("\n", lo - 2) + 1;
          end = fit(source, lo, before);
          if (end >= 0) {
            pos = lo;
            at -= d;
            break;
          }
        }
        if (hi < source.length) {
          hi = source.indexOf("\n", hi) + 1 || source.length;
          end = fit(source, hi, before);
          if (end >= 0) {
            pos = hi;
            at += d;
            break;
          }
        }
      }
      if (end < 0) return;
    }
    out += source.slice(used, pos) + after;
    done = at + before.length;
    used = end;
    shift = at - original;
  }
  return out + source.slice(used);
}
