import * as arrays from "../../bench/arrays";
import * as diff from "../../src/index";

import { edit, lines, rng } from "./rng";

type Kind = (typeof KINDS)[number];
type Run = () => unknown;
type Pair = [ours: Run, theirs: Run];
type Lane = {
  root: HTMLElement;
  who: HTMLElement;
  px: HTMLElement[];
  fn: HTMLElement[];
  share: number;
};

const GLYPHS: Record<string, string[]> = {
  "0": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ".": ["..", "..", "..", "..", "..", "##", "##"],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  "×": [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
};

// How far each row of a band runs ahead of or behind its length, in pixels of the drawing.
const STEPS = [1, -2, 0, 3, -1, 2, -3, 1, -1, 2, 0, -2];
const KINDS = ["chars", "words", "lines", "arrays"] as const;

/**
 * Text drawn in 5×7 pixel glyphs, as an SVG that takes the text color.
 *
 * @example
 *   pixels("17.7×", 6);
 */
function pixels(text: string, cell: number): string {
  let x = 0;
  let d = "";
  for (let ch of text) {
    let rows = GLYPHS[ch];
    if (!rows) continue;
    let w = rows[0]!.length;
    rows.forEach((row, r) => {
      for (let c = 0; c < w; c++)
        if (row[c] === "#") d += `M${x + c} ${r}h1v1h-1z`;
    });
    x += w + 1;
  }
  let w = Math.max(x - 1, 1);
  return `<svg viewBox="0 0 ${w} 7" width="${w * cell}" height="${7 * cell}" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
}

function ops(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e5) return Math.round(n / 1e3) + "K";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  if (n >= 10) return String(Math.round(n));
  return n.toFixed(2);
}

const times = (r: number) => (r >= 100 ? Math.round(r) : r.toFixed(1)) + "×";

const WORDS =
  "it is a truth universally acknowledged that single man in possession of good fortune must be want wife however little known the feelings or views such may on his first entering neighbourhood this so well fixed minds surrounding families he considered rightful property some one other their daughters my dear said lady to him day have you heard netherfield park let at last replied had not but returned she for long has just been here and told me all about".split(
    " ",
  );

function prose(bytes: number, seed: number): string {
  let rand = rng(seed);
  let out = "";
  while (out.length < bytes) {
    let n = 6 + Math.floor(rand() * 12);
    let words: string[] = [];
    for (let i = 0; i < n; i++)
      words.push(WORDS[Math.floor(rand() * WORDS.length)]!);
    words[0] = words[0]![0]!.toUpperCase() + words[0]!.slice(1);
    out += words.join(" ") + (rand() < 0.2 ? ", " : ". ");
    if (rand() < 0.08) out += "\n\n";
  }
  return out.slice(0, bytes);
}

const IDS =
  "node type symbol flags links target source signature checker result declaration members index kind parent text expr".split(
    " ",
  );
const FNS =
  "getTypeOfSymbol resolveName checkExpression getSignaturesOfType isTypeAssignableTo getApparentType createDiagnostic getNodeLinks".split(
    " ",
  );
const FLAGS = "Object Union Intersection Literal Any Unknown Never Index".split(
  " ",
);

function code(count: number, seed: number): string {
  let rand = rng(seed);
  let rows: string[] = [];
  let depth = 1;
  let pick = (list: string[]) => list[Math.floor(rand() * list.length)]!;
  for (let i = 0; i < count; i++) {
    let pad = "    ".repeat(depth);
    let k = rand();
    if (k < 0.12 && depth < 4) {
      rows.push(`${pad}if (${pick(IDS)}.flags & TypeFlags.${pick(FLAGS)}) {`);
      depth++;
    } else if (k < 0.22 && depth > 1) {
      depth--;
      rows.push("    ".repeat(depth) + "}");
    } else if (k < 0.5)
      rows.push(
        `${pad}const ${pick(IDS)}${i % 97} = ${pick(FNS)}(${pick(IDS)}, ${pick(IDS)});`,
      );
    else if (k < 0.65)
      rows.push(`${pad}return ${pick(FNS)}(${pick(IDS)}.${pick(IDS)});`);
    else if (k < 0.75)
      rows.push(`${pad}// ${pick(IDS)} ${pick(IDS)} ${pick(IDS)}`);
    else rows.push(`${pad}${pick(IDS)}.${pick(IDS)} = ${pick(IDS)}${i % 89};`);
  }
  return rows.join("\n") + "\n";
}

const PAIRS: Record<Kind, (js: typeof import("diff")) => Pair> = {
  chars(js) {
    let a = prose(1024, 2);
    let b = edit(a, 5, 2);
    return [() => diff.chars(a, b), () => js.diffChars(a, b)];
  },
  words(js) {
    let a = prose(1024, 5);
    let b = edit(a, 5, 5);
    return [() => diff.words(a, b), () => js.diffWordsWithSpace(a, b)];
  },
  lines(js) {
    let a = code(2000, 8);
    let b = lines(a, 30, 9);
    return [() => diff.lines(a, b), () => js.diffLines(a, b)];
  },
  arrays(js) {
    let { a, b } = arrays.sparse();
    return [() => diff.arrays(a, b), () => js.diffArrays(a, b)];
  },
};

const CALLS: Record<Kind, [ours: string, theirs: string]> = {
  chars: ["chars(a, b)", "diffChars(a, b)"],
  words: ["words(a, b)", "diffWordsWithSpace(a, b)"],
  lines: ["lines(a, b)", "diffLines(a, b)"],
  arrays: ["arrays(a, b)", "diffArrays(a, b)"],
};

function time(fn: Run, ms: number, max: number) {
  let n = 0;
  let start = performance.now();
  let spent = 0;
  do {
    fn();
    n++;
    spent = performance.now() - start;
  } while (spent < ms && n < max);
  return [n, spent] as const;
}

const frame = () => new Promise((r) => requestAnimationFrame(r));

/**
 * Wire up the home page race: show the recorded numbers per case, and race both
 * libraries in this tab on demand. Returns a disposer.
 *
 * @example
 *   let race = mount(document.querySelector("[data-race]"));
 *   race.dispose();
 */
export function mount(root: HTMLElement): { dispose(): void } {
  let recorded: Record<Kind, [number, number]> = JSON.parse(
    root.dataset.rec ?? "{}",
  );
  let labels: Record<Kind, string> = JSON.parse(root.dataset.labels ?? "{}");
  let tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-case]")];
  let label = root.querySelector<HTMLElement>("[data-label]")!;
  let src = root.querySelector<HTMLElement>("[data-src]")!;
  let source = src.textContent;
  let ratio = root.querySelector<HTMLElement>("[data-ratio]")!;
  let words = root.querySelector<HTMLElement>("[data-ratio-text]")!;
  let go = root.querySelector<HTMLButtonElement>("[data-go]")!;
  let small = matchMedia("(max-width: 560px)");
  let calm = matchMedia("(prefers-reduced-motion: reduce)");

  let lane = (name: "ours" | "theirs"): Lane => {
    let el = root.querySelector<HTMLElement>(`[data-lane="${name}"]`)!;
    let face = el.querySelector<HTMLElement>("[data-face]")!;
    // The filled band is a second copy in reverse, clipped to the band's shape.
    let over = face.cloneNode(true);
    if (over instanceof HTMLElement) {
      over.classList.add("over");
      over.setAttribute("aria-hidden", "true");
      el.append(over);
    }
    return {
      root: el,
      who: face.querySelector<HTMLElement>(".who")!,
      px: [...el.querySelectorAll<HTMLElement>("[data-px]")],
      fn: [...el.querySelectorAll<HTMLElement>("[data-fn]")],
      share: 0,
    };
  };
  let lanes = { ours: lane("ours"), theirs: lane("theirs") };

  let results: Partial<Record<Kind, [number, number]>> = {};
  let pairs: Partial<Record<Kind, Pair>> = {};
  let current: Kind = "chars";
  let racing = false;
  let alive = true;
  let turn = 0;

  let draw = (lane: Lane) => {
    if (lane.share >= 1) {
      lane.root.style.setProperty("--shape", "inset(0)");
      return;
    }
    let { width, height, top, left } = lane.root.getBoundingClientRect();
    let label = lane.who.getBoundingClientRect();
    let cell = small.matches ? 8 : 16;
    let end = lane.share * width;
    let before = Math.floor((label.left - left) / cell - 0.5) * cell;
    let after = Math.ceil((label.right - left) / cell + 0.5) * cell;
    // A short band has a flat edge, so it stays clear of the name beside it.
    let jag = Math.max(0, Math.min(1, end / cell / 6 - 1));
    let points = ["0 0"];
    for (let row = 0; row * cell < height; row++) {
      let step = STEPS[row % STEPS.length]! * jag;
      let x = Math.max(1, Math.round(end / cell + step)) * cell;
      if (row * cell < label.bottom - top && (row + 1) * cell > label.top - top)
        x =
          end < (before + after) / 2 ? Math.min(x, before) : Math.max(x, after);
      points.push(`${x}px ${row * cell}px`, `${x}px ${(row + 1) * cell}px`);
    }
    points.push("0 100%");
    lane.root.style.setProperty("--shape", `polygon(${points.join()})`);
  };

  let paint = (lane: Lane, rate: number, share: number) => {
    let svg = pixels(ops(rate), small.matches ? 5 : 8);
    for (let el of lane.px) el.innerHTML = svg;
    lane.share = share;
    draw(lane);
  };

  // Run both bands from where they are to their new length.
  let slide = (ours: number, theirs: number) => {
    let id = ++turn;
    let from = [lanes.ours.share, lanes.theirs.share] as const;
    let start = performance.now();
    let step = () => {
      if (!alive || id !== turn) return;
      let t = calm.matches ? 1 : Math.min(1, (performance.now() - start) / 700);
      let ease = 1 - (1 - t) ** 4;
      lanes.ours.share = from[0] + (ours - from[0]) * ease;
      lanes.theirs.share = from[1] + (theirs - from[1]) * ease;
      draw(lanes.ours);
      draw(lanes.theirs);
      if (t < 1) requestAnimationFrame(step);
    };
    step();
  };

  let verdict = (ours: number, theirs: number) => {
    let faster = ours >= theirs;
    let r = faster ? ours / theirs : theirs / ours;
    ratio.innerHTML = pixels(times(r), small.matches ? 6 : 10);
    words.innerHTML = `${faster ? "faster" : "slower"} than <span class="pkg">diff</span>`;
  };

  let show = (kind: Kind) => {
    current = kind;
    for (let tab of tabs)
      tab.setAttribute("aria-selected", String(tab.dataset.case === kind));
    label.textContent = labels[kind] ?? "";
    for (let el of lanes.ours.fn) el.textContent = CALLS[kind][0];
    for (let el of lanes.theirs.fn) el.textContent = CALLS[kind][1];
    let live = results[kind];
    let [ours, theirs] = live ?? recorded[kind];
    paint(lanes.ours, ours, lanes.ours.share);
    paint(lanes.theirs, theirs, lanes.theirs.share);
    slide(1, theirs / ours);
    verdict(ours, theirs);
    src.textContent = live ? "Live in this tab" : source;
    go.textContent = live ? "Race again" : "Race in this tab";
  };

  let race = async () => {
    if (racing) return;
    racing = true;
    turn++;
    let kind = current;
    go.disabled = true;
    go.textContent = "Racing";
    for (let tab of tabs) tab.disabled = true;
    src.textContent = "Warming up";
    let js = await import("diff");
    let [ours, theirs] = (pairs[kind] ??= PAIRS[kind](js));
    await frame();

    for (let i = 0; i < 30; i++) {
      ours();
      theirs();
    }
    let [n, spent] = time(ours, 150, Infinity);
    let goal = (n / spent) * 1400;
    let place = 10 ** Math.max(0, Math.floor(Math.log10(goal)) - 1);
    let target = Math.max(10, Math.round(goal / place) * place);
    src.textContent = `Racing to ${target.toLocaleString("en-US")} diffs`;

    let us = { n: 0, t: 0 };
    let them = { n: 0, t: 0 };
    while (alive && us.n < target) {
      let [n1, t1] = time(ours, 8, target - us.n);
      us.n += n1;
      us.t += t1;
      let [n2, t2] = time(theirs, 8, Infinity);
      them.n += n2;
      them.t += t2;
      let rateUs = (us.n / us.t) * 1e3;
      let rateThem = (them.n / them.t) * 1e3;
      paint(lanes.ours, rateUs, us.n / target);
      paint(lanes.theirs, rateThem, them.n / target);
      verdict(rateUs, rateThem);
      await frame();
    }
    if (!alive) return;

    results[kind] = [(us.n / us.t) * 1e3, (them.n / them.t) * 1e3];
    racing = false;
    go.disabled = false;
    for (let tab of tabs) tab.disabled = false;
    show(kind);
  };

  let kind = (tab: HTMLElement | undefined) =>
    KINDS.find((k) => k === tab?.dataset.case);

  let click = (event: Event) => {
    let target = event.target instanceof Element ? event.target : null;
    let picked = kind(target?.closest<HTMLElement>("[data-case]") ?? undefined);
    if (picked && !racing) return show(picked);
    if (target?.closest("[data-go]")) race();
  };

  let keys = (event: KeyboardEvent) => {
    let at = tabs.findIndex((tab) => tab === event.target);
    if (at < 0 || racing) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    let next =
      tabs[
        (at + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length
      ];
    let picked = kind(next);
    if (!next || !picked) return;
    next.focus();
    show(picked);
  };

  let resize = () => !racing && show(current);
  let redraw = () => {
    draw(lanes.ours);
    draw(lanes.theirs);
  };
  let size = new ResizeObserver(redraw);

  root.addEventListener("click", click);
  root.addEventListener("keydown", keys);
  small.addEventListener("change", resize);
  size.observe(root);
  show("chars");

  return {
    dispose() {
      alive = false;
      size.disconnect();
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", keys);
      small.removeEventListener("change", resize);
    },
  };
}
