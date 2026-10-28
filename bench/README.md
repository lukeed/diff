# Benchmarks

Apple M1 Max, 64 GB. Bun 1.4.4 and Node v26.12.1. [mitata](https://github.com/evanwashere/mitata) 1.0.34. Each library runs with its defaults.

```sh
bun bench verify  # check every library's output, write results/verify.json
bun bench build   # bundle scripts/run.ts for node
bun bench run     # mitata in bun, then node
bun bench report  # print these tables from results/
bun bench size    # bundle sizes
bun bench all     # verify, build, run, report
```

`bench/` is its own workspace. The competitor libraries are its dev dependencies, so the root package stays free of them. Runnable entry points live in `scripts/`. Shared modules (`fixtures.ts`, `libs.ts`) stay at the top.

## Method

- **Inputs:** prose comes from a Project Gutenberg book, with seeded random edits. Code comes from TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. Every runtime gets the same inputs. See `fixtures.ts`.
- **Checks:** `scripts/verify.ts` runs each library once per case in a child process, with a 20s limit. It turns the output into edit ranges and confirms they turn `a` into `b`. "Cost" is the number of UTF-16 units marked as changed, so lower is better. When the edits are the same size, the cost should be the same for every library.
- **Timing:** a case is skipped for a library if one call takes over 1s, times out, or errors. Every case is warmed up before mitata runs.
- **Array libraries:** libraries that diff arrays (`fast-myers-diff`, `@jest/diff-sequences`, `fast-array-diff`, `mdiff`, `difflib`) get the same tokens as `@lukeed/diff`. The time to split the text is included.
- **`diff`:** `diffWords` takes whitespace in unchanged text from the new string, so it is not an exact a→b script. `diffWordsWithSpace` is exact, and it is listed apart.
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend panics with "capacity overflow" on every case above 100 lines.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `@lukeed/diff (auto)`: above 1× is faster, below 1× is slower. `@lukeed/diff` appears once for each mode.

## Size

| library                  | import                                                                                |    min | min+gz |
| ------------------------ | ------------------------------------------------------------------------------------- | -----: | -----: |
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 |  8.2KB |  3.5KB |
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
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               |  5.6KB |  2.5KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  6.0KB |  2.7KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **7.60M** |     **91.0K** |       **6.4K** |         **494** |           **40** |       **177** |
| @lukeed/diff (fast)      | 7.52M (0.99×) | 90.9K (1.00×) |   6.5K (1.02×) |     494 (1.00×) |      163 (4.03×) |   570 (3.22×) |
| @lukeed/diff (minimal)   | 7.54M (0.99×) | 91.0K (1.00×) |   6.5K (1.01×) |     495 (1.00×) |     3.27 (0.08×) |    54 (0.31×) |
| diff                     |  397K (0.05×) | 12.2K (0.13×) |    835 (0.13×) |      80 (0.16×) |          skipped |  3.08 (0.02×) |
| fast-diff                | 1.86M (0.25×) | 51.0K (0.56×) |   1.4K (0.22×) |      64 (0.13×) |          skipped |    18 (0.10×) |
| diff-match-patch         | 2.04M (0.27×) | 47.7K (0.52×) |   4.3K (0.66×) |     268 (0.54×) |          skipped |  9.59 (0.05×) |
| @sanity/diff-match-patch | 1.55M (0.20×) | 43.7K (0.48×) |   4.2K (0.66×) |     274 (0.56×) |          skipped |  9.78 (0.06×) |
| diff-match-patch-es      | 1.90M (0.25×) | 49.5K (0.54×) |   4.6K (0.72×) |     294 (0.59×) |          skipped |  9.91 (0.06×) |
| fast-myers-diff          | 1.37M (0.18×) | 43.2K (0.47×) |   1.7K (0.26×) |     106 (0.21×) |     1.01 (0.02×) |    19 (0.11×) |
| @jest/diff-sequences     | 4.84M (0.64×) | 56.8K (0.62×) |   2.0K (0.32×) |     146 (0.30×) |     1.17 (0.03×) |    23 (0.13×) |
| fast-array-diff          |  9.4K (0.00×) |    57 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  3.4K (0.00×) |    10 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  501K (0.07×) | 13.6K (0.15×) |    685 (0.11×) |      43 (0.09×) |          skipped |    17 (0.09×) |
| @jsonjoy.com/diff        | 1.81M (0.24×) | 18.9K (0.21×) |    629 (0.10×) |      36 (0.07×) |          skipped |    12 (0.07×) |

### chars: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **2.64M** |     **59.1K** |       **3.5K** |         **254** |           **30** |       **133** |
| @lukeed/diff (fast)      | 2.62M (0.99×) | 59.3K (1.00×) |   3.5K (1.00×) |     255 (1.00×) |      124 (4.08×) |   435 (3.27×) |
| @lukeed/diff (minimal)   | 2.66M (1.01×) | 58.7K (0.99×) |   3.5K (1.00×) |     254 (1.00×) |     2.47 (0.08×) |    43 (0.32×) |
| diff                     |  262K (0.10×) |  9.8K (0.17×) |    662 (0.19×) |      57 (0.22×) |          skipped |  4.46 (0.03×) |
| fast-diff                | 1.87M (0.71×) | 77.1K (1.30×) |   1.9K (0.54×) |      75 (0.30×) |          skipped |    25 (0.19×) |
| diff-match-patch         | 1.42M (0.54×) | 54.2K (0.92×) |   4.6K (1.30×) |     348 (1.37×) |          skipped |    23 (0.17×) |
| @sanity/diff-match-patch | 1.09M (0.41×) | 52.9K (0.90×) |   4.5K (1.29×) |     344 (1.36×) |          skipped |    24 (0.18×) |
| diff-match-patch-es      | 1.21M (0.46×) | 56.8K (0.96×) |   4.8K (1.38×) |     367 (1.45×) |          skipped |    24 (0.18×) |
| fast-myers-diff          |  658K (0.25×) | 14.5K (0.25×) |    525 (0.15×) |      29 (0.12×) |     0.63 (0.02×) |    12 (0.09×) |
| @jest/diff-sequences     | 2.92M (1.10×) | 21.2K (0.36×) |    890 (0.25×) |      50 (0.20×) |     0.96 (0.03×) |    20 (0.15×) |
| fast-array-diff          |  7.6K (0.00×) |    48 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 11.2K (0.00×) |    47 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  349K (0.13×) |  9.3K (0.16×) |    462 (0.13×) |      25 (0.10×) |          skipped |    12 (0.09×) |
| @jsonjoy.com/diff        | 1.54M (0.58×) | 36.9K (0.62×) |   1.2K (0.36×) |      61 (0.24×) |          skipped |    20 (0.15×) |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |           2 |           29 |            120 |             307 |           10,651 |         2,408 |
| @lukeed/diff (fast)      |           2 |           29 |            120 |             307 |           10,667 |         2,482 |
| @lukeed/diff (minimal)   |           2 |           29 |            120 |             307 |           10,525 |         2,390 |
| diff                     |           2 |           29 |            120 |             307 |           10,525 |         2,390 |
| fast-diff                |           2 |           29 |            120 |             307 |           10,563 |         2,390 |
| diff-match-patch         |           2 |           29 |            120 |             307 |           65,483 |         2,390 |
| @sanity/diff-match-patch |           2 |           29 |            120 |             307 |           65,483 |         2,390 |
| diff-match-patch-es      |           2 |           29 |            120 |             307 |           65,483 |         2,390 |
| fast-myers-diff          |           2 |           29 |            120 |             307 |           10,525 |         2,390 |
| @jest/diff-sequences     |           2 |           29 |            120 |             307 |           10,525 |         2,390 |
| fast-array-diff          |           2 |           29 |            120 |         timeout |          timeout |         2,390 |
| myers-diff               |           2 |           29 |        timeout |         timeout |          timeout |       invalid |
| mdiff                    |           2 |           29 |            120 |             307 |           10,525 |         2,390 |
| @jsonjoy.com/diff        |           2 |           29 |            120 |             307 |           10,525 |         2,390 |

### words: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |     **55.3K** |       **3.4K** |         **180** |           **81** |      **1.1K** |
| @lukeed/diff (fast)       | 56.5K (1.02×) |   3.4K (1.00×) |     181 (1.00×) |      183 (2.25×) |  2.2K (1.95×) |
| @lukeed/diff (minimal)    | 57.1K (1.03×) |   3.4K (1.01×) |     180 (1.00×) |       19 (0.23×) |  1.1K (1.00×) |
| diff                      | 11.6K (0.21×) |    907 (0.27×) |      48 (0.26×) |          skipped |    42 (0.04×) |
| diff (diffWordsWithSpace) | 18.9K (0.34×) |   1.5K (0.44×) |     101 (0.56×) |          skipped |    25 (0.02×) |
| fast-myers-diff           | 31.5K (0.57×) |   1.7K (0.51×) |      78 (0.43×) |     1.65 (0.02×) |   126 (0.11×) |
| @jest/diff-sequences      | 30.8K (0.56×) |   1.5K (0.44×) |      62 (0.35×) |     1.53 (0.02×) |   130 (0.11×) |
| fast-array-diff           |   215 (0.00×) |   5.05 (0.00×) |         skipped |          timeout |  2.14 (0.00×) |
| myers-diff                |   491 (0.01×) |        skipped |         timeout |          timeout |    60 (0.05×) |
| mdiff                     | 19.3K (0.35×) |   1.2K (0.34×) |      54 (0.30×) |     1.45 (0.02×) |   110 (0.10×) |
| @jsonjoy.com/diff         | 20.8K (0.38×) |   1.5K (0.43×) |      73 (0.40×) |     2.00 (0.02×) |   129 (0.11×) |

### words: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |     **35.2K** |       **2.2K** |         **116** |           **60** |       **872** |
| @lukeed/diff (fast)       | 35.3K (1.00×) |   2.2K (1.00×) |     116 (1.00×) |      135 (2.26×) |  1.6K (1.89×) |
| @lukeed/diff (minimal)    | 35.2K (1.00×) |   2.2K (1.00×) |     117 (1.01×) |       14 (0.23×) |   870 (1.00×) |
| diff                      | 11.6K (0.33×) |    901 (0.42×) |      44 (0.38×) |          skipped |    46 (0.05×) |
| diff (diffWordsWithSpace) | 17.9K (0.51×) |   1.4K (0.66×) |      94 (0.81×) |          skipped |    31 (0.04×) |
| fast-myers-diff           | 20.9K (0.59×) |   1.2K (0.53×) |      53 (0.46×) |     1.49 (0.02×) |   102 (0.12×) |
| @jest/diff-sequences      | 26.8K (0.76×) |   1.5K (0.69×) |      64 (0.55×) |     1.94 (0.03×) |   150 (0.17×) |
| fast-array-diff           |   184 (0.01×) |   4.52 (0.00×) |         skipped |          timeout |  2.22 (0.00×) |
| myers-diff                |  1.7K (0.05×) |        skipped |         timeout |          timeout |   171 (0.20×) |
| mdiff                     | 17.4K (0.49×) |   1.1K (0.49×) |      46 (0.40×) |     1.55 (0.03×) |   110 (0.13×) |
| @jsonjoy.com/diff         | 13.8K (0.39×) |    992 (0.46×) |      50 (0.43×) |     3.89 (0.06×) |   223 (0.26×) |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |           78 |            734 |             738 |           44,910 |         3,374 |
| @lukeed/diff (fast)       |           78 |            734 |             738 |           44,808 |         3,354 |
| @lukeed/diff (minimal)    |           78 |            734 |             738 |           44,808 |         3,374 |
| diff                      |   unverified |     unverified |      unverified |       unverified |    unverified |
| diff (diffWordsWithSpace) |           78 |            732 |             738 |           44,640 |         3,364 |
| fast-myers-diff           |           78 |            734 |             738 |           44,808 |         3,358 |
| @jest/diff-sequences      |           78 |            734 |             738 |           44,808 |         3,374 |
| fast-array-diff           |           78 |            734 |             738 |          timeout |         3,354 |
| myers-diff                |   unverified |     unverified |         timeout |          timeout |    unverified |
| mdiff                     |           78 |            734 |             738 |           44,808 |         3,362 |
| @jsonjoy.com/diff         |           78 |            734 |             722 |           44,728 |         3,344 |

### lines: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |           **202K** |             **6.1K** |              **2.0K** |              **951** |                         **92** |                 **46** |
| @lukeed/diff (fast)    |       204K (1.01×) |         6.0K (0.99×) |          2.2K (1.12×) |         1.6K (1.73×) |                     94 (1.03×) |             77 (1.67×) |
| @lukeed/diff (minimal) |       205K (1.01×) |         6.0K (0.99×) |          2.0K (1.02×) |          952 (1.00×) |                     92 (1.00×) |             12 (0.27×) |
| diff                   |      51.7K (0.26×) |         1.5K (0.25×) |            36 (0.02×) |         1.67 (0.00×) |                   5.11 (0.06×) |                skipped |
| diff-match-patch       |      53.9K (0.27×) |          895 (0.15×) |            69 (0.03×) |         2.61 (0.00×) |                   9.40 (0.10×) |                skipped |
| diff-match-patch-es    |      53.7K (0.27×) |          993 (0.16×) |            71 (0.04×) |         2.69 (0.00×) |                   9.80 (0.11×) |                skipped |
| fast-myers-diff        |       168K (0.83×) |         2.9K (0.47×) |           270 (0.14×) |           11 (0.01×) |                     32 (0.35×) |                skipped |
| @jest/diff-sequences   |       197K (0.97×) |         2.6K (0.43×) |           239 (0.12×) |           12 (0.01×) |                     33 (0.36×) |                skipped |
| fast-array-diff        |       3.9K (0.02×) |           16 (0.00×) |          1.35 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       1.2K (0.01×) |         1.85 (0.00×) |          1.11 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |       115K (0.57×) |         2.2K (0.36×) |           241 (0.12×) |         9.57 (0.01×) |                     27 (0.29×) |                skipped |
| @jsonjoy.com/diff      |       5.4K (0.03×) |           25 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      39.1K (0.19×) |          284 (0.05×) |           237 (0.12×) |          970 (1.02×) |                   5.18 (0.06×) |           4.10 (0.09×) |
| @vscode/diff           |       8.3K (0.04×) |          387 (0.06×) |            53 (0.03×) |              timeout |                   1.96 (0.02×) |                skipped |
| @vscode/diff (wasm)    |       6.2K (0.03×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |           **112K** |             **4.4K** |              **1.5K** |              **730** |                         **66** |                 **35** |
| @lukeed/diff (fast)    |       113K (1.01×) |         4.4K (1.00×) |          1.7K (1.12×) |         1.2K (1.68×) |                     69 (1.04×) |             57 (1.65×) |
| @lukeed/diff (minimal) |       111K (0.99×) |         4.4K (1.01×) |          1.5K (1.00×) |          731 (1.00×) |                     67 (1.02×) |           9.18 (0.26×) |
| diff                   |      43.1K (0.38×) |         1.5K (0.34×) |            45 (0.03×) |         2.49 (0.00×) |                   6.90 (0.10×) |                skipped |
| diff-match-patch       |      40.1K (0.36×) |         1.4K (0.32×) |           263 (0.17×) |           14 (0.02×) |                     28 (0.42×) |                skipped |
| diff-match-patch-es    |      45.1K (0.40×) |         1.5K (0.35×) |           279 (0.18×) |           14 (0.02×) |                     30 (0.45×) |                skipped |
| fast-myers-diff        |      75.7K (0.67×) |         1.7K (0.39×) |           188 (0.12×) |         7.55 (0.01×) |                     20 (0.30×) |                skipped |
| @jest/diff-sequences   |       102K (0.91×) |         2.0K (0.46×) |           243 (0.16×) |           13 (0.02×) |                     29 (0.44×) |                skipped |
| fast-array-diff        |       3.1K (0.03×) |           14 (0.00×) |          1.31 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       4.3K (0.04×) |           11 (0.00×) |          6.72 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |      65.8K (0.59×) |         1.6K (0.37×) |           206 (0.14×) |         8.17 (0.01×) |                     21 (0.31×) |                skipped |
| @jsonjoy.com/diff      |       8.9K (0.08×) |           41 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      28.0K (0.25×) |          211 (0.05×) |           189 (0.12×) |         1.0K (1.41×) |                   2.37 (0.04×) |           2.04 (0.06×) |
| @vscode/diff           |       8.5K (0.08×) |          455 (0.10×) |            63 (0.04×) |              timeout |                   2.88 (0.04×) |                skipped |
| @vscode/diff (wasm)    |       5.4K (0.05×) |                error |                 error |                error |                          error |                  error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |                 62 |                2,753 |                29,605 |              213,541 |                        115,503 |                731,740 |
| @lukeed/diff (fast)    |                 62 |                2,753 |                29,605 |              213,493 |                        115,503 |                731,740 |
| @lukeed/diff (minimal) |                 62 |                2,753 |                29,605 |              213,541 |                        115,503 |                731,740 |
| diff                   |                 62 |                2,753 |                29,605 |              213,579 |                        115,503 |                731,740 |
| diff-match-patch       |                 62 |                2,753 |                29,605 |              213,515 |                        115,399 |              5,900,012 |
| diff-match-patch-es    |                 62 |                2,753 |                29,605 |              213,515 |                        115,399 |              5,900,012 |
| fast-myers-diff        |                 62 |                2,753 |                29,605 |              213,515 |                        115,503 |                731,960 |
| @jest/diff-sequences   |                 62 |                2,753 |                29,463 |              213,645 |                        115,503 |                731,810 |
| fast-array-diff        |                 62 |                2,753 |                29,463 |              213,589 |                        timeout |                timeout |
| myers-diff             |                 62 |                2,753 |                29,463 |              213,645 |                        timeout |                timeout |
| mdiff                  |                 62 |                2,753 |                29,463 |              213,645 |                        115,399 |                731,808 |
| @jsonjoy.com/diff      |                 62 |                2,945 |                33,647 |              timeout |                        timeout |                timeout |
| difflib                |                 62 |                2,753 |                29,663 |              215,209 |                        115,849 |                739,302 |
| @vscode/diff           |                 62 |                1,529 |                18,505 |              timeout |                         65,345 |                468,692 |
| @vscode/diff (wasm)    |                 62 |                error |                 error |                error |                          error |                  error |
