import { lines, rng } from "./rng";
import * as samples from "./samples";

import type { Change } from "../../src/index";
import type { Job, Lib, Message, Mode } from "./play-worker";

type Summary = {
  changes: number;
  del: number;
  ins: number;
  a: string;
  b: string;
};
type PatchSummary = { del: number; ins: number; hunks: number; body: string };

type Side = {
  out?: Change[] | string;
  first?: number;
  median?: number;
  slow?: boolean;
  timeout?: number;
  error?: string;
  ok?: boolean;
  summary?: Summary;
  patch?: PatchSummary;
};

type Run = { mode: Mode; a: string; b: string; done: boolean } & Record<
  Lib,
  Side
>;

const LIBS: Record<Lib, string> = { lukeed: "@lukeed/diff", jsdiff: "diff" };
const MODES: Mode[] = ["chars", "words", "lines", "patch"];

const CALLS: Record<Mode, { lukeed: string; jsdiff: string; min?: string }> = {
  chars: {
    lukeed: "diff.chars(old, new)",
    jsdiff: "diffChars(old, new)",
    min: "diff.chars(old, new, { minimal: true })",
  },
  words: {
    lukeed: "diff.words(old, new)",
    jsdiff: "diffWordsWithSpace(old, new)",
    min: "diff.words(old, new, { minimal: true })",
  },
  lines: { lukeed: "diff.lines(old, new)", jsdiff: "diffLines(old, new)" },
  patch: {
    lukeed: "patch.create(old, new, opts)",
    jsdiff: "createPatch(name, old, new)",
  },
};

const pkg = (name: string) => `<span class="pkg">${name}</span>`;

const MINIMAL = ` When the inputs are very different, ${pkg("@lukeed/diff")} accepts a larger diff by default to stay fast. Turn on Minimal to always get the smallest edit script.`;

const NOTES: Record<Mode, string> = {
  chars: "Both compare UTF-16 code units." + MINIMAL,
  words: `${pkg("diff")} runs <code class="chip">diffWordsWithSpace</code>, its lossless word mode. Its <code class="chip">diffWords</code> is not an exact edit script, so it would not rebuild the inputs.${MINIMAL}`,
  lines:
    'Both compare whole lines. Each line keeps its trailing <code class="chip">\\n</code>.',
  patch:
    "Both write a unified diff with 3 lines of context. This page applies each patch to the old text with one shared checker, so neither library checks its own work.",
};

function generated(): { a: string; b: string } {
  let rand = rng(42);
  let pick = (list: string[]) => list[Math.floor(rand() * list.length)]!;
  let verbs = [
    "parse",
    "scan",
    "emit",
    "visit",
    "resolve",
    "bind",
    "check",
    "widen",
    "merge",
    "split",
    "flush",
    "hash",
    "index",
    "measure",
  ];
  let nouns = [
    "Node",
    "Token",
    "Scope",
    "Symbol",
    "Range",
    "Offset",
    "Line",
    "Source",
    "Entry",
    "Flags",
    "Type",
    "List",
  ];
  let rows: string[] = [];
  for (let n = 0; rows.length < 2000; n++) {
    let x = pick(nouns).toLowerCase();
    let xs = pick(nouns).toLowerCase() + "s";
    rows.push(
      `export function ${pick(verbs)}${pick(nouns)}${n}(${x}: number, ${xs}: number[]): number {`,
    );
    rows.push("  let total = 0;");
    let body = 3 + Math.floor(rand() * 6);
    for (let i = 0; i < body; i++) {
      let k = Math.floor(rand() * 4);
      if (k === 0)
        rows.push(
          `  if (${x} > ${Math.floor(rand() * 512)}) return ${xs}[${i}] ?? -1;`,
        );
      else if (k === 1)
        rows.push(
          `  for (let i = 0; i < ${xs}.length; i++) total += ${xs}[i] ^ ${x};`,
        );
      else if (k === 2)
        rows.push(
          `  total = (total << ${1 + Math.floor(rand() * 7)}) - total + ${x};`,
        );
      else
        rows.push(
          `  ${xs}.push(total & 0x${Math.floor(rand() * 65535).toString(16)});`,
        );
    }
    rows.push("  return total;", "}", "");
  }
  let a = rows.slice(0, 2000).join("\n") + "\n";
  return { a, b: lines(a, 30, 9) };
}

