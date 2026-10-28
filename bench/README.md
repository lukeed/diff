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
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 |  9.9KB |  4.0KB |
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
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               |  6.6KB |  2.9KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  7.2KB |  3.0KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **7.79M** |      **131K** |       **9.8K** |         **866** |           **40** |       **177** |
| @lukeed/diff (fast)      | 7.69M (0.99×) |  133K (1.01×) |   9.7K (0.99×) |     868 (1.00×) |      163 (4.08×) |   568 (3.22×) |
| @lukeed/diff (minimal)   | 7.70M (0.99×) |  132K (1.01×) |   9.7K (0.99×) |     866 (1.00×) |     3.28 (0.08×) |    54 (0.31×) |
| diff                     |  394K (0.05×) | 12.2K (0.09×) |    832 (0.09×) |      80 (0.09×) |          skipped |  3.17 (0.02×) |
| fast-diff                | 1.86M (0.24×) | 51.1K (0.39×) |   1.4K (0.14×) |      64 (0.07×) |          skipped |    18 (0.10×) |
| diff-match-patch         | 2.03M (0.26×) | 47.9K (0.37×) |   4.3K (0.44×) |     264 (0.30×) |          skipped |  9.61 (0.05×) |
| @sanity/diff-match-patch | 1.56M (0.20×) | 43.4K (0.33×) |   4.2K (0.43×) |     272 (0.31×) |          skipped |  9.78 (0.06×) |
| diff-match-patch-es      | 1.89M (0.24×) | 49.0K (0.37×) |   4.6K (0.47×) |     292 (0.34×) |          skipped |  9.93 (0.06×) |
| fast-myers-diff          | 1.37M (0.18×) | 43.4K (0.33×) |   1.7K (0.17×) |     105 (0.12×) |     1.02 (0.03×) |    19 (0.11×) |
| @jest/diff-sequences     | 5.39M (0.69×) | 56.7K (0.43×) |   2.1K (0.21×) |     147 (0.17×) |     1.16 (0.03×) |    23 (0.13×) |
| fast-array-diff          |  9.4K (0.00×) |    57 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  3.1K (0.00×) |    10 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  501K (0.06×) | 13.4K (0.10×) |    685 (0.07×) |      43 (0.05×) |          skipped |    17 (0.09×) |
| @jsonjoy.com/diff        | 1.81M (0.23×) | 16.0K (0.12×) |    553 (0.06×) |      33 (0.04×) |          skipped |    10 (0.06×) |

### chars: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |     **2.65M** |     **77.1K** |       **5.3K** |         **437** |           **30** |       **132** |
| @lukeed/diff (fast)      | 2.65M (1.00×) | 74.4K (0.96×) |   5.3K (0.99×) |     433 (0.99×) |      124 (4.08×) |   427 (3.24×) |
| @lukeed/diff (minimal)   | 2.66M (1.00×) | 77.0K (1.00×) |   5.3K (1.00×) |     431 (0.99×) |     2.51 (0.08×) |    42 (0.32×) |
| diff                     |  261K (0.10×) |  9.7K (0.13×) |    658 (0.12×) |      55 (0.13×) |          skipped |  4.22 (0.03×) |
| fast-diff                | 1.84M (0.69×) | 76.0K (0.99×) |   1.8K (0.35×) |      73 (0.17×) |          skipped |    24 (0.19×) |
| diff-match-patch         | 1.40M (0.53×) | 53.9K (0.70×) |   4.5K (0.85×) |     348 (0.80×) |          skipped |    23 (0.17×) |
| @sanity/diff-match-patch |  706K (0.27×) | 30.1K (0.39×) |   3.4K (0.65×) |     319 (0.73×) |          skipped |    24 (0.18×) |
| diff-match-patch-es      | 1.11M (0.42×) | 55.0K (0.71×) |   4.6K (0.88×) |     368 (0.84×) |          skipped |    24 (0.18×) |
| fast-myers-diff          |  665K (0.25×) | 14.3K (0.19×) |    517 (0.10×) |      29 (0.07×) |     0.62 (0.02×) |    12 (0.09×) |
| @jest/diff-sequences     | 2.90M (1.10×) | 20.9K (0.27×) |    879 (0.17×) |      50 (0.11×) |     0.95 (0.03×) |    20 (0.15×) |
| fast-array-diff          |  7.5K (0.00×) |    48 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 11.2K (0.00×) |    46 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  346K (0.13×) |  9.2K (0.12×) |    459 (0.09×) |      25 (0.06×) |          skipped |    12 (0.09×) |
| @jsonjoy.com/diff        | 1.53M (0.58×) | 36.3K (0.47×) |   1.2K (0.24×) |      62 (0.14×) |          skipped |    20 (0.15×) |

