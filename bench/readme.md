# Benchmarks

The [results](#results) report throughput, allocation and edit cost for each library. [results.md](results.md) has per-call times for `@lukeed/diff` alone, including the patch API.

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

`bench/` is its own workspace. The competitor libraries are its dev dependencies, so the root workspace stays free of them. Runnable entry points live in `scripts/`. Shared modules (`fixtures.ts`, `libs.ts`) stay at the top.

## Comparing two builds

`bun bench compare` checks that the builds return identical results before timing them with mitata. It covers both `minimal` settings, `file`, and one localized edit in `checker.ts` with all four text diff methods. It also checks unrelated text at 2,048 and 2,049 UTF-16 units, emoji, sparse and dense array edits, and changes at both ends of repeated sequences.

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

For small differences, repeat the run and check both engines. This command reports in-process mitata averages. The [per-call results](results.md) use isolated processes and medians. The cross-library results below are from `bun bench all`.

## Method

- **Inputs:** prose comes from a Project Gutenberg book, with seeded random edits. Code comes from TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. Every runtime gets the same inputs. See `fixtures.ts`.
- **Checks:** `scripts/verify.ts` runs each library once per case in a child process, with a 20s limit. It turns the output into edit ranges and confirms they turn `a` into `b`. "Cost" is the number of UTF-16 units marked as changed, so lower is better. When the edits are the same size, the cost should be the same for every library.
- **Memory:** `scripts/memory.ts` runs each library and case in its own Node process, with `--expose-gc` and 256MB semi-space settings to reduce the chance of GC during measurement. After a warm-up, it records `heapUsed + arrayBuffers` before and after one call, takes the median of 7 calls, and subtracts the cost of measuring an empty call. This estimates warm allocation including typed arrays and the result, not peak or retained memory. Bun has no matching counter, so this is Node only. Array libraries are charged for splitting the text, as in the timing runs.
- **Timing:** a case is skipped for a library if one call takes over 1s, times out, or errors. Every case is warmed up before mitata runs.
- **Array libraries:** libraries that diff arrays (`fast-myers-diff`, `@jest/diff-sequences`, `fast-array-diff`, `mdiff`, `difflib`) use the splitters in `libs.ts`. For words, these group whitespace including line breaks; `@lukeed/diff` keeps line breaks separate. The time to split the text is included.
- **`diff`:** `diffWords` takes whitespace in unchanged text from the new string, so it is not an exact a→b script. `diffWordsWithSpace` is exact, and it is listed apart.
- **`Bun.diff` †:** it is built into Bun 1.5+ and written in native code, so it only has Bun results. It has no bundle size and no memory row, because the memory runs use Node.
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend failed on the cases above 100 lines in this run.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `@lukeed/diff`: above 1× is faster, below 1× is slower. `@lukeed/diff` appears with its defaults, with `minimal`, and as `file()`.

## Size

| library                  | import                                                                                |    min | min+gz |
| ------------------------ | ------------------------------------------------------------------------------------- | -----: | -----: |
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 | 15.0KB |  6.2KB |
| diff                     | `export { diffChars, diffWords, diffLines } from "diff";`                             |  7.2KB |  2.7KB |
| fast-diff                | `export { default } from "fast-diff";`                                                |  8.4KB |  3.3KB |
| diff-match-patch         | `export { default } from "diff-match-patch";`                                         | 19.9KB |  6.5KB |
| @sanity/diff-match-patch | `export { makeDiff } from "@sanity/diff-match-patch";`                                |  8.8KB |  3.5KB |
| diff-match-patch-es      | `export { diffMain, diffLinesToChars, diffCharsToLines } from "diff-match-patch-es";` |  7.5KB |  2.9KB |
| fast-myers-diff          | `export { calcSlices } from "fast-myers-diff";`                                       |  4.1KB |  1.8KB |
| @jest/diff-sequences     | `export { default } from "@jest/diff-sequences";`                                     |  5.0KB |  2.1KB |
| fast-array-diff          | `export { getPatch } from "fast-array-diff";`                                         |  3.9KB |  1.6KB |
| myers-diff               | `export { diff } from "myers-diff";`                                                  |  5.2KB |  2.2KB |
| mdiff                    | `export { Diff } from "mdiff";`                                                       |  2.6KB |  1.2KB |
| @jsonjoy.com/diff        | `export { str, word, line } from "@jsonjoy.com/diff";`                                | 48.6KB | 17.8KB |
| difflib                  | `export { SequenceMatcher } from "difflib";`                                          | 92.0KB | 29.3KB |
| @vscode/diff             | `export { createDiffComputer } from "@vscode/diff";`                                  | 38.8KB | 11.6KB |
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               | 11.4KB |  4.8KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  9.4KB |  4.1KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.

### chars: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |    64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | -------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **11.89M** |      **230K** |      **22.2K** |        **3.7K** |          **108** |      **2.6K** |
| @lukeed/diff (minimal)   | 11.76M (0.99×) |  230K (1.00×) |  22.0K (0.99×) |    3.7K (1.00×) |     6.77 (0.06×) |  2.5K (0.98×) |
| diff                     |   343K (0.03×) | 12.4K (0.05×) |    964 (0.04×) |      91 (0.02×) |          skipped |  3.30 (0.00×) |
| Bun.diff †               |  2.94M (0.25×) |  161K (0.70×) |   9.5K (0.43×) |     610 (0.16×) |      240 (2.23×) |  5.6K (2.19×) |
| fast-diff                |  1.78M (0.15×) | 55.0K (0.24×) |   1.6K (0.07×) |      72 (0.02×) |          skipped |    19 (0.01×) |
| diff-match-patch         |  1.98M (0.17×) | 46.3K (0.20×) |   5.5K (0.25×) |     330 (0.09×) |     1.05 (0.01×) |    19 (0.01×) |
| @sanity/diff-match-patch |  1.43M (0.12×) | 42.6K (0.19×) |   5.2K (0.24×) |     325 (0.09×) |     1.06 (0.01×) |    19 (0.01×) |
| diff-match-patch-es      |  1.70M (0.14×) | 46.3K (0.20×) |   5.9K (0.27×) |     362 (0.10×) |     1.07 (0.01×) |    19 (0.01×) |
| fast-myers-diff          |  1.56M (0.13×) | 48.3K (0.21×) |   1.9K (0.08×) |     116 (0.03×) |     1.19 (0.01×) |    21 (0.01×) |
| @jest/diff-sequences     |  7.20M (0.61×) | 78.7K (0.34×) |   3.1K (0.14×) |     186 (0.05×) |     1.80 (0.02×) |    30 (0.01×) |
| fast-array-diff          |   9.5K (0.00×) |    53 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |   2.6K (0.00×) |  9.90 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |   487K (0.04×) | 14.1K (0.06×) |    754 (0.03×) |      47 (0.01×) |     0.99 (0.01×) |    18 (0.01×) |
| @jsonjoy.com/diff        |  1.76M (0.15×) | 17.9K (0.08×) |    727 (0.03×) |      44 (0.01×) |          skipped |    14 (0.01×) |

### chars: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **4.42M** |      **131K** |      **15.7K** |        **2.8K** |           **85** |      **3.4K** |
| @lukeed/diff (minimal)   | 4.20M (0.95×) |  135K (1.03×) |  15.5K (0.99×) |    2.8K (1.00×) |     5.26 (0.06×) |  3.4K (1.01×) |
| diff                     |  284K (0.06×) | 11.9K (0.09×) |    886 (0.06×) |      67 (0.02×) |          skipped |  5.48 (0.00×) |
| Bun.diff †               |             – |             – |              – |               – |                – |             – |
| fast-diff                | 1.97M (0.45×) | 88.2K (0.67×) |   2.0K (0.12×) |      74 (0.03×) |          skipped |    32 (0.01×) |
| diff-match-patch         | 1.43M (0.32×) | 53.0K (0.40×) |   5.8K (0.37×) |     528 (0.19×) |     1.88 (0.02×) |    31 (0.01×) |
| @sanity/diff-match-patch | 1.11M (0.25×) | 40.8K (0.31×) |   5.3K (0.34×) |     449 (0.16×) |          skipped |    16 (0.00×) |
| diff-match-patch-es      | 1.03M (0.23×) | 40.6K (0.31×) |   5.7K (0.36×) |     477 (0.17×) |     1.00 (0.01×) |    17 (0.01×) |
| fast-myers-diff          |  911K (0.21×) | 21.7K (0.17×) |    819 (0.05×) |      45 (0.02×) |     0.94 (0.01×) |    17 (0.01×) |
| @jest/diff-sequences     | 4.18M (0.94×) | 34.4K (0.26×) |   1.5K (0.10×) |      80 (0.03×) |     1.53 (0.02×) |    29 (0.01×) |
| fast-array-diff          |  8.8K (0.00×) |    58 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 13.7K (0.00×) |    63 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  388K (0.09×) | 12.8K (0.10×) |    665 (0.04×) |      27 (0.01×) |     0.98 (0.01×) |    19 (0.01×) |
| @jsonjoy.com/diff        | 1.44M (0.33×) | 38.1K (0.29×) |   1.9K (0.12×) |      60 (0.02×) |          skipped |    27 (0.01×) |

### chars: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |   **632 B** |   **1.9 KB** |      **12 KB** |       **37 KB** |      **2.11 MB** |    **864 KB** |
| @lukeed/diff (minimal)   |       632 B |       1.9 KB |          12 KB |           37 KB |          2.98 MB |        864 KB |
| diff                     |      8.8 KB |       156 KB |        2.38 MB |         32.0 MB |          skipped |      190.2 MB |
| Bun.diff †               |           – |            – |              – |               – |                – |             – |
| fast-diff                |      1.6 KB |        33 KB |        1.41 MB |         35.7 MB |          skipped |       3.13 MB |
| diff-match-patch         |      1.8 KB |        47 KB |         341 KB |         3.67 MB |          26.5 MB |       4.55 MB |
| @sanity/diff-match-patch |      3.5 KB |        65 KB |         394 KB |         4.38 MB |          27.6 MB |       5.73 MB |
| diff-match-patch-es      |      2.1 KB |        40 KB |         330 KB |         4.51 MB |          21.9 MB |       3.56 MB |
| fast-myers-diff          |      3.2 KB |        12 KB |         137 KB |         4.01 MB |          6.17 MB |        459 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |          13 KB |           24 KB |           627 KB |        138 KB |
| fast-array-diff          |      624 KB |      48.8 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      31.9 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       206 KB |        3.42 MB |         58.2 MB |          14.8 MB |       1.22 MB |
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
| @lukeed/diff              |      **153K** |       **9.9K** |         **332** |          **139** |     **10.3K** |
| @lukeed/diff (minimal)    |  153K (1.00×) |  10.0K (1.01×) |     345 (1.04×) |       34 (0.24×) | 10.5K (1.02×) |
| diff                      | 13.3K (0.09×) |    948 (0.10×) |      52 (0.16×) |          skipped |    49 (0.00×) |
| diff (diffWordsWithSpace) | 26.0K (0.17×) |   1.7K (0.17×) |     104 (0.31×) |          skipped |    28 (0.00×) |
| Bun.diff †                |  195K (1.27×) |  12.1K (1.22×) |     450 (1.36×) |      463 (3.34×) | 14.0K (1.36×) |
| fast-myers-diff           | 39.4K (0.26×) |   2.4K (0.24×) |      82 (0.25×) |     1.93 (0.01×) |   137 (0.01×) |
| @jest/diff-sequences      | 41.9K (0.27×) |   2.2K (0.22×) |      76 (0.23×) |     2.31 (0.02×) |   180 (0.02×) |
| fast-array-diff           |   267 (0.00×) |   5.13 (0.00×) |         skipped |          timeout |  2.27 (0.00×) |
| myers-diff                |   418 (0.00×) |        skipped |         timeout |          timeout |    57 (0.01×) |
| mdiff                     | 23.2K (0.15×) |   1.1K (0.11×) |      50 (0.15×) |     1.66 (0.01×) |   117 (0.01×) |
| @jsonjoy.com/diff         | 22.1K (0.14×) |   1.6K (0.16×) |      76 (0.23×) |     2.27 (0.02×) |   145 (0.01×) |

### words: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |     **98.9K** |       **5.4K** |         **248** |          **133** |      **8.7K** |
| @lukeed/diff (minimal)    | 98.0K (0.99×) |   5.3K (0.98×) |     247 (0.99×) |       27 (0.20×) |  8.9K (1.02×) |
| diff                      | 15.8K (0.16×) |   1.1K (0.21×) |      47 (0.19×) |          skipped |    56 (0.01×) |
| diff (diffWordsWithSpace) | 26.7K (0.27×) |   1.9K (0.35×) |     115 (0.46×) |          skipped |    39 (0.00×) |
| Bun.diff †                |             – |              – |               – |                – |             – |
| fast-myers-diff           | 30.3K (0.31×) |   1.7K (0.32×) |      74 (0.30×) |     1.96 (0.01×) |   131 (0.01×) |
| @jest/diff-sequences      | 37.2K (0.38×) |   2.2K (0.41×) |      88 (0.35×) |     3.05 (0.02×) |   207 (0.02×) |
| fast-array-diff           |   279 (0.00×) |   5.53 (0.00×) |         skipped |          timeout |  2.69 (0.00×) |
| myers-diff                |  2.2K (0.02×) |        skipped |         timeout |          timeout |   186 (0.02×) |
| mdiff                     | 23.8K (0.24×) |   1.5K (0.28×) |      59 (0.24×) |     2.01 (0.02×) |   140 (0.02×) |
| @jsonjoy.com/diff         | 20.3K (0.21×) |   1.4K (0.26×) |      70 (0.28×) |     4.70 (0.04×) |   263 (0.03×) |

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
| fast-array-diff           |      14.1 MB |       107.4 MB |         skipped |          timeout |      130.7 MB |
| myers-diff                |      1.08 MB |        skipped |         timeout |          timeout |       5.94 MB |
| mdiff                     |        94 KB |        1.34 MB |         29.3 MB |          12.8 MB |        542 KB |
| @jsonjoy.com/diff         |        97 KB |        1.09 MB |         21.6 MB |          17.8 MB |       1.45 MB |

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
| @lukeed/diff         |           **312K** |            **14.9K** |              **3.3K** |             **4.7K** |                        **126** |                 **66** |
| @lukeed/diff (file)  |       290K (0.93×) |        12.2K (0.82×) |          1.6K (0.50×) |          224 (0.05×) |                    101 (0.80×) |             47 (0.71×) |
| diff                 |      52.5K (0.17×) |         1.5K (0.10×) |            41 (0.01×) |         1.79 (0.00×) |                   5.33 (0.04×) |                skipped |
| Bun.diff †           |      1.18M (3.79×) |        44.2K (2.97×) |          9.8K (2.98×) |        10.8K (2.31×) |                    279 (2.20×) |            110 (1.65×) |
| diff-match-patch     |      54.2K (0.17×) |         1.1K (0.07×) |           104 (0.03×) |         4.24 (0.00×) |                     12 (0.09×) |                skipped |
| diff-match-patch-es  |      58.1K (0.19×) |         1.2K (0.08×) |           105 (0.03×) |         4.24 (0.00×) |                     12 (0.10×) |                skipped |
| fast-myers-diff      |       216K (0.69×) |         5.0K (0.34×) |           297 (0.09×) |           11 (0.00×) |                     35 (0.28×) |                skipped |
| @jest/diff-sequences |       253K (0.81×) |         4.6K (0.31×) |           397 (0.12×) |           17 (0.00×) |                     40 (0.32×) |           1.00 (0.02×) |
| fast-array-diff      |       3.9K (0.01×) |           16 (0.00×) |          1.41 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       1.0K (0.00×) |         1.90 (0.00×) |          1.15 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                |       148K (0.47×) |         2.7K (0.18×) |           257 (0.08×) |           10 (0.00×) |                     26 (0.20×) |                skipped |
| @jsonjoy.com/diff    |       4.8K (0.02×) |           24 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      32.1K (0.10×) |          247 (0.02×) |           202 (0.06×) |         1.1K (0.23×) |                   5.05 (0.04×) |           4.01 (0.06×) |
| @vscode/diff         |       7.3K (0.02×) |          302 (0.02×) |            73 (0.02×) |              timeout |                   2.42 (0.02×) |                skipped |
| @vscode/diff (wasm)  |       7.5K (0.02×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **202K** |             **9.9K** |              **2.8K** |             **3.6K** |                        **118** |                 **58** |
| @lukeed/diff (file)  |       191K (0.95×) |         7.8K (0.79×) |          1.4K (0.51×) |          233 (0.06×) |                     94 (0.79×) |             40 (0.69×) |
| diff                 |      56.5K (0.28×) |         1.9K (0.20×) |            56 (0.02×) |         3.17 (0.00×) |                   8.11 (0.07×) |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |      49.6K (0.25×) |         1.8K (0.18×) |           331 (0.12×) |           19 (0.01×) |                     31 (0.27×) |                skipped |
| diff-match-patch-es  |      57.5K (0.28×) |         1.7K (0.17×) |           203 (0.07×) |         9.27 (0.00×) |                     22 (0.19×) |                skipped |
| fast-myers-diff      |      96.2K (0.48×) |         2.4K (0.24×) |           240 (0.09×) |         9.79 (0.00×) |                     26 (0.22×) |                skipped |
| @jest/diff-sequences |       139K (0.69×) |         3.0K (0.30×) |           357 (0.13×) |           20 (0.01×) |                     41 (0.34×) |                skipped |
| fast-array-diff      |       3.6K (0.02×) |           17 (0.00×) |          1.62 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       5.3K (0.03×) |           16 (0.00×) |          9.59 (0.00×) |         4.84 (0.00×) |                        timeout |                timeout |
| mdiff                |      84.2K (0.42×) |         2.2K (0.22×) |           264 (0.10×) |           10 (0.00×) |                     25 (0.22×) |                skipped |
| @jsonjoy.com/diff    |      11.7K (0.06×) |           55 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      34.7K (0.17×) |          276 (0.03×) |           227 (0.08×) |         1.5K (0.41×) |                   2.86 (0.02×) |           2.42 (0.04×) |
| @vscode/diff         |      10.6K (0.05×) |          593 (0.06×) |            74 (0.03×) |              timeout |                   3.56 (0.03×) |                skipped |
| @vscode/diff (wasm)  |       8.1K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |         **6.5 KB** |           **130 KB** |            **352 KB** |           **396 KB** |                    **6.53 MB** |            **8.55 MB** |
| @lukeed/diff (file)  |             8.0 KB |               174 KB |                741 KB |              1.99 MB |                        7.68 MB |                15.9 MB |
| diff                 |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es  |              47 KB |              1.54 MB |               10.1 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff      |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                15.5 MB |
| @jest/diff-sequences |              12 KB |               251 KB |                274 KB |               364 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff      |            1.39 MB |             126.5 MB |               47.9 MB |              skipped |                        timeout |                timeout |
| myers-diff           |             458 KB |             147.9 MB |              223.7 MB |              22.4 MB |                        timeout |                timeout |
| mdiff                |              22 KB |               605 KB |                887 KB |              1.10 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff    |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib              |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.7 MB |
| @vscode/diff         |             476 KB |              3.04 MB |               21.1 MB |              timeout |                       128.6 MB |               196.1 MB |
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
