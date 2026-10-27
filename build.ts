import { $ } from "bun";

await $`rm -rf dist`;
await $`bun build src/index.ts src/patch.ts --outdir dist --splitting`;
await $`tsc -p tsconfig.build.json`;
