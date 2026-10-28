# Benchmarks

Apple M1 Max, 64 GB. Bun 1.4.4 and Node v26.12.1. [mitata](https://github.com/evanwashere/mitata) 1.0.34. Each library runs with its defaults.

```sh
bun bench verify  # check every library's output, write results/verify.json
bun bench build   # bundle scripts/run.ts for node
bun bench run     # mitata in bun, then node
bun bench memory  # bytes allocated per call, in node
bun bench report  # print these tables from results/
bun bench size    # bundle sizes
bun bench all     # verify, build, run, memory, report
```

`bench/` is its own workspace. The competitor libraries are its dev dependencies, so the root package stays free of them. Runnable entry points live in `scripts/`. Shared modules (`fixtures.ts`, `libs.ts`) stay at the top.

## Method

- **Inputs:** prose comes from a Project Gutenberg book, with seeded random edits. Code comes from TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. Every runtime gets the same inputs. See `fixtures.ts`.
- **Checks:** `scripts/verify.ts` runs each library once per case in a child process, with a 20s limit. It turns the output into edit ranges and confirms they turn `a` into `b`. "Cost" is the number of UTF-16 units marked as changed, so lower is better. When the edits are the same size, the cost should be the same for every library.
- **Memory:** `scripts/memory.ts` runs each library and case in its own Node process, with `--expose-gc` and a fixed 256MB young space so no GC runs during a measured call. After a warm-up, it records `heapUsed + arrayBuffers` before and after one call, takes the median of 7 calls, and subtracts the cost of measuring an empty call. The number is every byte the call allocates, typed arrays and the result included. Bun has no matching counter, so this is Node only. Array libraries are charged for splitting the text, as in the timing runs.
- **Timing:** a case is skipped for a library if one call takes over 1s, times out, or errors. Every case is warmed up before mitata runs.
- **Array libraries:** libraries that diff arrays (`fast-myers-diff`, `@jest/diff-sequences`, `fast-array-diff`, `mdiff`, `difflib`) get the same tokens as `@lukeed/diff`. The time to split the text is included.
- **`diff`:** `diffWords` takes whitespace in unchanged text from the new string, so it is not an exact a→b script. `diffWordsWithSpace` is exact, and it is listed apart.
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend panics with "capacity overflow" on every case above 100 lines.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `@lukeed/diff (auto)`: above 1× is faster, below 1× is slower. `@lukeed/diff` appears once for each mode.

## Size

| library                  | import                                                                                |    min | min+gz |
| ------------------------ | ------------------------------------------------------------------------------------- | -----: | -----: |
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 | 10.6KB |  4.0KB |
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
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               |  7.3KB |  3.0KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  7.3KB |  3.0KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **7.72M** |      **149K** |      **10.2K** |         **891** |           **40** |       **176** |
| @lukeed/diff (fast)      | 7.63M (0.99×) |  150K (1.01×) |  10.3K (1.01×) |     888 (1.00×) |      162 (4.10×) |   564 (3.20×) |
| @lukeed/diff (minimal)   | 7.62M (0.99×) |  149K (1.01×) |  10.3K (1.01×) |     887 (1.00×) |     3.26 (0.08×) |    54 (0.31×) |
| diff                     |  395K (0.05×) | 12.2K (0.08×) |    833 (0.08×) |      80 (0.09×) |          skipped |  3.14 (0.02×) |
| fast-diff                | 1.86M (0.24×) | 51.2K (0.34×) |   1.4K (0.13×) |      64 (0.07×) |          skipped |    18 (0.10×) |
| diff-match-patch         | 2.04M (0.26×) | 48.6K (0.33×) |   4.3K (0.42×) |     268 (0.30×) |          skipped |  9.57 (0.05×) |
| @sanity/diff-match-patch | 1.57M (0.20×) | 44.0K (0.30×) |   4.2K (0.42×) |     276 (0.31×) |          skipped |  9.74 (0.06×) |
| diff-match-patch-es      | 1.89M (0.25×) | 49.6K (0.33×) |   4.7K (0.46×) |     300 (0.34×) |          skipped |  9.78 (0.06×) |
| fast-myers-diff          | 1.38M (0.18×) | 43.5K (0.29×) |   1.7K (0.17×) |     105 (0.12×) |     1.02 (0.03×) |    19 (0.11×) |
| @jest/diff-sequences     | 5.46M (0.71×) | 56.4K (0.38×) |   2.0K (0.20×) |     145 (0.16×) |     1.16 (0.03×) |    23 (0.13×) |
| fast-array-diff          |  9.4K (0.00×) |    56 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  3.2K (0.00×) |    11 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  499K (0.06×) | 13.4K (0.09×) |    688 (0.07×) |      43 (0.05×) |          skipped |    17 (0.09×) |
| @jsonjoy.com/diff        | 1.83M (0.24×) | 15.9K (0.11×) |    556 (0.05×) |      33 (0.04×) |          skipped |    10 (0.06×) |

### chars: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **2.66M** |     **89.2K** |       **6.1K** |         **490** |           **30** |       **131** |
| @lukeed/diff (fast)      | 2.67M (1.00×) | 89.6K (1.00×) |   6.0K (0.99×) |     495 (1.01×) |      123 (4.10×) |   426 (3.26×) |
| @lukeed/diff (minimal)   | 2.67M (1.00×) | 89.3K (1.00×) |   6.0K (0.98×) |     493 (1.01×) |     2.45 (0.08×) |    42 (0.32×) |
| diff                     |  257K (0.10×) |  9.8K (0.11×) |    662 (0.11×) |      57 (0.12×) |          skipped |  4.44 (0.03×) |
| fast-diff                | 1.83M (0.69×) | 76.5K (0.86×) |   1.9K (0.31×) |      72 (0.15×) |          skipped |    25 (0.19×) |
| diff-match-patch         | 1.40M (0.53×) | 53.8K (0.60×) |   4.5K (0.74×) |     339 (0.69×) |          skipped |    23 (0.17×) |
| @sanity/diff-match-patch | 1.09M (0.41×) | 52.9K (0.59×) |   4.4K (0.73×) |     342 (0.70×) |          skipped |    24 (0.18×) |
| diff-match-patch-es      | 1.21M (0.46×) | 56.6K (0.63×) |   4.8K (0.79×) |     368 (0.75×) |          skipped |    24 (0.18×) |
| fast-myers-diff          |  649K (0.24×) | 14.3K (0.16×) |    512 (0.08×) |      29 (0.06×) |     0.62 (0.02×) |    12 (0.09×) |
| @jest/diff-sequences     | 2.82M (1.06×) | 20.9K (0.23×) |    868 (0.14×) |      50 (0.10×) |     0.95 (0.03×) |    19 (0.15×) |
| fast-array-diff          |  7.5K (0.00×) |    48 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 11.3K (0.00×) |    47 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  349K (0.13×) |  9.3K (0.10×) |    458 (0.08×) |      25 (0.05×) |          skipped |    12 (0.09×) |
| @jsonjoy.com/diff        | 1.54M (0.58×) | 36.5K (0.41×) |   1.2K (0.20×) |      60 (0.12×) |          skipped |    20 (0.15×) |

### chars: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |   **656 B** |   **8.4 KB** |      **80 KB** |     **1.05 MB** |      **1.53 MB** |    **226 KB** |
| @lukeed/diff (fast)      |       656 B |       8.4 KB |          80 KB |         1.05 MB |          1.53 MB |        229 KB |
| @lukeed/diff (minimal)   |       656 B |       8.4 KB |          80 KB |         1.05 MB |          1.53 MB |        228 KB |
| diff                     |      8.8 KB |       151 KB |        2.37 MB |         32.0 MB |          skipped |      189.5 MB |
| fast-diff                |      1.6 KB |        34 KB |        1.42 MB |         34.0 MB |          skipped |       2.97 MB |
| diff-match-patch         |      1.8 KB |        42 KB |         381 KB |         3.60 MB |          skipped |       4.38 MB |
| @sanity/diff-match-patch |      3.5 KB |        67 KB |         440 KB |         4.31 MB |          skipped |       5.37 MB |
| diff-match-patch-es      |      2.1 KB |        34 KB |         371 KB |         4.51 MB |          skipped |       3.38 MB |
| fast-myers-diff          |      3.2 KB |        13 KB |         138 KB |         4.02 MB |          5.85 MB |        449 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |          13 KB |           24 KB |           623 KB |        138 KB |
| fast-array-diff          |      630 KB |      46.3 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      32.2 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       205 KB |        3.36 MB |         57.4 MB |          skipped |       1.13 MB |
| @jsonjoy.com/diff        |      1.5 KB |        78 KB |        2.71 MB |         52.9 MB |          skipped |       2.88 MB |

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
| @lukeed/diff (auto)       |     **78.0K** |       **4.3K** |         **214** |           **82** |      **1.2K** |
| @lukeed/diff (fast)       | 79.1K (1.01×) |   4.3K (1.01×) |     215 (1.00×) |      193 (2.34×) |  2.3K (1.98×) |
| @lukeed/diff (minimal)    | 78.9K (1.01×) |   4.3K (1.00×) |     214 (1.00×) |       19 (0.23×) |  1.2K (1.00×) |
| diff                      | 11.4K (0.15×) |    907 (0.21×) |      48 (0.22×) |          skipped |    42 (0.04×) |
| diff (diffWordsWithSpace) | 19.2K (0.25×) |   1.5K (0.34×) |     101 (0.47×) |          skipped |    25 (0.02×) |
| fast-myers-diff           | 31.3K (0.40×) |   1.7K (0.40×) |      78 (0.36×) |     1.64 (0.02×) |   126 (0.11×) |
| @jest/diff-sequences      | 30.4K (0.39×) |   1.5K (0.34×) |      61 (0.29×) |     1.52 (0.02×) |   127 (0.11×) |
| fast-array-diff           |   214 (0.00×) |   5.03 (0.00×) |         skipped |          timeout |  2.13 (0.00×) |
| myers-diff                |   473 (0.01×) |        skipped |         timeout |          timeout |    61 (0.05×) |
| mdiff                     | 19.4K (0.25×) |   1.2K (0.27×) |      55 (0.25×) |     1.45 (0.02×) |   110 (0.10×) |
| @jsonjoy.com/diff         | 20.9K (0.27×) |   1.5K (0.34×) |      73 (0.34×) |     2.00 (0.02×) |   130 (0.11×) |

### words: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |     **48.1K** |       **2.7K** |         **145** |           **61** |       **870** |
| @lukeed/diff (fast)       | 47.8K (0.99×) |   2.7K (1.00×) |     146 (1.00×) |      143 (2.33×) |  1.7K (1.92×) |
| @lukeed/diff (minimal)    | 48.1K (1.00×) |   2.7K (1.00×) |     145 (1.00×) |       14 (0.23×) |   871 (1.00×) |
| diff                      | 11.4K (0.24×) |    900 (0.33×) |      44 (0.30×) |          skipped |    46 (0.05×) |
| diff (diffWordsWithSpace) | 17.8K (0.37×) |   1.4K (0.52×) |      92 (0.64×) |          skipped |    31 (0.04×) |
| fast-myers-diff           | 20.4K (0.42×) |   1.1K (0.42×) |      52 (0.36×) |     1.48 (0.02×) |   102 (0.12×) |
| @jest/diff-sequences      | 26.5K (0.55×) |   1.5K (0.54×) |      62 (0.43×) |     1.94 (0.03×) |   150 (0.17×) |
| fast-array-diff           |   181 (0.00×) |   4.48 (0.00×) |         skipped |          timeout |  2.24 (0.00×) |
| myers-diff                |  1.7K (0.03×) |        skipped |         timeout |          timeout |   169 (0.19×) |
| mdiff                     | 17.0K (0.35×) |   1.1K (0.38×) |      46 (0.32×) |     1.54 (0.03×) |   108 (0.12×) |
| @jsonjoy.com/diff         | 13.7K (0.29×) |   1.0K (0.37×) |      50 (0.35×) |     3.86 (0.06×) |   220 (0.25×) |

### words: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |    **23 KB** |     **295 KB** |     **5.31 MB** |      **3.83 MB** |    **229 KB** |
| @lukeed/diff (fast)       |        23 KB |         295 KB |         5.31 MB |          3.81 MB |        226 KB |
| @lukeed/diff (minimal)    |        23 KB |         295 KB |         5.31 MB |          3.82 MB |        229 KB |
| diff                      |       195 KB |        2.31 MB |         46.4 MB |          skipped |       18.5 MB |
| diff (diffWordsWithSpace) |       113 KB |        1.17 MB |         17.3 MB |          skipped |       27.0 MB |
| fast-myers-diff           |        47 KB |         573 KB |         11.1 MB |          5.12 MB |        351 KB |
| @jest/diff-sequences      |        36 KB |         482 KB |         8.66 MB |          2.88 MB |        124 KB |
| fast-array-diff           |      16.0 MB |       106.7 MB |         skipped |          timeout |      126.9 MB |
| myers-diff                |      1.09 MB |        skipped |         timeout |          timeout |       6.00 MB |
| mdiff                     |       103 KB |        1.42 MB |         30.2 MB |          12.6 MB |        478 KB |
| @jsonjoy.com/diff         |       104 KB |        1.13 MB |         21.3 MB |          17.8 MB |       1.39 MB |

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
| @lukeed/diff (auto)    |           **209K** |             **6.3K** |              **2.0K** |              **960** |                         **91** |                 **46** |
| @lukeed/diff (fast)    |       211K (1.01×) |         6.3K (1.01×) |          2.3K (1.13×) |         1.7K (1.74×) |                     95 (1.04×) |             77 (1.66×) |
| @lukeed/diff (minimal) |       211K (1.01×) |         6.3K (1.00×) |          2.0K (1.01×) |          960 (1.00×) |                     91 (1.00×) |             12 (0.26×) |
| diff                   |      51.1K (0.24×) |         1.5K (0.24×) |            37 (0.02×) |         1.73 (0.00×) |                   5.25 (0.06×) |                skipped |
| diff-match-patch       |      54.2K (0.26×) |          904 (0.14×) |            72 (0.04×) |         2.68 (0.00×) |                   9.57 (0.10×) |                skipped |
| diff-match-patch-es    |      56.3K (0.27×) |          990 (0.16×) |            71 (0.04×) |         2.65 (0.00×) |                   9.63 (0.11×) |                skipped |
| fast-myers-diff        |       169K (0.81×) |         2.9K (0.46×) |           268 (0.13×) |           10 (0.01×) |                     31 (0.35×) |                skipped |
| @jest/diff-sequences   |       198K (0.95×) |         2.6K (0.41×) |           237 (0.12×) |           12 (0.01×) |                     33 (0.36×) |                skipped |
| fast-array-diff        |       3.9K (0.02×) |           16 (0.00×) |          1.34 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       1.2K (0.01×) |         1.83 (0.00×) |          1.13 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |       116K (0.55×) |         2.2K (0.35×) |           239 (0.12×) |         9.55 (0.01×) |                     26 (0.29×) |                skipped |
| @jsonjoy.com/diff      |       4.1K (0.02×) |           18 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      38.8K (0.19×) |          285 (0.05×) |           238 (0.12×) |          967 (1.01×) |                   5.20 (0.06×) |           4.11 (0.09×) |
| @vscode/diff           |       8.4K (0.04×) |          392 (0.06×) |            53 (0.03×) |              timeout |                   1.94 (0.02×) |                skipped |
| @vscode/diff (wasm)    |       6.1K (0.03×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |           **120K** |             **4.9K** |              **1.6K** |              **729** |                         **69** |                 **35** |
| @lukeed/diff (fast)    |       124K (1.03×) |         4.9K (0.99×) |          1.8K (1.15×) |         1.2K (1.69×) |                     72 (1.04×) |             59 (1.69×) |
| @lukeed/diff (minimal) |       124K (1.03×) |         4.9K (1.00×) |          1.6K (1.01×) |          731 (1.00×) |                     69 (0.99×) |           9.17 (0.26×) |
| diff                   |      43.0K (0.36×) |         1.5K (0.30×) |            46 (0.03×) |         2.48 (0.00×) |                   6.90 (0.10×) |                skipped |
| diff-match-patch       |      40.1K (0.33×) |         1.4K (0.29×) |           266 (0.17×) |           14 (0.02×) |                     28 (0.40×) |                skipped |
| diff-match-patch-es    |      44.9K (0.37×) |         1.6K (0.32×) |           279 (0.18×) |           15 (0.02×) |                     30 (0.43×) |                skipped |
| fast-myers-diff        |      73.4K (0.61×) |         1.7K (0.34×) |           187 (0.12×) |         7.47 (0.01×) |                     20 (0.29×) |                skipped |
| @jest/diff-sequences   |      99.9K (0.83×) |         2.0K (0.41×) |           240 (0.15×) |           13 (0.02×) |                     29 (0.42×) |                skipped |
| fast-array-diff        |       3.1K (0.03×) |           14 (0.00×) |          1.33 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       4.3K (0.04×) |           11 (0.00×) |          6.69 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |      64.7K (0.54×) |         1.6K (0.33×) |           203 (0.13×) |         8.10 (0.01×) |                     20 (0.30×) |                skipped |
| @jsonjoy.com/diff      |       8.8K (0.07×) |           41 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      27.9K (0.23×) |          210 (0.04×) |           190 (0.12×) |         1.0K (1.41×) |                   2.39 (0.03×) |           2.05 (0.06×) |
| @vscode/diff           |       7.6K (0.06×) |          455 (0.09×) |            63 (0.04×) |              timeout |                   2.85 (0.04×) |                skipped |
| @vscode/diff (wasm)    |       5.4K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |          **10 KB** |           **180 KB** |            **471 KB** |           **479 KB** |                    **9.58 MB** |            **12.1 MB** |
| @lukeed/diff (fast)    |              10 KB |               180 KB |                466 KB |               469 KB |                        9.67 MB |                12.1 MB |
| @lukeed/diff (minimal) |              10 KB |               180 KB |                471 KB |               496 KB |                        9.67 MB |                12.1 MB |
| diff                   |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| diff-match-patch       |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es    |              47 KB |              1.54 MB |               9.86 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff        |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                skipped |
| @jest/diff-sequences   |              12 KB |               251 KB |                274 KB |               363 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff        |            1.40 MB |             124.7 MB |               46.3 MB |              skipped |                        timeout |                timeout |
| myers-diff             |             458 KB |             147.9 MB |              223.7 MB |              skipped |                        timeout |                timeout |
| mdiff                  |              22 KB |               608 KB |                887 KB |              1.07 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff      |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib                |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.7 MB |
| @vscode/diff           |             586 KB |              2.99 MB |               21.1 MB |              timeout |                       128.6 MB |                skipped |
| @vscode/diff (wasm)    |              22 KB |                error |                 error |                error |                          error |                  error |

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
