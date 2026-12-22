import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

import pkg from "../src/package.json" with { type: "json" };

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "npm");

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);

await $`bun build src/index.ts src/patch.ts --outdir ${OUT} --splitting`.cwd(
  ROOT,
);
await $`bunx tsc -p scripts/tsconfig.build.json`.cwd(ROOT);

let manifest = {
  name: pkg.name,
  version: pkg.version,
  description: "Fast text diffs & patches for chars, words, lines, and files",
  repository: "lukeed/diff",
  homepage: "https://diff.lukeed.com",
  license: "MIT",
  author: {
    name: "Luke Edwards",
    email: "luke.edwards05@gmail.com",
    url: "https://lukeed.com",
  },
  type: "module",
  sideEffects: pkg.sideEffects,
  types: "./index.d.ts",
  exports: {
    ".": {
      types: "./index.d.ts",
      default: "./index.js",
    },
    "./patch": {
      types: "./patch.d.ts",
      default: "./patch.js",
    },
    "./package.json": "./package.json",
  },
  keywords: ["diff", "text", "myers", "lcs", "patch"],
};

await writeFile(
  join(OUT, "package.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
for (let file of ["license", "readme.md"])
  await copyFile(join(ROOT, file), join(OUT, file));