const PRESETS: Record<string, () => { a: string; b: string }> = {
  sentence: () => ({
    a: "Fast, small text diff for chars, words, and lines.",
    b: "Fast, tiny text diffs for chars, words, lines, and patches.",
  }),
  code: () => ({ a: samples.before, b: samples.after }),
  big: generated,
};

const nf = new Intl.NumberFormat("en-US");
const plural = (n: number, one: string, many: string) =>
  `${nf.format(n)} ${n === 1 ? one : many}`;

function duration(ms: number): string {
  if (ms >= 1000) return (ms / 1000).toFixed(2) + " s";
  if (ms >= 100) return ms.toFixed(0) + " ms";
  if (ms >= 10) return ms.toFixed(1) + " ms";
  if (ms >= 1) return ms.toFixed(2) + " ms";
  let us = ms * 1000;
  if (us >= 100) return us.toFixed(0) + " µs";
  if (us >= 10) return us.toFixed(1) + " µs";
  return us.toFixed(2) + " µs";
}

const factor = (r: number) =>
  r >= 10 ? nf.format(Math.round(r)) : r.toFixed(1);

function count(text: string): number {
  if (!text) return 0;
  let n = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return text.endsWith("\n") ? n : n + 1;
}

function size(text: string): string {
  return `${plural(count(text), "line", "lines")}, ${nf.format(text.length)} chars`;
}

function merge(list: Change[]): Change[] {
  let out: Change[] = [];
  for (let [op, text] of list) {
    if (!text) continue;
    let last = out[out.length - 1];
    if (last && last[0] === op) last[1] += text;
    else out.push([op, text]);
  }
  return out;
}

function summarize(list: Change[], unit: "lines" | "chars"): Summary {
  let changes = 0;
  let del = 0;
  let ins = 0;
  let prev = 0;
  let a = "";
  let b = "";
  for (let [op, text] of list) {
    if (op !== 0 && prev === 0) changes++;
    let n = unit === "lines" ? count(text) : text.length;
    if (op < 0) del += n;
    if (op > 0) ins += n;
    if (op <= 0) a += text;
    if (op >= 0) b += text;
    prev = op;
  }
  return { changes, del, ins, a, b };
}

const HEAD = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/**
 * Apply a unified patch to `old`, with no help from either library, so that
 * neither checks its own work. Returns `undefined` when a hunk does not fit.
 */
function apply(old: string, text: string): string | undefined {
  let src = old.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  let rows = text.split("\n");
  if (rows[rows.length - 1] === "") rows.pop();
  let out: string[] = [];
  let pos = 0;
  let i = 0;
  while (i < rows.length) {
    let m = HEAD.exec(rows[i]!);
    if (!m) {
      i++;
      continue;
    }
    let start = Number(m[1]) - (m[2] === "0" ? 0 : 1);
    if (start < pos) return;
    while (pos < start) out.push(src[pos++]!);
    i++;
    while (i < rows.length && !rows[i]!.startsWith("@@")) {
      let row = rows[i]!;
      let kind = row[0];
      if (kind === "\\") {
        i++;
        continue;
      }
      if (kind !== " " && kind !== "-" && kind !== "+") break;
      let body = row.slice(1) + (rows[i + 1]?.[0] === "\\" ? "" : "\n");
      if (kind !== "+") {
        if (src[pos] !== body) return;
        pos++;
      }
      if (kind !== "-") out.push(body);
      i++;
    }
  }
  while (pos < src.length) out.push(src[pos++]!);
  return out.join("");
}