### chars: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)      |   **656 B** |    **17 KB** |     **226 KB** |     **3.37 MB** |      **1.99 MB** |    **257 KB** |
| @lukeed/diff (fast)      |       656 B |        17 KB |         226 KB |         3.37 MB |          1.99 MB |        259 KB |
| @lukeed/diff (minimal)   |       656 B |        17 KB |         226 KB |         3.37 MB |          1.99 MB |        258 KB |
| diff                     |      8.8 KB |       151 KB |        2.37 MB |         32.0 MB |          skipped |      189.5 MB |
| fast-diff                |      1.6 KB |        34 KB |        1.42 MB |         34.0 MB |          skipped |       2.97 MB |
| diff-match-patch         |      1.8 KB |        42 KB |         381 KB |         3.59 MB |          skipped |       4.38 MB |
| @sanity/diff-match-patch |      3.5 KB |        67 KB |         440 KB |         4.31 MB |          skipped |       4.96 MB |
| diff-match-patch-es      |      2.1 KB |        34 KB |         371 KB |         4.51 MB |          skipped |       3.38 MB |
| fast-myers-diff          |      3.2 KB |        13 KB |         138 KB |         4.02 MB |          5.85 MB |        449 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |          13 KB |           24 KB |           623 KB |        138 KB |
| fast-array-diff          |      630 KB |      46.4 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      32.2 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       204 KB |        3.46 MB |         57.4 MB |          skipped |       1.31 MB |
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
| @lukeed/diff (auto)       |     **73.6K** |       **4.2K** |         **212** |           **82** |      **1.2K** |
| @lukeed/diff (fast)       | 74.8K (1.02×) |   4.2K (1.00×) |     212 (1.00×) |      191 (2.34×) |  2.3K (1.99×) |
| @lukeed/diff (minimal)    | 74.8K (1.02×) |   4.2K (0.99×) |     212 (1.00×) |       19 (0.23×) |  1.2K (1.00×) |
| diff                      | 11.5K (0.16×) |    918 (0.22×) |      48 (0.23×) |          skipped |    43 (0.04×) |
| diff (diffWordsWithSpace) | 19.0K (0.26×) |   1.5K (0.35×) |     100 (0.47×) |          skipped |    25 (0.02×) |
| fast-myers-diff           | 31.2K (0.42×) |   1.7K (0.40×) |      77 (0.36×) |     1.65 (0.02×) |   125 (0.11×) |
| @jest/diff-sequences      | 30.6K (0.42×) |   1.5K (0.35×) |      62 (0.29×) |     1.53 (0.02×) |   128 (0.11×) |
| fast-array-diff           |   215 (0.00×) |   5.03 (0.00×) |         skipped |          timeout |  2.14 (0.00×) |
| myers-diff                |   464 (0.01×) |        skipped |         timeout |          timeout |    60 (0.05×) |
| mdiff                     | 19.5K (0.26×) |   1.2K (0.27×) |      54 (0.25×) |     1.46 (0.02×) |   111 (0.10×) |
| @jsonjoy.com/diff         | 20.7K (0.28×) |   1.5K (0.35×) |      73 (0.34×) |     2.01 (0.02×) |   130 (0.11×) |

