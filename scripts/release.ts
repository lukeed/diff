/**
 * Bump the version, push the release, and draft its notes on GitHub. CI
 * publishes to npm when it gets the tag.
 *
 * @example
 *   ```sh
 *   bun run release minor --dryrun
 *   bun run release minor
 *   ```
 */

import { parseArgs } from "node:util";
import { $ } from "bun";
import { version } from "bump";

import * as notes from "./notes";

const REPO = "https://github.com/lukeed/diff";

let { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: "boolean", short: "A" },
    dryrun: { type: "boolean", short: "D" },
    preid: { type: "string" },
  },
});

let [input] = positionals;
if (!input || positionals.length > 1) {
  console.error(
    "Usage: bun run release <type | version> [--all] [--dryrun] [--preid <id>]",
  );
  process.exit(1);
}

if (!values.dryrun) {
  let branch = (await $`git branch --show-current`.text()).trim();
  if (branch !== "main")
    throw new Error(`Release from "main", not "${branch}"`);

  await $`git fetch --quiet origin main`;
  let behind = (await $`git rev-list --count HEAD..origin/main`.text()).trim();
  if (behind !== "0")
    throw new Error(`"main" is ${behind} commits behind origin`);

  await $`gh auth status`.quiet();
}

let result = await version(input, {
  ...values,
  log: (line, kind) =>
    kind === "warn" ? console.error(line) : console.log(line),
});

let [unit] = result.units;
if (!unit) process.exit(0);

let { tag } = unit;
let previous = `v${unit.from}`;
let hasPrevious =
  (
    await $`git rev-parse --quiet --verify refs/tags/${previous}`
      .nothrow()
      .quiet()
  ).exitCode === 0;

let range = hasPrevious ? `${previous}..HEAD` : "HEAD";
let log =
  await $`git log --no-merges --format=%h%x00%s%x00%b%x1e ${range}`.text();

let text = notes.render({
  repo: REPO,
  from: hasPrevious ? previous : undefined,
  to: tag,
  commits: log
    .split("\x1e")
    .map((entry) => entry.trim().split("\0"))
    .flatMap(([hash, subject, body = ""]) =>
      hash && subject ? { hash, subject, body } : [],
    ),
});

console.log(`\n${text}`);
if (values.dryrun) process.exit(0);

if (!confirm(`Push ${tag} and draft these notes?`)) {
  console.log(
    `Not pushed. To push it later:\n  git push --atomic origin main ${tag}`,
  );
  process.exit(0);
}

await $`git push --atomic origin main ${tag}`;

let flags = tag.includes("-") ? ["--prerelease"] : [];
await $`gh release create ${tag} --draft --verify-tag --title ${tag} --notes-file - ${flags} < ${new Response(text)}`;
