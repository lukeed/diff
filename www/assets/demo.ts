import * as diff from "../../src/index";

import type { Change } from "../../src/index";

type Mode = "chars" | "words" | "lines" | "file";

const MODES: Mode[] = ["chars", "words", "lines", "file"];

const SAMPLES: Record<Mode, [old: string, neu: string]> = {
  chars: ["kitten", "sitting"],
  words: ["the quick fox", "the slow fox"],
  lines: ["a\\nb\\nc\\n", "a\\nx\\nc\\n"],
  file: ["a\\nfoo bar\\nc\\n", "a\\nfoo baz\\nc\\n"],
};

function el(tag: string, cls: string, text: string): HTMLElement {
  let node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

/** The result as marked text. A line break shows as `↵`, then breaks. */
function marked(list: Change[]): Node[] {
  return list.flatMap(([op, text]) =>
    text.split(/(?<=\n)/).flatMap((piece) => {
      let nl = piece.endsWith("\n");
      let tag = op < 0 ? "del" : op > 0 ? "ins" : "span";
      let node = el(tag, "", nl ? piece.slice(0, -1) : piece);
      if (nl) node.append(el("i", "", "↵"));
      return nl ? [node, document.createElement("br")] : [node];
    }),
  );
}

function tuples(list: Change[]): Node[] {
  return list.map(([op, text]) =>
    el(
      "li",
      op < 0 ? "del" : op > 0 ? "ins" : "",
      `[${op}, ${JSON.stringify(text)}]`,
    ),
  );
}

/**
 * Wire up the editable call on the home page. Each key runs the library again.
 * Returns a disposer.
 *
 * @example
 *   let demo = mount(document.querySelector("[data-demo]"));
 *   demo.dispose();
 */
export function mount(root: HTMLElement): { dispose(): void } {
  let old = root.querySelector<HTMLInputElement>("[data-old]")!;
  let neu = root.querySelector<HTMLInputElement>("[data-new]")!;
  let name = root.querySelector<HTMLElement>("[data-name]")!;
  let out = root.querySelector<HTMLElement>("[data-marked]")!;
  let list = root.querySelector<HTMLElement>("[data-tuples]")!;
  let mode: Mode = "chars";

  let run = () => {
    // The inputs hold what goes between the quotes, so `\n` is typed as two characters.
    let read = (input: HTMLInputElement) => input.value.replace(/\\n/g, "\n");
    for (let input of [old, neu])
      input.style.setProperty("--n", String(Math.max(2, input.value.length)));
    let changes = diff[mode](read(old), read(neu));
    out.replaceChildren(...marked(changes));
    list.replaceChildren(...tuples(changes));
  };

  let pick = (next: string | undefined) => {
    let found = MODES.find((m) => m === next);
    if (!found) return;
    mode = found;
    [old.value, neu.value] = SAMPLES[mode];
    name.textContent = mode;
    for (let btn of root.querySelectorAll<HTMLElement>("[data-mode]")) {
      btn.setAttribute("aria-checked", String(btn.dataset.mode === mode));
      btn.tabIndex = btn.dataset.mode === mode ? 0 : -1;
    }
    for (let note of root.querySelectorAll<HTMLElement>("[data-about]"))
      note.hidden = note.dataset.about !== mode;
    run();
  };

  let click = (event: Event) => {
    let target = event.target instanceof Element ? event.target : null;
    pick(target?.closest<HTMLElement>("[data-mode]")?.dataset.mode);
  };

  let keys = (event: KeyboardEvent) => {
    let target = event.target instanceof HTMLElement ? event.target : null;
    if (!target?.dataset.mode) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    let by = event.key === "ArrowRight" ? 1 : MODES.length - 1;
    let next = MODES[(MODES.indexOf(mode) + by) % MODES.length];
    pick(next);
    root.querySelector<HTMLElement>(`[data-mode="${next}"]`)?.focus();
  };

  root.addEventListener("click", click);
  root.addEventListener("keydown", keys);
  root.addEventListener("input", run);
  pick("chars");

  return {
    dispose() {
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", keys);
      root.removeEventListener("input", run);
    },
  };
}