### words: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |     **45.1K** |       **2.7K** |         **144** |           **61** |       **869** |
| @lukeed/diff (fast)       | 45.7K (1.01×) |   2.7K (0.99×) |     144 (1.00×) |      142 (2.32×) |  1.6K (1.89×) |
| @lukeed/diff (minimal)    | 45.8K (1.02×) |   2.7K (0.99×) |     144 (1.00×) |       14 (0.23×) |   870 (1.00×) |
| diff                      | 11.5K (0.25×) |    890 (0.33×) |      43 (0.30×) |          skipped |    47 (0.05×) |
| diff (diffWordsWithSpace) | 17.6K (0.39×) |   1.4K (0.53×) |      93 (0.65×) |          skipped |    31 (0.04×) |
| fast-myers-diff           | 20.6K (0.46×) |   1.1K (0.43×) |      53 (0.37×) |     1.48 (0.02×) |   103 (0.12×) |
| @jest/diff-sequences      | 26.5K (0.59×) |   1.5K (0.55×) |      63 (0.44×) |     1.95 (0.03×) |   150 (0.17×) |
| fast-array-diff           |   181 (0.00×) |   4.48 (0.00×) |         skipped |          timeout |  2.25 (0.00×) |
| myers-diff                |  1.6K (0.04×) |        skipped |         timeout |          timeout |   170 (0.20×) |
| mdiff                     | 17.0K (0.38×) |   1.0K (0.39×) |      46 (0.32×) |     1.55 (0.03×) |   109 (0.13×) |
| @jsonjoy.com/diff         | 13.9K (0.31×) |    987 (0.37×) |      50 (0.35×) |     3.88 (0.06×) |   219 (0.25×) |

