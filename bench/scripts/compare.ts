import { deepStrictEqual } from "node:assert";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { bench, do_not_optimize, run, summary } from "mitata";

import * as fixtures from "../fixtures";

// Use the same built entry points a consumer would load, without changing the checkout.
async function load(dir: string) {
  let entry = (name: string) => pathToFileURL(resolve(dir, name)).href;
  let diff: typeof import("../../src") = await import(entry("index.js"));
  let patch: typeof import("../../src/patch") = await import(entry("patch.js"));
  return { ...diff, ...patch };
}

type Build = Awaited<ReturnType<typeof load>>;

let [dir] = process.argv.slice(2);
if (!dir)
  throw new Error("Pass the absolute path to the previous build directory");
let before = await load(dir);
let after = await load(resolve(import.meta.dirname, "../../npm"));
let inputs = await fixtures.cases();

function compare(name: string, call: (build: Build) => unknown) {
  // Even a valid edit script can be a different one. Check the exact tuples or patch.
  deepStrictEqual(call(after), call(before), name);
  summary(() => {
    for (let [label, build] of [
      ["before", before],
      ["after", after],
    ] as const) {
      bench(`${name} (${label})`, () => do_not_optimize(call(build)));
    }
  });
}

for (let kind of ["chars", "words", "lines"] as const) {
  for (let c of inputs[kind]) {
    compare(`${kind}: ${c.name}`, (build) => build[kind](c.a, c.b));
    if (kind === "lines")
      compare(`file: ${c.name}`, (build) => build.file(c.a, c.b));
    else
      compare(`${kind} (minimal): ${c.name}`, (build) =>
        build[kind](c.a, c.b, { minimal: true }),
      );
  }
}

let prose = inputs.chars.at(-1)!;
let short = {
  name: "64B unrelated",
  a: prose.a.slice(0, 64),
  b: prose.b.slice(0, 64),
};
compare(`chars: ${short.name}`, (build) => build.chars(short.a, short.b));
let longer = { a: prose.a + "x", b: prose.b + "y" };
compare("chars (minimal): 2049 units unrelated", (build) =>
  build.chars(longer.a, longer.b, { minimal: true }),
);
let emoji = { a: "😀".repeat(256), b: "😁".repeat(256) };
compare("chars (minimal): 256 emoji replaced", (build) =>
  build.chars(emoji.a, emoji.b, { minimal: true }),
);
let middle = "abc ".repeat(8192);
let ends = { a: "😀" + middle + "😀", b: "😁" + middle + "😁" };
compare("chars: emoji around repeated text", (build) =>
  build.chars(ends.a, ends.b),
);

if (typeof before.arrays === "function") {
  let ids = Array.from({ length: 100_000 }, (_, i) => i);
  let sparse = ids.slice();
  sparse[0] = -1;
  sparse[sparse.length - 1] = -2;
  compare("arrays: 100K items, 2 edits", (build) => build.arrays(ids, sparse));
  let items = ids.slice(0, 10_000);
  let dense = items.map((i) => (i % 2 ? -i : i));
  compare("arrays: 10K items, 5K edits", (build) => build.arrays(items, dense));
  let ones = new Array<number>(40_000).fill(1);
  let left = [0, ...ones, 0];
  let right = [2, ...ones, 2];
  compare("arrays: edits around repeated items", (build) =>
    build.arrays(left, right),
  );
}

let checker = inputs.lines[4]!;
let local = fixtures.insertion(checker);
for (let kind of ["chars", "words", "lines", "file"] as const) {
  compare(`${kind}: ${local.name}`, (build) => build[kind](local.a, local.b));
}
for (let c of [local, checker, inputs.lines[5]!]) {
  let text = before.create(c.a, c.b);
  compare(`create: ${c.name}`, (build) => build.create(c.a, c.b));
  compare(`parse: ${c.name}`, (build) => build.parse(text));
  compare(`apply: ${c.name}`, (build) => build.apply(c.a, text));
}

let repeated = "a\n".repeat(256);
let block = repeated.repeat(64);
let a = "x\n" + block + "x\n";
let b = "y\n" + block + "y\n";
for (let kind of ["words", "lines"] as const) {
  compare(`${kind}: edits around repeated lines`, (build) => build[kind](a, b));
}

let patch = before.create(repeated + "x\n", "y\n");
let missing = repeated.repeat(8);
let moved = missing + "x\n";
compare("apply: moved hunk on repeated lines", (build) =>
  build.apply(moved, patch),
);
compare("apply: missing hunk on repeated lines", (build) =>
  build.apply(missing, patch),
);

await run();
