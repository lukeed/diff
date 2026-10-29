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
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 | 11.9KB |  4.5KB |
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
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               |  8.5KB |  3.4KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  7.3KB |  3.0KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **8.08M** |      **144K** |      **10.3K** |         **933** |           **42** |       **185** |
| @lukeed/diff (fast)      | 8.05M (1.00×) |  146K (1.01×) |  10.4K (1.01×) |     925 (0.99×) |      169 (4.04×) |   592 (3.20×) |
| @lukeed/diff (minimal)   | 8.00M (0.99×) |  147K (1.02×) |  10.5K (1.02×) |     941 (1.01×) |     3.46 (0.08×) |    58 (0.31×) |
| diff                     |  415K (0.05×) | 12.7K (0.09×) |    866 (0.08×) |      84 (0.09×) |          skipped |  3.31 (0.02×) |
| fast-diff                | 1.97M (0.24×) | 53.5K (0.37×) |   1.4K (0.14×) |      67 (0.07×) |          skipped |    19 (0.10×) |
| diff-match-patch         | 2.15M (0.27×) | 49.8K (0.35×) |   4.4K (0.43×) |     281 (0.30×) |          skipped |    10 (0.05×) |
| @sanity/diff-match-patch | 1.63M (0.20×) | 45.7K (0.32×) |   4.4K (0.43×) |     290 (0.31×) |          skipped |    10 (0.06×) |
| diff-match-patch-es      | 1.99M (0.25×) | 51.1K (0.35×) |   4.8K (0.47×) |     284 (0.30×) |          skipped |    10 (0.06×) |
| fast-myers-diff          | 1.46M (0.18×) | 45.4K (0.31×) |   1.8K (0.17×) |     111 (0.12×) |     1.07 (0.03×) |    20 (0.11×) |
| @jest/diff-sequences     | 5.66M (0.70×) | 59.1K (0.41×) |   2.2K (0.21×) |     152 (0.16×) |     1.21 (0.03×) |    24 (0.13×) |
| fast-array-diff          |  9.5K (0.00×) |    57 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  3.4K (0.00×) |    11 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  522K (0.06×) | 14.0K (0.10×) |    721 (0.07×) |      45 (0.05×) |          skipped |    18 (0.10×) |
| @jsonjoy.com/diff        | 1.84M (0.23×) | 16.7K (0.12×) |    577 (0.06×) |      35 (0.04×) |          skipped |    11 (0.06×) |

### chars: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **2.70M** |     **91.9K** |       **6.2K** |         **517** |           **32** |       **138** |
| @lukeed/diff (fast)      | 2.71M (1.00×) | 92.0K (1.00×) |   6.2K (1.00×) |     520 (1.01×) |      129 (4.05×) |   453 (3.28×) |
| @lukeed/diff (minimal)   | 2.73M (1.01×) | 91.0K (0.99×) |   6.2K (1.00×) |     522 (1.01×) |     2.65 (0.08×) |    44 (0.32×) |
| diff                     |  271K (0.10×) | 10.1K (0.11×) |    697 (0.11×) |      61 (0.12×) |          skipped |  4.70 (0.03×) |
| fast-diff                | 1.95M (0.72×) | 81.3K (0.89×) |   2.0K (0.32×) |      77 (0.15×) |          skipped |    26 (0.19×) |
| diff-match-patch         | 1.49M (0.55×) | 55.9K (0.61×) |   4.7K (0.76×) |     360 (0.70×) |          skipped |    24 (0.18×) |
| @sanity/diff-match-patch | 1.13M (0.42×) | 55.3K (0.60×) |   4.7K (0.75×) |     360 (0.70×) |          skipped |    25 (0.18×) |
| diff-match-patch-es      | 1.28M (0.47×) | 59.4K (0.65×) |   5.1K (0.82×) |     393 (0.76×) |          skipped |    25 (0.18×) |
| fast-myers-diff          |  685K (0.25×) | 15.2K (0.17×) |    551 (0.09×) |      31 (0.06×) |     0.66 (0.02×) |    12 (0.09×) |
| @jest/diff-sequences     | 3.06M (1.13×) | 22.2K (0.24×) |    925 (0.15×) |      52 (0.10×) |     1.01 (0.03×) |    21 (0.15×) |
| fast-array-diff          |  7.8K (0.00×) |    50 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 11.7K (0.00×) |    49 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  365K (0.13×) |  9.8K (0.11×) |    487 (0.08×) |      26 (0.05×) |          skipped |    13 (0.09×) |
| @jsonjoy.com/diff        | 1.63M (0.60×) | 38.5K (0.42×) |   1.3K (0.21×) |      62 (0.12×) |          skipped |    21 (0.15×) |