function inspect(text: string): PatchSummary {
  let del = 0;
  let ins = 0;
  let hunks = 0;
  let body: string[] = [];
  let open = false;
  for (let row of text.split("\n")) {
    if (row.startsWith("@@")) {
      hunks++;
      open = true;
      body.push(
        row.replace(
          HEAD,
          (_, a, b, c, d) => `@@ -${a},${b ?? 1} +${c},${d ?? 1} @@`,
        ),
      );
      continue;
    }
    if (!open) continue;
    if (row[0] === "-") del++;
    else if (row[0] === "+") ins++;
    body.push(row);
  }
  return { del, ins, hunks, body: body.join("\n") };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  let node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

const MAX_PARTS = 4000;
const KEEP = 3;
const FOLD = 10;

function folder(n: number, open: () => DocumentFragment): HTMLButtonElement {
  let btn = el(
    "button",
    "fold",
    `Show ${plural(n, "unchanged line", "unchanged lines")}`,
  );
  btn.type = "button";
  btn.addEventListener("click", () => btn.replaceWith(open()));
  return btn;
}

/** A chars or words result as text lines, with long runs of equal lines folded. */
function flow(out: HTMLElement, list: Change[]): void {
  let box = el("div");
  let line = el("div", "ln");
  let close = () => {
    box.append(line);
    line = el("div", "ln");
  };
  let plain = (piece: string) => {
    if (!piece.endsWith("\n")) return piece && line.append(piece);
    if (piece.length > 1) line.append(piece.slice(0, -1));
    close();
  };
  let marked = (op: number, piece: string) => {
    let nl = piece.endsWith("\n");
    let node = el(op < 0 ? "del" : "ins");
    if (nl ? piece.length > 1 : piece)
      node.append(nl ? piece.slice(0, -1) : piece);
    if (nl) node.append(el("span", "nl", "↵"));
    line.append(node);
    if (nl) close();
  };
  let whole = (pieces: string[]) => {
    let frag = document.createDocumentFragment();
    for (let piece of pieces) frag.append(el("div", "ln", piece.slice(0, -1)));
    return frag;
  };
  let shown = list.length > MAX_PARTS ? list.slice(0, MAX_PARTS) : list;
  shown.forEach(([op, chunk], idx) => {
    let pieces = chunk.split(/(?<=\n)/);
    if (op !== 0) return pieces.forEach((piece) => marked(op, piece));
    let head = idx === 0 ? 0 : KEEP;
    let tail = idx === shown.length - 1 ? 0 : KEEP;
    if (pieces.length < FOLD + head + tail) return pieces.forEach(plain);
    let start = line.childNodes.length ? Math.max(head, 1) : head;
    let end =
      pieces.length -
      Math.max(tail, pieces[pieces.length - 1]!.endsWith("\n") ? 0 : 1);
    pieces.slice(0, start).forEach(plain);
    let middle = pieces.slice(start, end);
    box.append(folder(middle.length, () => whole(middle)));
    pieces.slice(end).forEach(plain);
  });
  if (line.childNodes.length) box.append(line);
  out.replaceChildren(box);
  if (list.length > MAX_PARTS)
    out.append(
      el(
        "p",
        "msg",
        `Showing the first ${nf.format(MAX_PARTS)} of ${nf.format(list.length)} parts.`,
      ),
    );
}

function row(
  cls: string,
  left: number | undefined,
  right: number | undefined,
  sign: string,
  text: string,
): HTMLElement {
  let r = el("div", "row " + cls);
  r.append(
    el("i", "", left == null ? "" : String(left)),
    el("i", "", right == null ? "" : String(right)),
    el("s", "", sign),
    el("span", "", text || " "),
  );
  return r;
}

/** A lines result as rows with old and new line numbers. */
function rows(out: HTMLElement, list: Change[]): void {
  let box = el("div", "rows");
  let o = 1;
  let n = 1;
  list.slice(0, MAX_PARTS).forEach(([op, text], idx) => {
    let parts = text.split(/(?<=\n)/).map((s) => s.replace(/\n$/, ""));
    if (op < 0)
      return parts.forEach((part) =>
        box.append(row("d", o++, undefined, "−", part)),
      );
    if (op > 0)
      return parts.forEach((part) =>
        box.append(row("a", undefined, n++, "+", part)),
      );
    let head = idx === 0 ? 0 : KEEP;
    let tail = idx === list.length - 1 ? 0 : KEEP;
    let make = (from: number, to: number, bo: number, bn: number) => {
      let frag = document.createDocumentFragment();
      for (let k = from; k < to; k++)
        frag.append(row("", bo + k, bn + k, "", parts[k]!));
      return frag;
    };
    let bo = o;
    let bn = n;
    if (parts.length >= FOLD + head + tail) {
      let to = parts.length - tail;
      box.append(
        make(0, head, bo, bn),
        folder(to - head, () => make(head, to, bo, bn)),
        make(to, parts.length, bo, bn),
      );
    } else {
      box.append(make(0, parts.length, bo, bn));
    }
    o += parts.length;
    n += parts.length;
  });
  out.replaceChildren(box);
}

/** A unified patch, one row per line. */
function unified(out: HTMLElement, text: string): void {
  let box = el("div", "rows");
  let list = text.split("\n");
  if (list[list.length - 1] === "") list.pop();
  let open = false;
  for (let line of list) {
    if (line.startsWith("@@")) open = true;
    let cls = line.startsWith("@@")
      ? "h"
      : !open || line[0] === "\\"
        ? "f"
        : line[0] === "-"
          ? "d"
          : line[0] === "+"
            ? "a"
            : "";
    let sign = open && /^[-+ ]/.test(line) ? line[0]!.replace("-", "−") : "";
    let r = el("div", "row p1 " + cls);
    r.append(
      el("s", "", sign),
      el("span", "", (sign ? line.slice(1) : line) || " "),
    );
    box.append(r);
  }
  if (!list.length)
    box.append(el("p", "empty", "No changes, so the patch is empty."));
  out.replaceChildren(box);
}

/**
 * Wire up the playground: diff both texts with both libraries in a worker,
 * time each one, and compare their edits. Returns a disposer.
 *
 * @example
 *   let play = mount(document.querySelector("[data-play]"));
 *   play.dispose();
 */
export function mount(root: HTMLElement): { dispose(): void } {
  let $ = <T extends Element = HTMLElement>(
    sel: string,
    scope: ParentNode = root,
  ) => scope.querySelector<T>(sel)!;
  let $$ = <T extends Element = HTMLElement>(sel: string) => [
    ...root.querySelectorAll<T>(sel),
  ];

  let old = $<HTMLTextAreaElement>("[data-old]");
  let neu = $<HTMLTextAreaElement>("[data-new]");
  let check = $<HTMLInputElement>("[data-minimal]");
  let src =
    $<HTMLTemplateElement>("[data-worker]").content.querySelector("script")
      ?.src ?? "";

  let col = (id: Lib) => {
    let scope = $(`[data-col="${id}"]`);
    return {
      root: scope,
      stat: (name: string) => $(`[data-stat="${name}"]`, scope),
      label: (name: string) => $(`[data-label="${name}"]`, scope),
      out: $("[data-out]", scope),
      badge: $("[data-badge]", scope),
      call: $("[data-call]", scope),
    };
  };

  let lanes = {
    lukeed: { root: $('[data-lane="lukeed"]'), share: 0 },
    jsdiff: { root: $('[data-lane="jsdiff"]'), share: 0 },
  };

  let mode: Mode = "words";
  let minimal = false;
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: Run | undefined;

  let cells = () => {
    for (let lane of Object.values(lanes)) {
      let box = $("[data-cells]", lane.root);
      let width = box.clientWidth || 600;
      let gap = width < 360 ? 2 : 3;
      let n = Math.max(8, Math.floor((width + gap) / (10 + gap)));
      if (box.childElementCount !== n) box.innerHTML = "<i></i>".repeat(n);
      let on = lane.share > 0 ? Math.max(1, Math.round(lane.share * n)) : 0;
      [...box.children].forEach((cell, i) =>
        cell.classList.toggle("on", i < on),
      );
    }
  };

  let fit = () => {
    let n = Math.max(count(old.value), count(neu.value), 1);
    let max = matchMedia("(max-width: 760px)").matches ? 150 : 196;
    let h = Math.min(max, Math.max(72, n * 20.8 + 26));
    old.style.height = neu.style.height = h + "px";
  };

  let reset = () => {
    $("[data-big]").textContent = "—";
    $("[data-big]").classList.add("wait");
    $("[data-line]").textContent = "Timing both libraries.";
    $("[data-same]").textContent = "Waiting for both results.";
    $("[data-note]").innerHTML = NOTES[mode];
    for (let id of ["lukeed", "jsdiff"] as const) {
      let c = col(id);
      let min = CALLS[mode].min;
      c.call.textContent =
        id === "lukeed" && minimal && min ? min : CALLS[mode][id];
      c.badge.classList.add("idle");
      c.label("changes").textContent = mode === "patch" ? "Hunks" : "Changes";
      c.label("check").textContent = mode === "patch" ? "Applies" : "Rebuilds";
      c.stat("time").textContent = "…";
      if (c.out.childElementCount) c.root.classList.add("stale");
      else c.out.replaceChildren(el("p", "empty", "Diffing."));
      lanes[id].root.classList.remove("off");
      lanes[id].share = 0;
      $("[data-t]", lanes[id].root).textContent = "…";
    }
    cells();
  };

  let time = (s: Side) =>
    s.median != null ? s.median : s.slow ? s.first : undefined;

  let score = (r: Run) => {
    let L = r.lukeed;
    let J = r.jsdiff;
    let tl = time(L);
    let tj = time(J);
    let max = Math.max(tl ?? 0, tj ?? 0, J.timeout ?? 0);
    for (let id of ["lukeed", "jsdiff"] as const) {
      let s = r[id];
      let lane = lanes[id];
      let t = time(s);
      let label = $("[data-t]", lane.root);
      if (s.timeout) {
        lane.root.classList.add("off");
        lane.share = 1;
        label.textContent = `>${s.timeout / 1000} s`;
      } else if (s.error) {
        lane.root.classList.add("off");
        lane.share = 0;
        label.textContent = "failed";
      } else if (t != null) {
        lane.share = t / max;
        label.textContent = duration(t);
      }
    }
    cells();
    let big = $("[data-big]");
    let line = $("[data-line]");
    big.classList.toggle("wait", tl == null || tj == null);
    for (let id of ["lukeed", "jsdiff"] as const)
      col(id).badge.classList.add("idle");
    if (J.timeout && tl != null) {
      big.textContent = "∞";
      line.innerHTML = `${pkg("diff")} gave no result within ${J.timeout / 1000} s.`;
      return;
    }
    if (tl == null || tj == null) return;
    let ratio = tj / tl;
    let sure = r.done || L.slow || J.slow;
    let once = L.slow || J.slow ? " (one call each)" : "";
    if (ratio < 1.15 && ratio > 1 / 1.15) {
      big.textContent = "≈";
      line.innerHTML = `about as fast as ${pkg("diff")} on this input${sure ? "." : ", so far."}`;
      return;
    }
    let x = ratio >= 1 ? ratio : 1 / ratio;
    big.textContent = factor(x) + "×";
    line.innerHTML = `${ratio >= 1 ? "faster" : "slower"} than ${pkg("diff")} on this input${once}${sure ? "." : ", so far."}`;
    let badge = col(ratio >= 1 ? "lukeed" : "jsdiff").badge;
    badge.textContent = `${factor(x)}× faster`;
    badge.classList.remove("idle");
  };

  let compare = (r: Run) => {
    let L = r.lukeed;
    let J = r.jsdiff;
    let same = $("[data-same]");
    if (J.timeout) {
      same.innerHTML = `Only ${pkg("@lukeed/diff")} returned a result, so there is nothing to compare.`;
      return;
    }
    if (L.error || J.error) {
      same.innerHTML = `${pkg(L.error ? "@lukeed/diff" : "diff")} threw an error, so there is nothing to compare.`;
      return;
    }
    let fails = (["lukeed", "jsdiff"] as const)
      .filter((id) => r[id].ok === false)
      .map((id) => pkg(LIBS[id]));
    let warn = fails.length
      ? ` <b>${fails.join(" and ")} ${r.mode === "patch" ? "did not give the new text when applied" : "did not rebuild the inputs"}.</b>`
      : "";
    if (r.mode === "patch") {
      let a = L.patch;
      let b = J.patch;
      if (!a || !b) return;
      same.innerHTML =
        a.body === b.body
          ? `<b>Same hunks.</b> Both patches have ${plural(a.hunks, "hunk", "hunks")}, with ${plural(a.del, "line", "lines")} removed and ${plural(a.ins, "line", "lines")} added. Only the file headers differ.${warn}`
          : `<b>The hunks differ.</b> ${pkg("@lukeed/diff")} removes ${nf.format(a.del)} and adds ${nf.format(a.ins)} lines in ${plural(a.hunks, "hunk", "hunks")}. ${pkg("diff")} removes ${nf.format(b.del)} and adds ${nf.format(b.ins)} in ${plural(b.hunks, "hunk", "hunks")}.${warn}`;
      return;
    }
    let sa = L.summary;
    let sb = J.summary;
    if (!sa || !sb || !Array.isArray(L.out) || !Array.isArray(J.out)) return;
    let unit = r.mode === "lines" ? "lines" : "chars";
    let one = unit.slice(0, -1);
    let a = merge(L.out);
    let b = merge(J.out);
    let equal =
      a.length === b.length &&
      a.every((t, i) => t[0] === b[i]![0] && t[1] === b[i]![1]);
    let ua = sa.del + sa.ins;
    let ub = sb.del + sb.ins;
    if (equal) {
      same.innerHTML = `<b>Same edits.</b> Both mark ${plural(ua, one, unit)} as changed, in ${plural(sa.changes, "place", "places")}.${warn}`;
    } else if (ua === ub) {
      same.innerHTML = `<b>Same size, different places.</b> Both mark ${plural(ua, one, unit)} as changed, but not in the same places.${warn}`;
    } else {
      let pct = Math.round((Math.abs(ua - ub) / Math.max(ua, ub)) * 100);
      same.innerHTML = `<b>The edits differ.</b> ${pkg("@lukeed/diff")} marks ${plural(ua, one, unit)} as changed and ${pkg("diff")} marks ${nf.format(ub)}. ${pkg(ua < ub ? "@lukeed/diff" : "diff")} marks ${pct ? pct + "%" : "slightly"} fewer.${warn}`;
    }
  };

  let show = (r: Run, id: Lib) => {
    let s = r[id];
    let c = col(id);
    c.root.classList.remove("stale");
    if (typeof s.out === "string") {
      let p = (s.patch = inspect(s.out));
      s.ok = apply(r.a, s.out) === r.b;
      c.stat("changes").textContent = nf.format(p.hunks);
      c.stat("units").innerHTML =
        `<span class="m">−${nf.format(p.del)}</span> <span class="p">+${nf.format(p.ins)}</span> <small>lines</small>`;
      c.stat("check").innerHTML = s.ok
        ? '<span class="ok">✓</span> gives new'
        : '<span class="bad">✗</span> does not';
      return unified(c.out, s.out);
    }
    if (!s.out) return;
    let unit: "lines" | "chars" = r.mode === "lines" ? "lines" : "chars";
    let sum = (s.summary = summarize(s.out, unit));
    s.ok = sum.a === r.a && sum.b === r.b;
    c.stat("changes").textContent = nf.format(sum.changes);
    c.stat("units").innerHTML =
      `<span class="m">−${nf.format(sum.del)}</span> <span class="p">+${nf.format(sum.ins)}</span> <small>${unit}</small>`;
    c.stat("check").innerHTML = s.ok
      ? '<span class="ok">✓</span> old and new'
      : `<span class="bad">✗</span> ${sum.a !== r.a ? "old" : "new"} differs`;
    if (!s.out.length)
      c.out.replaceChildren(el("p", "empty", "Old and new are the same."));
    else if (r.mode === "lines") rows(c.out, s.out);
    else flow(c.out, s.out);
  };

  let receive = (r: Run, msg: Message) => {
    if (msg.type === "done") {
      r.done = true;
      for (let id of ["lukeed", "jsdiff"] as const) {
        let median = r[id].median;
        if (median != null) col(id).stat("time").textContent = duration(median);
      }
    } else {
      let s = r[msg.id];
      let c = col(msg.id);
      if (msg.type === "result") {
        s.out = msg.out;
        s.first = msg.first;
        show(r, msg.id);
      } else if (msg.type === "progress") {
        s.median = msg.median;
        c.stat("time").innerHTML =
          `${duration(msg.median)} <small>${msg.count} of ${msg.of}</small>`;
      } else if (msg.type === "slow") {
        s.slow = true;
        c.stat("time").innerHTML =
          `${duration(msg.first)} <small>one call</small>`;
      } else if (msg.type === "timeout") {
        s.timeout = msg.limit;
        c.root.classList.remove("stale");
        c.stat("time").textContent = `over ${msg.limit / 1000} s`;
        for (let k of ["changes", "units", "check"])
          c.stat(k).textContent = "–";
        c.out.replaceChildren(
          el(
            "p",
            "msg bad",
            `No result within ${msg.limit / 1000} s, so diff stopped.`,
          ),
        );
      } else {
        s.error = msg.message;
        c.root.classList.remove("stale");
        for (let k of ["time", "changes", "units", "check"])
          c.stat(k).textContent = "–";
        c.out.replaceChildren(el("p", "msg bad", `It threw: ${msg.message}`));
      }
    }
    score(r);
    compare(r);
    if (!r.done) return;
    let big = $("[data-big]").textContent ?? "";
    $("[data-announce]").textContent =
      `${big === "≈" ? "" : big + " "}${$("[data-line]").textContent} ${$("[data-same]").textContent}`;
  };

  let start = () => {
    clearTimeout(timer);
    worker?.terminate();
    let a = old.value;
    let b = neu.value;
    $("[data-size=old]").textContent = size(a);
    $("[data-size=new]").textContent = size(b);
    let run: Run = { mode, a, b, done: false, lukeed: {}, jsdiff: {} };
    current = run;
    reset();
    worker = new Worker(src, { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Message>) =>
      current === run && receive(run, data);
    worker.onerror = (event) => {
      if (current !== run) return;
      event.preventDefault();
      $("[data-big]").textContent = "!";
      $("[data-line]").textContent =
        "The worker could not start. Reload the page to try again.";
    };
    let job: Job = { mode, a, b, minimal: minimal && !!CALLS[mode].min };
    worker.postMessage(job);
  };

  let load = (name: string) => {
    let preset = PRESETS[name];
    if (!preset) return;
    let { a, b } = preset();
    old.value = a;
    neu.value = b;
    fit();
    for (let btn of $$("[data-preset]"))
      btn.setAttribute("aria-pressed", String(btn.dataset.preset === name));
    start();
  };

  let sync = () => {
    for (let btn of $$("[data-mode]")) {
      let on = btn.dataset.mode === mode;
      btn.setAttribute("aria-checked", String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    $("[data-opt]").classList.toggle("off", !CALLS[mode].min);
    check.disabled = !CALLS[mode].min;
  };

  let pickMode = (next: string | undefined) => {
    let found = MODES.find((m) => m === next);
    if (!found || found === mode) return;
    mode = found;
    sync();
    start();
  };

  let click = (event: Event) => {
    let target = event.target instanceof Element ? event.target : null;
    let btn = target?.closest<HTMLElement>("[data-mode], [data-preset]");
    if (btn?.dataset.mode) return pickMode(btn.dataset.mode);
    if (btn?.dataset.preset) load(btn.dataset.preset);
  };

  let keys = (event: KeyboardEvent) => {
    let target = event.target instanceof HTMLElement ? event.target : null;
    if (
      !target?.dataset.mode ||
      (event.key !== "ArrowRight" && event.key !== "ArrowLeft")
    )
      return;
    let at = MODES.indexOf(mode);
    let next =
      MODES[
        (at + (event.key === "ArrowRight" ? 1 : MODES.length - 1)) %
          MODES.length
      ];
    pickMode(next);
    $(`[data-mode="${next}"]`).focus();
  };

  let typed = () => {
    for (let btn of $$("[data-preset]"))
      btn.setAttribute("aria-pressed", "false");
    clearTimeout(timer);
    timer = setTimeout(start, 280);
  };

  let toggle = () => {
    minimal = check.checked;
    start();
  };

  root.addEventListener("click", click);
  root.addEventListener("keydown", keys);
  old.addEventListener("input", typed);
  neu.addEventListener("input", typed);
  check.addEventListener("change", toggle);
  addEventListener("resize", cells);

  let params = new URLSearchParams(location.search);
  mode = MODES.find((m) => m === params.get("mode")) ?? "words";
  minimal = check.checked = params.has("minimal");
  sync();
  let example = params.get("example") ?? "";
  load(PRESETS[example] ? example : "code");

  return {
    dispose() {
      clearTimeout(timer);
      worker?.terminate();
      current = undefined;
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", keys);
      removeEventListener("resize", cells);
    },
  };
}
