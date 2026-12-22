import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import * as registry from "../libs";

const OUT = join(process.cwd(), "out", "size");

const EXTRA = [
  {
    name: "@lukeed/diff: chars only",
    entry: `export { chars } from "@lukeed/diff";`,
  },
  {
    name: "@lukeed/diff: lines only",
    entry: `export { lines } from "@lukeed/diff";`,
  },
  {
    name: "@lukeed/diff: arrays only",
    entry: `export { arrays } from "@lukeed/diff";`,
  },
  {
    name: "diff: arrays only",
    entry: `export { diffArrays } from "diff";`,
  },
];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

let seen = new Set<string>();
let entries = (await registry.libs())
  .map((lib) => ({ name: lib.name.replace(/ \(.*\)$/, ""), entry: lib.entry }))
  .filter((lib) => lib.entry && !seen.has(lib.name) && seen.add(lib.name));

console.log("| library | import | min | min+gz |");
console.log("| --- | --- | ---: | ---: |");

for (let [i, { name, entry }] of [...entries, ...EXTRA].entries()) {
  let file = join(OUT, `entry-${i}.ts`);
  await writeFile(file, entry);
  let out = await Bun.build({
    entrypoints: [file],
    minify: true,
    target: "browser",
  });
  if (!out.success)
    throw new AggregateError(out.logs, `Failed to bundle ${name}`);
  let bytes = 0,
    gzip = 0,
    assets: string[] = [];
  for (let artifact of out.outputs) {
    let data = new Uint8Array(await artifact.arrayBuffer());
    if (artifact.kind !== "entry-point") {
      assets.push(
        `+ ${(data.length / 1024).toFixed(1)}KB ${artifact.path.split(".").pop()}`,
      );
      continue;
    }
    bytes += data.length;
    gzip += Bun.gzipSync(data).length;
  }
  let extra = assets.length ? ` (${assets.join(", ")})` : "";
  console.log(
    `| ${name} | \`${entry}\` | ${(bytes / 1024).toFixed(1)}KB${extra} | ${(gzip / 1024).toFixed(1)}KB |`,
  );
}