### chars: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |   **656 B** |   **8.4 KB** |      **80 KB** |     **1.05 MB** |      **1.53 MB** |    **226 KB** |
| @lukeed/diff (fast)      |       656 B |       8.4 KB |          80 KB |         1.05 MB |          1.53 MB |        229 KB |
| @lukeed/diff (minimal)   |       656 B |       8.4 KB |          80 KB |         1.05 MB |          1.53 MB |        228 KB |
| diff                     |      8.8 KB |       151 KB |        2.37 MB |         32.0 MB |          skipped |      189.5 MB |
| fast-diff                |      1.6 KB |        34 KB |        1.42 MB |         34.0 MB |          skipped |       2.97 MB |
| diff-match-patch         |      1.8 KB |        42 KB |         381 KB |         3.60 MB |          skipped |       4.38 MB |
| @sanity/diff-match-patch |      3.5 KB |        67 KB |         440 KB |         4.31 MB |          skipped |       4.96 MB |
| diff-match-patch-es      |      2.1 KB |        34 KB |         371 KB |         4.51 MB |          skipped |       3.38 MB |
| fast-myers-diff          |      3.2 KB |        13 KB |         138 KB |         4.02 MB |          6.08 MB |        449 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |          13 KB |           24 KB |           623 KB |        138 KB |
| fast-array-diff          |      630 KB |      46.4 MB |       222.6 MB |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      32.2 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       204 KB |        3.36 MB |         57.4 MB |          skipped |       1.27 MB |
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
| @lukeed/diff (auto)       |     **79.0K** |       **4.6K** |         **227** |           **86** |      **1.2K** |
| @lukeed/diff (fast)       | 80.3K (1.02×) |   4.4K (0.97×) |     224 (0.99×) |      199 (2.32×) |  2.3K (1.93×) |
| @lukeed/diff (minimal)    | 80.3K (1.02×) |   4.4K (0.96×) |     224 (0.99×) |       20 (0.23×) |  1.2K (1.00×) |
| diff                      | 11.8K (0.15×) |    937 (0.20×) |      50 (0.22×) |          skipped |    45 (0.04×) |
| diff (diffWordsWithSpace) | 20.0K (0.25×) |   1.6K (0.34×) |     106 (0.47×) |          skipped |    26 (0.02×) |
| fast-myers-diff           | 33.0K (0.42×) |   1.8K (0.40×) |      84 (0.37×) |     1.75 (0.02×) |   133 (0.11×) |
| @jest/diff-sequences      | 32.4K (0.41×) |   1.6K (0.34×) |      66 (0.29×) |     1.61 (0.02×) |   134 (0.11×) |
| fast-array-diff           |   217 (0.00×) |   5.14 (0.00×) |         skipped |          timeout |  2.19 (0.00×) |
| myers-diff                |   488 (0.01×) |        skipped |         timeout |          timeout |    60 (0.05×) |
| mdiff                     | 20.5K (0.26×) |   1.2K (0.26×) |      57 (0.25×) |     1.54 (0.02×) |   118 (0.10×) |
| @jsonjoy.com/diff         | 22.0K (0.28×) |   1.5K (0.34×) |      76 (0.34×) |     2.10 (0.02×) |   137 (0.11×) |

### words: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |     **50.9K** |       **2.8K** |         **150** |           **65** |       **883** |
| @lukeed/diff (fast)       | 50.1K (0.99×) |   2.8K (0.99×) |     151 (1.01×) |      150 (2.32×) |  1.7K (1.92×) |
| @lukeed/diff (minimal)    | 50.8K (1.00×) |   2.8K (1.00×) |     152 (1.01×) |       15 (0.23×) |   896 (1.02×) |
| diff                      | 12.2K (0.24×) |    947 (0.34×) |      46 (0.30×) |          skipped |    50 (0.06×) |
| diff (diffWordsWithSpace) | 18.8K (0.37×) |   1.5K (0.53×) |      98 (0.65×) |          skipped |    34 (0.04×) |
| fast-myers-diff           | 22.0K (0.43×) |   1.2K (0.44×) |      56 (0.37×) |     1.56 (0.02×) |   108 (0.12×) |
| @jest/diff-sequences      | 28.2K (0.55×) |   1.6K (0.56×) |      66 (0.44×) |     2.04 (0.03×) |   159 (0.18×) |
| fast-array-diff           |   190 (0.00×) |   4.67 (0.00×) |         skipped |          timeout |  2.33 (0.00×) |
| myers-diff                |  1.7K (0.03×) |        skipped |         timeout |          timeout |   176 (0.20×) |
| mdiff                     | 18.3K (0.36×) |   1.1K (0.40×) |      49 (0.33×) |     1.62 (0.03×) |   113 (0.13×) |
| @jsonjoy.com/diff         | 14.8K (0.29×) |   1.1K (0.38×) |      53 (0.35×) |     4.05 (0.06×) |   232 (0.26×) |

