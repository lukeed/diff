import { deepStrictEqual } from "node:assert";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { bench, do_not_optimize, run, summary } from "mitata";

import { cases } from "../fixtures";
import type { Case } from "../fixtures";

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
let inputs = await cases();

function compare(name: string, input: Case, call: (build: Build) => unknown) {
  // Even a valid edit script can be a different one. Check the exact tuples or patch.
  deepStrictEqual(call(after), call(before), `${name}: ${input.name}`);
  summary(() => {
    for (let [label, build] of [
      ["before", before],
      ["after", after],
    ] as const) {
      bench(`${name}: ${input.name} (${label})`, () =>
        do_not_optimize(call(build)),
      );
    }
  });
}

for (let kind of ["chars", "words", "lines"] as const) {
  for (let c of inputs[kind]) {
    compare(kind, c, (build) => build[kind](c.a, c.b));
    if (kind === "lines") compare("file", c, (build) => build.file(c.a, c.b));
    else
      compare(`${kind} (minimal)`, c, (build) =>
        build[kind](c.a, c.b, { minimal: true }),
      );
  }
}

let checker = inputs.lines[4]!;
let a = checker.a;
let mid = a.indexOf("return ", a.length >> 1);
if (mid === -1) throw new Error("Missing checker.ts insertion point");
mid += 6;
let local = {
  name: "checker.ts, one insertion",
  a,
  b: a.slice(0, mid) + "X" + a.slice(mid),
};
for (let kind of ["chars", "words", "lines", "file"] as const) {
  compare(kind, local, (build) => build[kind](local.a, local.b));
}
for (let c of [local, checker, inputs.lines[5]!]) {
  let text = before.create(c.a, c.b);
  compare("create", c, (build) => build.create(c.a, c.b));
  compare("parse", c, (build) => build.parse(text));
  compare("apply", c, (build) => build.apply(c.a, text));
}

await run();