### words: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff (auto)       |    **29 KB** |     **351 KB** |     **5.65 MB** |      **4.35 MB** |    **307 KB** |
| @lukeed/diff (fast)       |        29 KB |         351 KB |         5.65 MB |          4.34 MB |        304 KB |
| @lukeed/diff (minimal)    |        29 KB |         351 KB |         5.65 MB |          4.35 MB |        307 KB |
| diff                      |       195 KB |        2.31 MB |         46.4 MB |          skipped |       18.5 MB |
| diff (diffWordsWithSpace) |       113 KB |        1.17 MB |         17.3 MB |          skipped |       27.0 MB |
| fast-myers-diff           |        47 KB |         573 KB |         11.1 MB |          5.12 MB |        351 KB |
| @jest/diff-sequences      |        36 KB |         485 KB |         8.66 MB |          2.88 MB |        124 KB |
| fast-array-diff           |      15.7 MB |       106.8 MB |         skipped |          timeout |      126.4 MB |
| myers-diff                |      1.09 MB |        skipped |         timeout |          timeout |       6.00 MB |
| mdiff                     |       104 KB |        1.42 MB |         30.2 MB |          12.6 MB |        426 KB |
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
| @lukeed/diff (auto)    |           **205K** |             **6.3K** |              **2.0K** |              **963** |                         **93** |                 **46** |
| @lukeed/diff (fast)    |       207K (1.01×) |         6.2K (1.00×) |          2.3K (1.13×) |         1.7K (1.75×) |                     96 (1.04×) |             77 (1.67×) |
| @lukeed/diff (minimal) |       206K (1.00×) |         6.3K (1.00×) |          2.0K (1.01×) |          962 (1.00×) |                     92 (1.00×) |             12 (0.27×) |
| diff                   |      51.4K (0.25×) |         1.5K (0.24×) |            37 (0.02×) |         1.72 (0.00×) |                   5.25 (0.06×) |                skipped |
| diff-match-patch       |      54.2K (0.26×) |          901 (0.14×) |            70 (0.04×) |         2.61 (0.00×) |                   9.34 (0.10×) |                skipped |
| diff-match-patch-es    |      55.3K (0.27×) |         1.0K (0.16×) |            72 (0.04×) |         2.74 (0.00×) |                   9.96 (0.11×) |                skipped |
| fast-myers-diff        |       170K (0.83×) |         3.1K (0.49×) |           269 (0.13×) |           10 (0.01×) |                     31 (0.34×) |                skipped |
| @jest/diff-sequences   |       198K (0.97×) |         2.6K (0.41×) |           240 (0.12×) |           12 (0.01×) |                     33 (0.36×) |                skipped |
| fast-array-diff        |       3.9K (0.02×) |           16 (0.00×) |          1.34 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       1.1K (0.01×) |         1.88 (0.00×) |          1.10 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |       115K (0.56×) |         2.2K (0.35×) |           242 (0.12×) |         9.64 (0.01×) |                     27 (0.29×) |                skipped |
| @jsonjoy.com/diff      |       4.1K (0.02×) |           18 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      38.8K (0.19×) |          286 (0.05×) |           234 (0.12×) |          968 (1.01×) |                   5.24 (0.06×) |           4.16 (0.09×) |
| @vscode/diff           |       8.4K (0.04×) |          392 (0.06×) |            53 (0.03×) |              timeout |                   1.95 (0.02×) |                skipped |
| @vscode/diff (wasm)    |       6.2K (0.03×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff (auto))

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |           **122K** |             **4.9K** |              **1.5K** |              **735** |                         **68** |                 **35** |
| @lukeed/diff (fast)    |       121K (0.99×) |         4.9K (1.00×) |          1.8K (1.14×) |         1.2K (1.67×) |                     71 (1.04×) |             58 (1.68×) |
| @lukeed/diff (minimal) |       120K (0.99×) |         4.9K (1.00×) |          1.6K (1.01×) |          732 (1.00×) |                     68 (1.00×) |           9.16 (0.26×) |
| diff                   |      43.4K (0.36×) |         1.5K (0.31×) |            45 (0.03×) |         2.50 (0.00×) |                   6.89 (0.10×) |                skipped |
| diff-match-patch       |      40.2K (0.33×) |         1.4K (0.29×) |           263 (0.17×) |           14 (0.02×) |                     27 (0.40×) |                skipped |
| diff-match-patch-es    |      45.2K (0.37×) |         1.5K (0.31×) |           280 (0.18×) |           15 (0.02×) |                     29 (0.43×) |                skipped |
| fast-myers-diff        |      75.2K (0.62×) |         1.7K (0.35×) |           187 (0.12×) |         7.45 (0.01×) |                     20 (0.29×) |                skipped |
| @jest/diff-sequences   |       102K (0.84×) |         2.0K (0.41×) |           239 (0.16×) |           13 (0.02×) |                     29 (0.42×) |                skipped |
| fast-array-diff        |       3.1K (0.03×) |           14 (0.00×) |          1.33 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff             |       4.3K (0.04×) |           11 (0.00×) |          6.75 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                  |      65.9K (0.54×) |         1.6K (0.33×) |           203 (0.13×) |         8.07 (0.01×) |                     20 (0.30×) |                skipped |
| @jsonjoy.com/diff      |       8.8K (0.07×) |           41 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib                |      28.2K (0.23×) |          211 (0.04×) |           189 (0.12×) |         1.0K (1.39×) |                   2.37 (0.03×) |           2.02 (0.06×) |
| @vscode/diff           |       8.5K (0.07×) |          455 (0.09×) |            63 (0.04×) |              timeout |                   2.85 (0.04×) |                skipped |
| @vscode/diff (wasm)    |       5.4K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.12.1 (bytes allocated by one warm call, result included; lower is better)

| library                | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ---------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff (auto)    |          **10 KB** |           **202 KB** |            **544 KB** |           **573 KB** |                    **11.1 MB** |            **13.5 MB** |
| @lukeed/diff (fast)    |              10 KB |               202 KB |                566 KB |               546 KB |                        11.1 MB |                13.5 MB |
| @lukeed/diff (minimal) |              10 KB |               202 KB |                566 KB |               573 KB |                        11.0 MB |                13.5 MB |
| diff                   |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| diff-match-patch       |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es    |              47 KB |              1.54 MB |               10.1 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff        |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                skipped |
| @jest/diff-sequences   |              12 KB |               251 KB |                274 KB |               363 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff        |            1.38 MB |             125.1 MB |               46.6 MB |              skipped |                        timeout |                timeout |
| myers-diff             |             458 KB |             147.9 MB |              223.7 MB |              skipped |                        timeout |                timeout |
| mdiff                  |              22 KB |               608 KB |                887 KB |              1.09 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff      |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib                |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.7 MB |
| @vscode/diff           |             892 KB |              2.99 MB |               21.0 MB |              timeout |                       128.6 MB |                skipped |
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
