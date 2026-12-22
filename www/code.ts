import { language as bash } from "@twinkleplop/bash";
import { language as json } from "@twinkleplop/json";
import { language as typescript } from "@twinkleplop/typescript";

import type { Build } from "bongo";
import type { Fence } from "@bongo/markdown";

const NAMES: Record<string, string> = {
  bash: "Shell",
  diff: "Patch",
  json: "JSON",
  sh: "Shell",
  ts: "TypeScript",
  typescript: "TypeScript",
};

const ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ESCAPE[char] ?? char);

/**
 * A unified patch, one line per row: hunk headers, file headers, and the
 * removed and added lines in the brand colors.
 *
 * @example
 *   patch("--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n");
 */
function patch(code: string): string {
  let rows = code.replace(/\n$/, "").split("\n");
  let body = rows.map((row) => {
    let cls = row.startsWith("@@")
      ? "hunk"
      : /^(---|\+\+\+) /.test(row) || row.startsWith("\\")
        ? "file"
        : row[0] === "-"
          ? "del"
          : row[0] === "+"
            ? "ins"
            : "";
    return `<span class="l${cls ? " " + cls : ""}">${escape(row)}</span>`;
  });
  return `<pre class="twinkleplop"><code>${body.join("\n")}</code></pre>`;
}

const highlightTS = typescript();

/**
 * TypeScript, with the delete and insert tuples of a `//=>` result in the brand
 * colors.
 *
 * @example
 *   ts('diff.chars("a", "b"); //=> [[-1, "a"], [1, "b"]]');
 */
function ts(code: string): string {
  return highlightTS(code).replace(/\/\/=(?:>|&gt;)[^\n]*/g, (result) =>
    result.replace(
      /\[(-?1), ("|&quot;)(.*?)\2\]/g,
      (tuple, op: string) =>
        `<span class="${op === "1" ? "ins" : "del"}">${tuple}</span>`,
    ),
  );
}

const HIGHLIGHTERS: Record<string, (code: string) => string> = {
  bash: bash(),
  diff: patch,
  json: json(),
  typescript: ts,
};

const ALIASES: Record<string, string> = {
  sh: "bash",
  ts: "typescript",
};

/**
 * The highlighters for each fence language the docs use.
 *
 * @example
 *   markdown({ highlighter: twinkleplop({ languages }) });
 */
export const languages = { ...HIGHLIGHTERS, ...ALIASES };

/**
 * Highlight source code as a bare `<pre class="twinkleplop">` block.
 *
 * @example
 *   highlight('diff.chars("kitten", "sitting");', "ts");
 */
export function highlight(code: string, lang: string): string {
  let fn = HIGHLIGHTERS[ALIASES[lang] ?? lang];
  if (!fn) throw new Error(`No highlighter for "${lang}"`);
  return fn(code);
}

const COPY = '<button class="copy" type="button" data-copy-code>Copy</button>';

/**
 * A title bar with the file name or the language, and a copy button. A single
 * line has the button alone.
 *
 * @example
 *   markdown({ highlighter, fence });
 */
export const fence: Fence = (html, block) => {
  if (!block.lang)
    return `<figure class="code"><pre class="twinkleplop"><code>${escape(block.code)}</code></pre></figure>`;
  if (!block.filename && !block.code.trim().includes("\n"))
    return `<figure class="code one">${html}${COPY}</figure>`;
  let name = NAMES[block.lang] ?? escape(block.lang);
  let label = block.filename
    ? `<span>${escape(block.filename)}</span><span class="lang">${name}</span>`
    : `<span>${name}</span>`;
  return `<figure class="code"><div class="bar">${label}${COPY}</div>${html}</figure>`;
};

// A code span this short never wraps, so a comma after it stays on its line.
const SHORT = 24;

/**
 * Let wide tables scroll, and mark each short code span and each table cell of
 * code spans alone, which stay on one line.
 *
 * @example
 *   export default { $hooks: { transform } };
 */
export const transform: Build.Transform = (text, ctx) =>
  ctx.kind === "page"
    ? text
        .replace(
          /<table>[\s\S]*?<\/table>/g,
          (table) => `<div class="tbl">${table}</div>`,
        )
        .replace(
          /<td>((?:<code>[^<]*<\/code>(?:, )?){2,})<\/td>/g,
          '<td class="codes">$1</td>',
        )
        .replace(/<code>([^<]*)<\/code>/g, (whole, inner: string) =>
          inner.length > SHORT ? whole : `<code class="short">${inner}</code>`,
        )
    : text;
