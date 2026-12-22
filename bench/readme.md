# Benchmarks

The [results](#results) cover characters, words, lines and [arrays](#array-comparison). Each table shows throughput, allocation or edit cost. [results.md](results.md) has per-call times for `@lukeed/diff` alone, including the patch API.

Linux x64 VM, AMD EPYC 9V45, 8 vCPUs, 32 GB. Bun 1.5.0 and Node v26.15.1. [mitata](https://github.com/evanwashere/mitata) 1.0.34. The cross-library tables use each library’s defaults unless labeled otherwise.

```sh
bun bench verify  # check every library's output, write results/verify.json
bun bench build   # bundle scripts/run.ts for node
bun bench run     # mitata in bun, then node
bun bench memory  # bytes allocated per call, in node
bun bench report  # print these tables from results/
bun bench size    # bundle sizes
bun bench calls   # time each call of @lukeed/diff, write results.md
bun bench all     # verify, build, run, memory, report
```

To run just the array cases, use `BENCH_KIND=arrays bun bench all`. It skips the text fixtures and writes to `results/arrays/`. Use `BENCH_KIND=arrays bun bench report` to print those tables again. On the same machine and runtime versions, `BENCH_KIND=arrays bun bench calls` updates the array rows in [results.md](results.md#arrays) and keeps the other measurements.

`bench/` is its own workspace. The competitor libraries are its dev dependencies, so the root workspace stays free of them. Runnable entry points live in `scripts/`. Shared modules (`fixtures.ts`, `libs.ts`) stay at the top.

## Comparing two builds

`bun bench compare` checks that the builds return identical results before timing them with mitata. It covers both `minimal` settings, `file`, and one localized edit in `checker.ts` with all four text diff methods. It also checks unrelated text at 2,048 and 2,049 UTF-16 units, emoji, all seven array cases and changes at both ends of repeated sequences.

The patch cases cover creation, parsing and application, including moved and missing hunks on repeated lines. Both builds parse and apply the same prebuilt patch. This comparison doesn't need the other libraries or overwrite `results/`.

From the project root, with dependencies installed, set `revision` to any compatible commit or tag and run:

```sh
before=$(mktemp -d)
git archive "$revision" src package.json | tar -x -C "$before"
(cd "$before" && bun build src/index.ts src/patch.ts --outdir dist --splitting)
bun run build
bun bench compare "$before/dist"
(cd bench && node out/compare.js "$before/dist")
```

For small differences, repeat the run and check both engines. This command reports in-process mitata averages. The [per-call results](results.md) use isolated processes and medians. The cross-library results below come from `bun bench all`. We ran the array cases separately on the same machine with the same runtime versions.

## Method

- **Text inputs** come from a Project Gutenberg book with seeded random edits and TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. See [fixtures.ts](fixtures.ts). When a library needs an array of tokens, the call includes the time and memory to split the text. The word splitter in [libs.ts](libs.ts) groups whitespace including line breaks. `@lukeed/diff` keeps line breaks separate.
- **Array inputs** are ready before timing starts. Each edit replaces one item. The edits are evenly spaced from the first item to the last. The 10K cases with 50 edits change the same positions in all three types. Unchanged objects share a reference. Each replacement has the same fields as the old object and a new reference. See [arrays.ts](arrays.ts).
- **Array results** include the items kept, removed and added. We use `diffArrays` for `diff` and `Bun.diff.arrays` for Bun. If a library returns indices, the measured call includes slicing the items out of the inputs. For `myers-diff` and `difflib`, it also includes assigning an ID to each distinct object reference. Both use object keys that would otherwise treat different objects as equal.
- **Checks** run once per library and case in a child process with a 20s limit. [verify.ts](scripts/verify.ts) checks that text edits turn `a` into `b` where the library gives an exact script. For arrays it checks every item against both inputs, including object identity. Edit cost counts UTF-16 units or array items removed and added. One replacement costs two items.
- **Memory** is measured by `scripts/memory.ts` in a separate Node process per library and case. It uses `--expose-gc` and 256MB semi-space settings to reduce the chance of GC during measurement. After a warm-up, it records `heapUsed + arrayBuffers` before and after one call, takes the median of 7 calls, and subtracts the cost of measuring an empty call. This estimates warm allocation including typed arrays and the result. It doesn't measure peak or retained memory. Bun has no matching counter.
- **Timing** skips a library on a case if one call takes over 1s, times out, throws or fails verification. Every case is warmed up before mitata runs. The three `diff-match-patch` libraries also limit their search to 1s by default. When they reach that limit, edit cost can vary with machine load.
- **`diff`:** `diffWords` takes whitespace in unchanged text from the new string, so it is not an exact a→b script. `diffWordsWithSpace` is exact, and it is listed apart.
- **`Bun.diff` †:** it is built into Bun 1.5+ and written in native code, so it only has Bun results. It has no bundle size and no memory row, because the memory runs use Node.
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend failed on the cases above 100 lines in this run.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `@lukeed/diff`: above 1× is faster, below 1× is slower. `@lukeed/diff` appears with its defaults, with `minimal`, and as `file()`.

## Array comparison

On 10K integers with 50 replacements, `@lukeed/diff` ran **6×** as fast as `diffArrays` on Bun and **8.2×** as fast on Node.

| Library                  | Bun ops/sec | Node ops/sec | Node allocation |
| ------------------------ | ----------: | -----------: | --------------: |
| **@lukeed/diff**         |  **11,647** |   **16,274** |      **100 KB** |
| @lukeed/diff (`minimal`) |      11,395 |       16,472 |          100 KB |
| diff (`diffArrays`)      |       1,949 |        1,992 |          808 KB |
| Bun.diff.arrays†         |       2,075 |            – |               – |

Across all seven array cases, 67 of 70 checks finished within 20s. All 67 returned the expected items. `fast-array-diff` and `myers-diff` timed out on 10K integers with 5K edits. `myers-diff` also timed out on 100K integers with two edits. See [per-call times](results.md#arrays) for both `minimal` settings.

## Size

| library                   | import                                                                                |    min | min+gz |
| ------------------------- | ------------------------------------------------------------------------------------- | -----: | -----: |
| @lukeed/diff              | `export { chars, words, lines } from "@lukeed/diff";`                                 | 15.0KB |  6.2KB |
| diff                      | `export { diffChars, diffWords, diffLines } from "diff";`                             |  7.2KB |  2.7KB |
| fast-diff                 | `export { default } from "fast-diff";`                                                |  8.4KB |  3.3KB |
| diff-match-patch          | `export { default } from "diff-match-patch";`                                         | 19.9KB |  6.5KB |
| @sanity/diff-match-patch  | `export { makeDiff } from "@sanity/diff-match-patch";`                                |  8.8KB |  3.5KB |
| diff-match-patch-es       | `export { diffMain, diffLinesToChars, diffCharsToLines } from "diff-match-patch-es";` |  7.5KB |  2.9KB |
| fast-myers-diff           | `export { calcSlices } from "fast-myers-diff";`                                       |  4.1KB |  1.8KB |
| @jest/diff-sequences      | `export { default } from "@jest/diff-sequences";`                                     |  5.1KB |  2.1KB |
| fast-array-diff           | `export { getPatch } from "fast-array-diff";`                                         |  3.9KB |  1.6KB |
| myers-diff                | `export { diff } from "myers-diff";`                                                  |  5.2KB |  2.2KB |
| mdiff                     | `export { Diff } from "mdiff";`                                                       |  2.6KB |  1.2KB |
| @jsonjoy.com/diff         | `export { str, word, line } from "@jsonjoy.com/diff";`                                | 48.9KB | 17.7KB |
| difflib                   | `export { SequenceMatcher } from "difflib";`                                          | 91.9KB | 29.0KB |
| @vscode/diff              | `export { createDiffComputer } from "@vscode/diff";`                                  | 38.9KB | 11.5KB |
| @lukeed/diff: chars only  | `export { chars } from "@lukeed/diff";`                                               | 11.4KB |  4.8KB |
| @lukeed/diff: lines only  | `export { lines } from "@lukeed/diff";`                                               |  9.4KB |  4.1KB |
| @lukeed/diff: arrays only | `export { arrays } from "@lukeed/diff";`                                              |  6.7KB |  3.1KB |
| diff: arrays only         | `export { diffArrays } from "diff";`                                                  |  2.9KB |  1.2KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.

### chars: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |    64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | -------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **11.00M** |      **252K** |      **23.5K** |        **3.8K** |          **109** |      **2.6K** |
| @lukeed/diff (minimal)   | 10.71M (0.97×) |  251K (1.00×) |  23.0K (0.98×) |    3.7K (0.98×) |     6.72 (0.06×) |  2.6K (1.00×) |
| diff                     |   363K (0.03×) | 12.5K (0.05×) |    923 (0.04×) |      90 (0.02×) |          skipped |  3.22 (0.00×) |
| Bun.diff †               |  2.89M (0.26×) |  163K (0.65×) |   9.5K (0.40×) |     631 (0.17×) |      239 (2.19×) |  5.5K (2.13×) |
| fast-diff                |  1.80M (0.16×) | 55.5K (0.22×) |   1.4K (0.06×) |      66 (0.02×) |          skipped |    19 (0.01×) |
| diff-match-patch         |  2.03M (0.18×) | 44.7K (0.18×) |   5.1K (0.22×) |     324 (0.09×) |     1.04 (0.01×) |    19 (0.01×) |
| @sanity/diff-match-patch |  1.41M (0.13×) | 40.4K (0.16×) |   4.7K (0.20×) |     320 (0.09×) |     1.06 (0.01×) |    18 (0.01×) |
| diff-match-patch-es      |  1.62M (0.15×) | 44.8K (0.18×) |   5.8K (0.25×) |     349 (0.09×) |     1.05 (0.01×) |    18 (0.01×) |
| fast-myers-diff          |  1.48M (0.13×) | 48.3K (0.19×) |   1.9K (0.08×) |     116 (0.03×) |     1.18 (0.01×) |    21 (0.01×) |
| @jest/diff-sequences     |  7.11M (0.65×) | 72.9K (0.29×) |   3.2K (0.14×) |     172 (0.05×) |     1.73 (0.02×) |    28 (0.01×) |
| fast-array-diff          |   9.7K (0.00×) |    54 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |   2.6K (0.00×) |  9.40 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |   478K (0.04×) | 14.0K (0.06×) |    741 (0.03×) |      49 (0.01×) |          skipped |    17 (0.01×) |
| @jsonjoy.com/diff        |  1.65M (0.15×) | 18.5K (0.07×) |    702 (0.03×) |      42 (0.01×) |          skipped |    14 (0.01×) |

### chars: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **3.92M** |      **144K** |      **16.7K** |        **2.7K** |           **81** |      **3.4K** |
| @lukeed/diff (minimal)   | 3.95M (1.01×) |  142K (0.98×) |  17.0K (1.02×) |    3.0K (1.10×) |     4.95 (0.06×) |  3.0K (0.88×) |
| diff                     |  270K (0.07×) | 11.4K (0.08×) |    877 (0.05×) |      64 (0.02×) |          skipped |  5.27 (0.00×) |
| Bun.diff †               |             – |             – |              – |               – |                – |             – |
| fast-diff                | 2.02M (0.52×) | 88.1K (0.61×) |   2.0K (0.12×) |      77 (0.03×) |          skipped |    32 (0.01×) |
| diff-match-patch         | 1.36M (0.35×) | 50.1K (0.35×) |   5.8K (0.35×) |     500 (0.18×) |     1.86 (0.02×) |    30 (0.01×) |
| @sanity/diff-match-patch | 1.13M (0.29×) | 39.7K (0.28×) |   5.1K (0.31×) |     427 (0.16×) |          skipped |    17 (0.00×) |
| diff-match-patch-es      | 1.03M (0.26×) | 39.5K (0.27×) |   5.5K (0.33×) |     448 (0.17×) |     1.00 (0.01×) |    17 (0.00×) |
| fast-myers-diff          |  816K (0.21×) | 21.3K (0.15×) |    800 (0.05×) |      45 (0.02×) |     0.93 (0.01×) |    17 (0.00×) |
| @jest/diff-sequences     | 3.93M (1.00×) | 35.2K (0.24×) |   1.4K (0.09×) |      75 (0.03×) |     1.46 (0.02×) |    28 (0.01×) |
| fast-array-diff          |  8.8K (0.00×) |    57 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 13.7K (0.00×) |    64 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  414K (0.11×) | 12.1K (0.08×) |    650 (0.04×) |      24 (0.01×) |          skipped |    18 (0.01×) |
| @jsonjoy.com/diff        | 1.40M (0.36×) | 36.4K (0.25×) |   1.8K (0.11×) |      44 (0.02×) |          skipped |    27 (0.01×) |

### chars: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |   **632 B** |   **1.9 KB** |      **11 KB** |       **37 KB** |      **2.00 MB** |    **752 KB** |
| @lukeed/diff (minimal)   |       632 B |       1.9 KB |          11 KB |           37 KB |          2.87 MB |        752 KB |
| diff                     |      8.8 KB |       156 KB |        2.38 MB |         32.0 MB |          skipped |      190.2 MB |
| Bun.diff †               |           – |            – |              – |               – |                – |             – |
| fast-diff                |      1.6 KB |        33 KB |        1.41 MB |         35.7 MB |          skipped |       3.13 MB |
| diff-match-patch         |      1.8 KB |        47 KB |         341 KB |         3.67 MB |          26.5 MB |       4.56 MB |
| @sanity/diff-match-patch |      3.5 KB |        65 KB |         394 KB |         4.40 MB |          27.6 MB |       5.31 MB |
| diff-match-patch-es      |      2.1 KB |        40 KB |         330 KB |         4.51 MB |          21.9 MB |       3.56 MB |
| fast-myers-diff          |      3.2 KB |        12 KB |         137 KB |         4.01 MB |          6.26 MB |        459 KB |
| @jest/diff-sequences     |      1.1 KB |       9.1 KB |          13 KB |           24 KB |           627 KB |        138 KB |
| fast-array-diff          |      624 KB |      48.9 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      31.9 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       206 KB |        3.29 MB |         58.2 MB |          skipped |       1.27 MB |
| @jsonjoy.com/diff        |      1.5 KB |        80 KB |        2.68 MB |         52.4 MB |          skipped |       3.02 MB |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |           2 |           31 |            122 |             311 |           10,579 |         2,394 |
| @lukeed/diff (minimal)   |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| diff                     |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| Bun.diff †               |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| fast-diff                |           2 |           31 |            122 |             311 |           10,571 |         2,394 |
| diff-match-patch         |           2 |           31 |            122 |             311 |           10,571 |         2,394 |
| @sanity/diff-match-patch |           2 |           31 |            122 |             311 |           10,571 |         2,394 |
| diff-match-patch-es      |           2 |           31 |            122 |             311 |           10,571 |         2,394 |
| fast-myers-diff          |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| @jest/diff-sequences     |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| fast-array-diff          |           2 |           31 |            122 |         timeout |          timeout |         2,394 |
| myers-diff               |           2 |           31 |        timeout |         timeout |          timeout |         2,394 |
| mdiff                    |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| @jsonjoy.com/diff        |           2 |           31 |            122 |             311 |           10,505 |         2,394 |

### words: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |      **154K** |       **9.9K** |         **340** |          **136** |     **10.5K** |
| @lukeed/diff (minimal)    |  153K (0.99×) |   9.8K (0.98×) |     341 (1.00×) |       33 (0.24×) | 10.0K (0.95×) |
| diff                      | 13.0K (0.08×) |    845 (0.09×) |      50 (0.15×) |          skipped |    49 (0.00×) |
| diff (diffWordsWithSpace) | 24.8K (0.16×) |   1.6K (0.17×) |     104 (0.31×) |          skipped |    26 (0.00×) |
| Bun.diff †                |  194K (1.26×) |  11.5K (1.16×) |     446 (1.31×) |      450 (3.31×) | 14.2K (1.34×) |
| fast-myers-diff           | 39.0K (0.25×) |   2.3K (0.24×) |      83 (0.24×) |     1.90 (0.01×) |   132 (0.01×) |
| @jest/diff-sequences      | 40.8K (0.27×) |   2.1K (0.22×) |      75 (0.22×) |     2.31 (0.02×) |   177 (0.02×) |
| fast-array-diff           |   264 (0.00×) |   5.20 (0.00×) |         skipped |          timeout |  2.25 (0.00×) |
| myers-diff                |   403 (0.00×) |        skipped |         timeout |          timeout |    56 (0.01×) |
| mdiff                     | 23.1K (0.15×) |   1.2K (0.12×) |      48 (0.14×) |     1.61 (0.01×) |   112 (0.01×) |
| @jsonjoy.com/diff         | 21.6K (0.14×) |   1.6K (0.17×) |      74 (0.22×) |     2.18 (0.02×) |   149 (0.01×) |

### words: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |      **101K** |       **5.4K** |         **247** |          **130** |      **8.6K** |
| @lukeed/diff (minimal)    |  102K (1.01×) |   5.5K (1.02×) |     245 (0.99×) |       26 (0.20×) |  8.6K (1.00×) |
| diff                      | 14.8K (0.15×) |   1.0K (0.19×) |      44 (0.18×) |          skipped |    54 (0.01×) |
| diff (diffWordsWithSpace) | 26.0K (0.26×) |   1.8K (0.34×) |     105 (0.43×) |          skipped |    38 (0.00×) |
| Bun.diff †                |             – |              – |               – |                – |             – |
| fast-myers-diff           | 29.3K (0.29×) |   1.7K (0.31×) |      70 (0.28×) |     1.91 (0.01×) |   129 (0.02×) |
| @jest/diff-sequences      | 37.8K (0.37×) |   2.1K (0.40×) |      82 (0.33×) |     2.90 (0.02×) |   211 (0.02×) |
| fast-array-diff           |   277 (0.00×) |   5.42 (0.00×) |         skipped |          timeout |  2.64 (0.00×) |
| myers-diff                |  2.2K (0.02×) |        skipped |         timeout |          timeout |   173 (0.02×) |
| mdiff                     | 23.4K (0.23×) |   1.5K (0.28×) |      51 (0.21×) |     1.99 (0.02×) |   137 (0.02×) |
| @jsonjoy.com/diff         | 19.4K (0.19×) |   1.4K (0.26×) |      69 (0.28×) |     4.59 (0.04×) |   263 (0.03×) |

### words: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |   **5.4 KB** |      **71 KB** |      **896 KB** |      **3.38 MB** |    **213 KB** |
| @lukeed/diff (minimal)    |       5.4 KB |          71 KB |          896 KB |          3.93 MB |        213 KB |
| diff                      |       192 KB |        2.36 MB |         46.3 MB |          skipped |       18.6 MB |
| diff (diffWordsWithSpace) |       103 KB |        1.18 MB |         17.3 MB |          skipped |       27.2 MB |
| Bun.diff †                |            – |              – |               – |                – |             – |
| fast-myers-diff           |        46 KB |         574 KB |         11.1 MB |          5.12 MB |        347 KB |
| @jest/diff-sequences      |        36 KB |         482 KB |         8.66 MB |          2.88 MB |        124 KB |
| fast-array-diff           |      14.4 MB |       107.7 MB |         skipped |          timeout |      131.5 MB |
| myers-diff                |      1.08 MB |        skipped |         timeout |          timeout |       5.95 MB |
| mdiff                     |        94 KB |        1.34 MB |         29.3 MB |          12.8 MB |        470 KB |
| @jsonjoy.com/diff         |        97 KB |        1.11 MB |         21.6 MB |          17.8 MB |       1.45 MB |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |           64 |            698 |             774 |           44,776 |         3,362 |
| @lukeed/diff (minimal)    |           64 |            698 |             774 |           44,674 |         3,362 |
| diff                      |   unverified |     unverified |      unverified |       unverified |    unverified |
| diff (diffWordsWithSpace) |           64 |            698 |             774 |           44,674 |         3,370 |
| Bun.diff †                |           64 |            698 |             774 |           44,674 |         3,370 |
| fast-myers-diff           |           64 |            698 |             784 |           44,802 |         3,360 |
| @jest/diff-sequences      |           64 |            698 |             784 |           44,802 |         3,366 |
| fast-array-diff           |           64 |            698 |             784 |          timeout |         3,368 |
| myers-diff                |   unverified |     unverified |         timeout |          timeout |    unverified |
| mdiff                     |           64 |            698 |             784 |           44,802 |         3,368 |
| @jsonjoy.com/diff         |           64 |            698 |             776 |           44,728 |         3,362 |

### lines: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **325K** |            **15.0K** |              **3.0K** |             **4.6K** |                        **127** |                 **62** |
| @lukeed/diff (file)  |       312K (0.96×) |        11.7K (0.78×) |          1.6K (0.54×) |          220 (0.05×) |                     97 (0.76×) |             45 (0.73×) |
| diff                 |      52.9K (0.16×) |         1.4K (0.09×) |            40 (0.01×) |         1.72 (0.00×) |                   5.09 (0.04×) |                skipped |
| Bun.diff †           |      1.15M (3.54×) |        44.2K (2.95×) |          9.7K (3.22×) |        10.6K (2.31×) |                    274 (2.16×) |            106 (1.71×) |
| diff-match-patch     |      54.4K (0.17×) |         1.0K (0.07×) |            99 (0.03×) |         4.18 (0.00×) |                     12 (0.09×) |                skipped |
| diff-match-patch-es  |      55.3K (0.17×) |         1.2K (0.08×) |           103 (0.03×) |         4.12 (0.00×) |                     12 (0.09×) |                skipped |
| fast-myers-diff      |       208K (0.64×) |         4.6K (0.31×) |           290 (0.10×) |           11 (0.00×) |                     35 (0.27×) |                skipped |
| @jest/diff-sequences |       255K (0.79×) |         4.5K (0.30×) |           391 (0.13×) |           16 (0.00×) |                     38 (0.30×) |           0.98 (0.02×) |
| fast-array-diff      |       3.8K (0.01×) |           15 (0.00×) |          1.40 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       1.0K (0.00×) |         1.88 (0.00×) |          1.13 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                |       143K (0.44×) |         2.4K (0.16×) |           250 (0.08×) |         9.92 (0.00×) |                     25 (0.20×) |                skipped |
| @jsonjoy.com/diff    |       4.7K (0.01×) |           23 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      32.4K (0.10×) |          245 (0.02×) |           196 (0.06×) |          925 (0.20×) |                   4.87 (0.04×) |           3.81 (0.06×) |
| @vscode/diff         |       7.1K (0.02×) |          288 (0.02×) |            74 (0.02×) |              timeout |                   2.34 (0.02×) |                skipped |
| @vscode/diff (wasm)  |       7.5K (0.02×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **193K** |             **9.7K** |              **2.7K** |             **3.6K** |                        **106** |                 **57** |
| @lukeed/diff (file)  |       186K (0.96×) |         7.5K (0.77×) |          1.4K (0.52×) |          231 (0.06×) |                     86 (0.81×) |             39 (0.67×) |
| diff                 |      54.8K (0.28×) |         1.9K (0.19×) |            56 (0.02×) |         3.01 (0.00×) |                   7.73 (0.07×) |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |      49.3K (0.25×) |         1.7K (0.18×) |           329 (0.12×) |           20 (0.01×) |                     31 (0.30×) |                skipped |
| diff-match-patch-es  |      57.9K (0.30×) |         1.6K (0.17×) |           197 (0.07×) |         9.10 (0.00×) |                     22 (0.21×) |                skipped |
| fast-myers-diff      |      92.6K (0.48×) |         2.3K (0.24×) |           239 (0.09×) |         9.03 (0.00×) |                     24 (0.22×) |                skipped |
| @jest/diff-sequences |       136K (0.71×) |         3.0K (0.30×) |           354 (0.13×) |           18 (0.01×) |                     36 (0.34×) |                skipped |
| fast-array-diff      |       3.6K (0.02×) |           17 (0.00×) |          1.55 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       5.2K (0.03×) |           16 (0.00×) |          9.58 (0.00×) |         4.65 (0.00×) |                        timeout |                timeout |
| mdiff                |      81.7K (0.42×) |         2.2K (0.22×) |           242 (0.09×) |         9.60 (0.00×) |                     26 (0.25×) |                skipped |
| @jsonjoy.com/diff    |      11.4K (0.06×) |           51 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      31.4K (0.16×) |          257 (0.03×) |           216 (0.08×) |         1.3K (0.37×) |                   2.74 (0.03×) |           2.39 (0.04×) |
| @vscode/diff         |      10.2K (0.05×) |          520 (0.05×) |            73 (0.03×) |              timeout |                   3.34 (0.03×) |                skipped |
| @vscode/diff (wasm)  |       7.7K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |         **6.5 KB** |           **130 KB** |            **352 KB** |           **396 KB** |                    **6.55 MB** |            **8.56 MB** |
| @lukeed/diff (file)  |             8.0 KB |               174 KB |                736 KB |              1.99 MB |                        7.69 MB |                16.1 MB |
| diff                 |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es  |              47 KB |              1.54 MB |               10.1 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff      |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                15.5 MB |
| @jest/diff-sequences |              12 KB |               251 KB |                274 KB |               364 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff      |            1.42 MB |             125.8 MB |               48.7 MB |              skipped |                        timeout |                timeout |
| myers-diff           |             458 KB |             147.9 MB |              223.7 MB |              22.4 MB |                        timeout |                timeout |
| mdiff                |              22 KB |               605 KB |                889 KB |              1.10 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff    |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib              |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.6 MB |
| @vscode/diff         |             891 KB |              3.04 MB |               21.0 MB |              timeout |                       128.6 MB |               196.5 MB |
| @vscode/diff (wasm)  |              22 KB |                error |                 error |                error |                          error |                  error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |                 62 |                2,753 |                29,463 |              213,571 |                        115,503 |                731,844 |
| @lukeed/diff (file)  |                 62 |                1,845 |                20,761 |              213,431 |                         77,417 |                525,242 |
| diff                 |                 62 |                2,753 |                29,605 |              213,579 |                        115,503 |                731,740 |
| Bun.diff †           |                 62 |                2,753 |                29,605 |              213,579 |                        115,503 |                731,740 |
| diff-match-patch     |                 62 |                2,753 |                29,605 |              213,515 |                        115,399 |              5,900,012 |
| diff-match-patch-es  |                 62 |                2,753 |                29,605 |              213,515 |                        115,399 |              5,900,012 |
| fast-myers-diff      |                 62 |                2,753 |                29,605 |              213,515 |                        115,503 |                731,960 |
| @jest/diff-sequences |                 62 |                2,753 |                29,463 |              213,645 |                        115,503 |                731,810 |
| fast-array-diff      |                 62 |                2,753 |                29,463 |              213,589 |                        timeout |                timeout |
| myers-diff           |                 62 |                2,753 |                29,463 |              213,645 |                        timeout |                timeout |
| mdiff                |                 62 |                2,753 |                29,463 |              213,645 |                        115,399 |                731,808 |
| @jsonjoy.com/diff    |                 62 |                2,945 |                33,647 |              timeout |                        timeout |                timeout |
| difflib              |                 62 |                2,753 |                29,663 |              215,209 |                        115,849 |                739,302 |
| @vscode/diff         |                 62 |                1,529 |                18,505 |              timeout |                         65,345 |                468,692 |
| @vscode/diff (wasm)  |                 62 |                error |                 error |                error |                          error |                  error |

### arrays: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                | 100 integers, 3 edits | 10K integers, 50 edits | 10K integers, 5K edits | 100K integers, 2 edits | 2K unrelated integers | 10K strings, 50 edits | 10K objects, 50 edits |
| ---------------------- | --------------------: | ---------------------: | ---------------------: | ---------------------: | --------------------: | --------------------: | --------------------: |
| @lukeed/diff           |             **1.21M** |              **11.6K** |               **1.6K** |               **2.3K** |             **14.9K** |             **18.2K** |             **18.6K** |
| @lukeed/diff (minimal) |         1.16M (0.96×) |          11.4K (0.98×) |           1.7K (1.02×) |           2.2K (0.98×) |         15.2K (1.02×) |         18.3K (1.00×) |         19.1K (1.03×) |
| diff                   |          340K (0.28×) |           1.9K (0.17×) |                skipped |           1.7K (0.75×) |          1.72 (0.00×) |          1.9K (0.10×) |          1.9K (0.10×) |
| Bun.diff †             |          185K (0.15×) |           2.1K (0.18×) |            952 (0.58×) |            138 (0.06×) |          8.7K (0.58×) |          1.7K (0.09×) |          1.9K (0.10×) |
| fast-myers-diff        |          419K (0.35×) |           2.8K (0.24×) |           1.21 (0.00×) |           1.2K (0.51×) |            15 (0.00×) |          5.0K (0.28×) |          5.2K (0.28×) |
| @jest/diff-sequences   |          496K (0.41×) |           2.6K (0.22×) |           2.79 (0.00×) |            908 (0.40×) |            39 (0.00×) |          2.7K (0.15×) |          2.9K (0.16×) |
| fast-array-diff        |          2.3K (0.00×) |           1.75 (0.00×) |                timeout |           3.95 (0.00×) |               skipped |          1.80 (0.00×) |          1.79 (0.00×) |
| myers-diff             |           888 (0.00×) |                skipped |                timeout |                timeout |          1.43 (0.00×) |               skipped |               skipped |
| mdiff                  |          276K (0.23×) |           1.8K (0.16×) |           2.07 (0.00×) |            851 (0.38×) |            27 (0.00×) |          3.0K (0.17×) |          3.2K (0.17×) |
| difflib                |         35.4K (0.03×) |             34 (0.00×) |                skipped |             18 (0.01×) |          1.7K (0.11×) |            48 (0.00×) |            34 (0.00×) |

### arrays: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                | 100 integers, 3 edits | 10K integers, 50 edits | 10K integers, 5K edits | 100K integers, 2 edits | 2K unrelated integers | 10K strings, 50 edits | 10K objects, 50 edits |
| ---------------------- | --------------------: | ---------------------: | ---------------------: | ---------------------: | --------------------: | --------------------: | --------------------: |
| @lukeed/diff           |             **1.73M** |              **16.3K** |               **1.3K** |               **2.9K** |             **16.6K** |             **14.5K** |             **16.0K** |
| @lukeed/diff (minimal) |         1.71M (0.99×) |          16.5K (1.01×) |           1.4K (1.02×) |           2.9K (1.00×) |         16.3K (0.98×) |         14.5K (1.00×) |         15.6K (0.98×) |
| diff                   |          228K (0.13×) |           2.0K (0.12×) |                skipped |           2.0K (0.70×) |          2.91 (0.00×) |          1.9K (0.13×) |          2.0K (0.12×) |
| Bun.diff †             |                     – |                      – |                      – |                      – |                     – |                     – |                     – |
| fast-myers-diff        |          471K (0.27×) |           4.9K (0.30×) |           2.18 (0.00×) |           1.7K (0.59×) |            26 (0.00×) |          4.5K (0.31×) |          4.9K (0.31×) |
| @jest/diff-sequences   |          531K (0.31×) |           2.8K (0.17×) |           2.73 (0.00×) |            929 (0.32×) |            33 (0.00×) |          2.6K (0.18×) |          2.7K (0.17×) |
| fast-array-diff        |          2.1K (0.00×) |           1.90 (0.00×) |                timeout |           3.65 (0.00×) |          1.80 (0.00×) |          1.86 (0.00×) |          1.89 (0.00×) |
| myers-diff             |          5.4K (0.00×) |                skipped |                timeout |                timeout |          6.86 (0.00×) |               skipped |               skipped |
| mdiff                  |          357K (0.21×) |           2.9K (0.18×) |           2.74 (0.00×) |            904 (0.31×) |            37 (0.00×) |          3.0K (0.21×) |          3.1K (0.20×) |
| difflib                |         60.7K (0.04×) |             64 (0.00×) |                skipped |             39 (0.01×) |          3.1K (0.18×) |            50 (0.00×) |            63 (0.00×) |

### arrays: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library                | 100 integers, 3 edits | 10K integers, 50 edits | 10K integers, 5K edits | 100K integers, 2 edits | 2K unrelated integers | 10K strings, 50 edits | 10K objects, 50 edits |
| ---------------------- | --------------------: | ---------------------: | ---------------------: | ---------------------: | --------------------: | --------------------: | --------------------: |
| @lukeed/diff           |            **2.3 KB** |             **100 KB** |            **3.07 MB** |             **782 KB** |            **170 KB** |             **99 KB** |             **99 KB** |
| @lukeed/diff (minimal) |                2.3 KB |                 100 KB |                3.07 MB |                 782 KB |                170 KB |                100 KB |                100 KB |
| diff                   |                 11 KB |                 808 KB |                skipped |                2.29 MB |              111.5 MB |                808 KB |                808 KB |
| Bun.diff †             |                     – |                      – |                      – |                      – |                     – |                     – |                     – |
| fast-myers-diff        |                5.6 KB |                 203 KB |                4.72 MB |                2.29 MB |                 50 KB |                203 KB |                203 KB |
| @jest/diff-sequences   |                7.6 KB |                 554 KB |                3.53 MB |                 783 KB |                122 KB |                111 KB |                110 KB |
| fast-array-diff        |               2.22 MB |               207.7 MB |                timeout |               124.5 MB |                769 KB |              207.1 MB |              206.7 MB |
| myers-diff             |                454 KB |                skipped |                timeout |                timeout |              183.7 MB |               skipped |               skipped |
| mdiff                  |                 18 KB |                2.29 MB |                8.65 MB |                3.82 MB |                284 KB |               1.97 MB |               1.97 MB |
| difflib                |                147 KB |                51.2 MB |                skipped |                52.8 MB |                938 KB |               50.7 MB |               52.2 MB |

### arrays: edit cost (items added or removed; lower is better)

| library                | 100 integers, 3 edits | 10K integers, 50 edits | 10K integers, 5K edits | 100K integers, 2 edits | 2K unrelated integers | 10K strings, 50 edits | 10K objects, 50 edits |
| ---------------------- | --------------------: | ---------------------: | ---------------------: | ---------------------: | --------------------: | --------------------: | --------------------: |
| @lukeed/diff           |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| @lukeed/diff (minimal) |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| diff                   |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| Bun.diff †             |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| fast-myers-diff        |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| @jest/diff-sequences   |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| fast-array-diff        |                     6 |                    100 |                timeout |                      4 |                 4,000 |                   100 |                   100 |
| myers-diff             |                     6 |                    100 |                timeout |                timeout |                 4,000 |                   100 |                   100 |
| mdiff                  |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
| difflib                |                     6 |                    100 |                 10,000 |                      4 |                 4,000 |                   100 |                   100 |