### words: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |    **23 KB** |     **291 KB** |     **5.29 MB** |      **3.84 MB** |    **229 KB** |
| @lukeed/diff (fast)       |        23 KB |         291 KB |         5.29 MB |          3.83 MB |        227 KB |
| @lukeed/diff (minimal)    |        23 KB |         291 KB |         5.29 MB |          3.84 MB |        229 KB |
| diff                      |       195 KB |        2.31 MB |         46.4 MB |          skipped |       18.5 MB |
| diff (diffWordsWithSpace) |       113 KB |        1.17 MB |         17.3 MB |          skipped |       27.0 MB |
| fast-myers-diff           |        47 KB |         573 KB |         11.1 MB |          5.12 MB |        351 KB |
| @jest/diff-sequences      |        36 KB |         482 KB |         8.66 MB |          2.88 MB |        124 KB |
| fast-array-diff           |      15.8 MB |       106.7 MB |         skipped |          timeout |      126.7 MB |
| myers-diff                |      1.09 MB |        skipped |         timeout |          timeout |       6.00 MB |
| mdiff                     |       103 KB |        1.42 MB |         30.2 MB |          12.6 MB |        540 KB |
| @jsonjoy.com/diff         |       104 KB |        1.13 MB |         21.3 MB |          17.7 MB |       1.39 MB |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |           78 |            732 |             738 |           44,782 |         3,370 |
| @lukeed/diff (fast)       |           78 |            732 |             738 |           44,640 |         3,352 |
| @lukeed/diff (minimal)    |           78 |            732 |             738 |           44,640 |         3,370 |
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
| @lukeed/diff (auto)    |           **212K** |             **6.7K** |              **2.1K** |             **1.0K** |                         **89** |                 **48** |
| @lukeed/diff (fast)    |       218K (1.03×) |         6.8K (1.00×) |          2.4K (1.11×) |         1.7K (1.70×) |                     99 (1.10×) |             79 (1.65×) |
| @lukeed/diff (minimal) |       217K (1.02×) |         6.8K (1.01×) |          2.1K (1.00×) |         1.0K (1.00×) |                     94 (1.05×) |             13 (0.27×) |
| @lukeed/diff (file)    |       216K (1.02×) |         5.4K (0.80×) |          1.1K (0.51×) |          166 (0.16×) |                     75 (0.84×) |             33 (0.69×) |
| diff                   |      54.2K (0.26×) |         1.6K (0.24×) |            39 (0.02×) |         1.79 (0.00×) |                   5.46 (0.06×) |                skipped |
| diff-match-patch       |      57.8K (0.27×) |          936 (0.14×) |            75 (0.04×) |         2.77 (0.00×) |                   9.68 (0.11×) |                skipped |
| diff-match-patch-es    |      58.7K (0.28×) |         1.0K (0.16×) |            73 (0.03×) |         2.68 (0.00×) |                   9.89 (0.11×) |                skipped |
| fast-myers-diff        |       180K (0.85×) |         3.2K (0.47×) |           286 (0.14×) |           11 (0.01×) |                     33 (0.37×) |                skipped |
| @jest/diff-sequences   |       210K (0.99×) |         2.8K (0.41×) |           256 (0.12×) |           12 (0.01×) |                     35 (0.39×) |                skipped |
| fast-array-diff        |       4.0K (0.02×) |           17 (0.00×) |          1.36 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       1.2K (0.01×) |         1.95 (0.00×) |          1.15 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |       121K (0.57×) |         2.3K (0.35×) |           251 (0.12×) |           10 (0.01×) |                     28 (0.31×) |                skipped |
| @jsonjoy.com/diff      |       4.4K (0.02×) |           19 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      40.6K (0.19×) |          295 (0.04×) |           243 (0.11×) |          981 (0.97×) |                   5.45 (0.06×) |           4.45 (0.09×) |
| @vscode/diff           |       8.8K (0.04×) |          418 (0.06×) |            55 (0.03×) |              timeout |                   2.01 (0.02×) |                skipped |
| @vscode/diff (wasm)    |       6.6K (0.03×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |           **130K** |             **5.2K** |              **1.7K** |              **779** |                         **73** |                 **37** |
| @lukeed/diff (fast)    |       130K (1.00×) |         5.1K (0.99×) |          1.8K (1.10×) |         1.3K (1.70×) |                     74 (1.01×) |             62 (1.68×) |
| @lukeed/diff (minimal) |       131K (1.01×) |         5.2K (1.00×) |          1.7K (1.00×) |          775 (1.00×) |                     73 (1.00×) |           9.71 (0.26×) |
| @lukeed/diff (file)    |       128K (0.99×) |         4.3K (0.82×) |           839 (0.50×) |          139 (0.18×) |                     60 (0.81×) |             25 (0.67×) |
| diff                   |      45.5K (0.35×) |         1.6K (0.31×) |            48 (0.03×) |         2.68 (0.00×) |                   7.39 (0.10×) |                skipped |
| diff-match-patch       |      41.9K (0.32×) |         1.4K (0.28×) |           276 (0.17×) |           14 (0.02×) |                     29 (0.40×) |                skipped |
| diff-match-patch-es    |      47.2K (0.36×) |         1.6K (0.32×) |           290 (0.17×) |           15 (0.02×) |                     30 (0.41×) |                skipped |
| fast-myers-diff        |      78.0K (0.60×) |         1.8K (0.35×) |           199 (0.12×) |         7.73 (0.01×) |                     21 (0.28×) |                skipped |
| @jest/diff-sequences   |       105K (0.81×) |         2.1K (0.41×) |           255 (0.15×) |           13 (0.02×) |                     30 (0.41×) |                skipped |
| fast-array-diff        |       3.2K (0.02×) |           15 (0.00×) |          1.37 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       4.4K (0.03×) |           12 (0.00×) |          7.07 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |      68.0K (0.52×) |         1.7K (0.33×) |           214 (0.13×) |         8.52 (0.01×) |                     21 (0.29×) |                skipped |
| @jsonjoy.com/diff      |       9.3K (0.07×) |           43 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      29.7K (0.23×) |          218 (0.04×) |           197 (0.12×) |         1.1K (1.39×) |                   2.56 (0.03×) |           2.19 (0.06×) |
| @vscode/diff           |       8.0K (0.06×) |          471 (0.09×) |            67 (0.04×) |              timeout |                   3.01 (0.04×) |                skipped |
| @vscode/diff (wasm)    |       5.7K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |          **10 KB** |           **180 KB** |            **466 KB** |           **501 KB** |                    **9.57 MB** |            **12.1 MB** |
| @lukeed/diff (fast)    |              10 KB |               180 KB |                488 KB |               469 KB |                        9.58 MB |                12.1 MB |
| @lukeed/diff (minimal) |              10 KB |               180 KB |                466 KB |               496 KB |                        9.67 MB |                12.1 MB |
| @lukeed/diff (file)    |              12 KB |               307 KB |               1.55 MB |              3.50 MB |                        12.0 MB |                30.1 MB |
| diff                   |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| diff-match-patch       |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es    |              47 KB |              1.54 MB |               10.0 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff        |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                skipped |
| @jest/diff-sequences   |              12 KB |               251 KB |                274 KB |               363 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff        |            1.42 MB |             125.2 MB |               46.5 MB |              skipped |                        timeout |                timeout |
| myers-diff             |             458 KB |             147.9 MB |              223.7 MB |              skipped |                        timeout |                timeout |
| mdiff                  |              22 KB |               605 KB |                887 KB |              1.09 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff      |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib                |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.1 MB |
| @vscode/diff           |             892 KB |              3.01 MB |               21.0 MB |              timeout |                       128.6 MB |                skipped |
| @vscode/diff (wasm)    |              22 KB |                error |                 error |                error |                          error |                  error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |                 62 |                2,753 |                29,605 |              213,541 |                        115,503 |                731,740 |
| @lukeed/diff (fast)    |                 62 |                2,753 |                29,605 |              213,493 |                        115,503 |                731,740 |
| @lukeed/diff (minimal) |                 62 |                2,753 |                29,605 |              213,541 |                        115,503 |                731,740 |
| @lukeed/diff (file)    |                 62 |                1,845 |                20,735 |              213,383 |                         77,343 |                524,644 |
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
