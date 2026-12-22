# Benchmarks

See [current `@lukeed/diff` timings and allocations](results.md) for all four diff methods and the patch API. The [cross-library results](#results) below report throughput, allocation and edit cost.

Linux x64 VM, AMD EPYC 9V74, 2 vCPUs, 4 GB. Bun 1.4.5 and Node v26.15.0. [mitata](https://github.com/evanwashere/mitata) 1.0.34. The cross-library tables use each library’s defaults unless labeled otherwise.

```sh
bun bench verify  # check every library's output, write results/verify.json
bun bench build   # bundle scripts/run.ts for node
bun bench run     # mitata in bun, then node
bun bench memory  # bytes allocated per call, in node
bun bench report  # print these tables from results/
bun bench size    # bundle sizes
bun bench all     # verify, build, run, memory, report
```

`bench/` is its own workspace. The competitor libraries are its dev dependencies, so the root workspace stays free of them. Runnable entry points live in `scripts/`. Shared modules (`fixtures.ts`, `libs.ts`) stay at the top.

## Comparing two builds

`bun bench compare` checks that the builds return identical results before timing them with mitata. It covers both `minimal` settings, `file`, one localized edit in `checker.ts` with all four diff methods, and patch creation, parsing and application. The latter two use the same prebuilt patch. This comparison doesn't need the other libraries or overwrite `results/`.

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
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend failed on the cases above 100 lines in this run.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `@lukeed/diff`: above 1× is faster, below 1× is slower. `@lukeed/diff` appears with its defaults, with `minimal`, and as `file()`.

## Size

| library                  | import                                                                                |    min | min+gz |
| ------------------------ | ------------------------------------------------------------------------------------- | -----: | -----: |
| @lukeed/diff             | `export { chars, words, lines } from "@lukeed/diff";`                                 | 12.9KB |  5.4KB |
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
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               |  9.3KB |  3.9KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  8.3KB |  3.7KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.5 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **7.93M** |      **173K** |      **15.3K** |        **2.6K** |           **52** |       **236** |
| @lukeed/diff (minimal)   | 7.64M (0.96×) |  176K (1.01×) |  15.8K (1.03×) |    2.4K (0.94×) |     4.20 (0.08×) |    76 (0.32×) |
| diff                     |  234K (0.03×) |  9.8K (0.06×) |    640 (0.04×) |      61 (0.02×) |          skipped |  2.20 (0.01×) |
| fast-diff                |  918K (0.12×) | 28.6K (0.17×) |    763 (0.05×) |      36 (0.01×) |          skipped |  9.70 (0.04×) |
| diff-match-patch         | 1.13M (0.14×) | 31.0K (0.18×) |   2.7K (0.18×) |     184 (0.07×) |          skipped |  9.00 (0.04×) |
| @sanity/diff-match-patch |  811K (0.10×) | 28.4K (0.16×) |   2.6K (0.17×) |     189 (0.07×) |          skipped |  8.87 (0.04×) |
| diff-match-patch-es      |  945K (0.12×) | 31.4K (0.18×) |   2.8K (0.18×) |     210 (0.08×) |          skipped |  9.08 (0.04×) |
| fast-myers-diff          | 1.09M (0.14×) | 33.5K (0.19×) |   1.3K (0.08×) |      77 (0.03×) |          skipped |    15 (0.06×) |
| @jest/diff-sequences     | 4.53M (0.57×) | 42.3K (0.24×) |   1.7K (0.11×) |      86 (0.03×) |     1.51 (0.03×) |    20 (0.08×) |
| fast-array-diff          |  7.4K (0.00×) |    46 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  2.6K (0.00×) |  9.43 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  350K (0.04×) |  9.6K (0.06×) |    460 (0.03×) |      24 (0.01×) |          skipped |    12 (0.05×) |
| @jsonjoy.com/diff        |  923K (0.12×) | 11.6K (0.07×) |    408 (0.03×) |      19 (0.01×) |          skipped |  7.47 (0.03×) |

### chars: node v26.15.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **3.18M** |     **90.4K** |      **10.6K** |        **1.8K** |           **38** |       **175** |
| @lukeed/diff (minimal)   | 3.26M (1.03×) | 92.5K (1.02×) |  10.6K (1.00×) |    1.8K (1.00×) |     3.19 (0.08×) |    56 (0.32×) |
| diff                     |  208K (0.07×) |  8.8K (0.10×) |    575 (0.05×) |      48 (0.03×) |          skipped |  3.55 (0.02×) |
| fast-diff                | 1.52M (0.48×) | 59.9K (0.66×) |   1.8K (0.17×) |      60 (0.03×) |          skipped |    23 (0.13×) |
| diff-match-patch         | 1.04M (0.33×) | 42.2K (0.47×) |   3.9K (0.37×) |     351 (0.20×) |          skipped |    21 (0.12×) |
| @sanity/diff-match-patch |  453K (0.14×) | 23.2K (0.26×) |   2.3K (0.22×) |     318 (0.18×) |          skipped |    23 (0.13×) |
| diff-match-patch-es      |  762K (0.24×) | 45.4K (0.50×) |   1.9K (0.18×) |     381 (0.21×) |          skipped |    23 (0.13×) |
| fast-myers-diff          |  591K (0.19×) | 13.5K (0.15×) |    407 (0.04×) |      27 (0.01×) |          skipped |  8.52 (0.05×) |
| @jest/diff-sequences     | 3.04M (0.96×) | 22.2K (0.25×) |    846 (0.08×) |      51 (0.03×) |     1.00 (0.03×) |    19 (0.11×) |
| fast-array-diff          |  6.2K (0.00×) |    41 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |  9.4K (0.00×) |    41 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  260K (0.08×) |  8.4K (0.09×) |    319 (0.03×) |      22 (0.01×) |          skipped |    12 (0.07×) |
| @jsonjoy.com/diff        | 1.12M (0.35×) | 27.3K (0.30×) |   1.2K (0.11×) |      37 (0.02×) |          skipped |    18 (0.10×) |

### chars: memory per call, node v26.15.0 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |   **632 B** |   **2.0 KB** |      **12 KB** |       **34 KB** |      **1.40 MB** |    **211 KB** |
| @lukeed/diff (minimal)   |       632 B |       2.0 KB |          12 KB |           34 KB |          1.40 MB |        212 KB |
| diff                     |      8.8 KB |       151 KB |        2.37 MB |         32.0 MB |          skipped |      189.5 MB |
| fast-diff                |      1.6 KB |        34 KB |        1.42 MB |         34.0 MB |          skipped |       2.97 MB |
| diff-match-patch         |      1.8 KB |        42 KB |         381 KB |         3.60 MB |          skipped |       4.38 MB |
| @sanity/diff-match-patch |      3.5 KB |        67 KB |         440 KB |         4.33 MB |          skipped |       4.96 MB |
| diff-match-patch-es      |      2.2 KB |        34 KB |         367 KB |         4.51 MB |          skipped |       3.38 MB |
| fast-myers-diff          |      3.2 KB |        13 KB |         138 KB |         4.02 MB |          skipped |        449 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |         9.3 KB |           24 KB |           623 KB |        138 KB |
| fast-array-diff          |      630 KB |      45.7 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      32.2 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       204 KB |        3.36 MB |         57.4 MB |          skipped |       1.21 MB |
| @jsonjoy.com/diff        |      1.5 KB |        78 KB |        2.71 MB |         52.9 MB |          skipped |       2.88 MB |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |           2 |           29 |            120 |             307 |           10,651 |         2,408 |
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

### words: bun 1.4.5 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |     **63.3K** |       **6.8K** |         **276** |           **88** |      **1.4K** |
| @lukeed/diff (minimal)    | 91.0K (1.44×) |   7.3K (1.08×) |     275 (1.00×) |       21 (0.24×) |  1.4K (1.04×) |
| diff                      |  8.2K (0.13×) |    620 (0.09×) |      32 (0.12×) |          skipped |    35 (0.02×) |
| diff (diffWordsWithSpace) | 16.0K (0.25×) |   1.2K (0.18×) |      79 (0.29×) |          skipped |    18 (0.01×) |
| fast-myers-diff           | 28.8K (0.46×) |   1.5K (0.22×) |      66 (0.24×) |     1.39 (0.02×) |   100 (0.07×) |
| @jest/diff-sequences      | 29.4K (0.46×) |   1.4K (0.20×) |      60 (0.22×) |     1.57 (0.02×) |   108 (0.08×) |
| fast-array-diff           |   181 (0.00×) |   4.16 (0.00×) |         skipped |          timeout |  1.62 (0.00×) |
| myers-diff                |   400 (0.01×) |        skipped |         timeout |          timeout |    52 (0.04×) |
| mdiff                     | 18.0K (0.28×) |    933 (0.14×) |      39 (0.14×) |     1.19 (0.01×) |    95 (0.07×) |
| @jsonjoy.com/diff         | 14.1K (0.22×) |    998 (0.15×) |      49 (0.18×) |     1.58 (0.02×) |   110 (0.08×) |

### words: node v26.15.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |     **51.1K** |       **4.1K** |         **165** |           **69** |      **1.1K** |
| @lukeed/diff (minimal)    | 53.6K (1.05×) |   4.2K (1.01×) |     180 (1.09×) |       15 (0.22×) |  1.1K (1.02×) |
| diff                      | 10.3K (0.20×) |    716 (0.17×) |      28 (0.17×) |          skipped |    40 (0.04×) |
| diff (diffWordsWithSpace) | 15.6K (0.31×) |   1.3K (0.30×) |      81 (0.49×) |          skipped |    27 (0.02×) |
| fast-myers-diff           | 21.4K (0.42×) |   1.1K (0.26×) |      45 (0.27×) |     1.35 (0.02×) |    97 (0.09×) |
| @jest/diff-sequences      | 28.6K (0.56×) |   1.5K (0.36×) |      62 (0.37×) |     1.85 (0.03×) |   154 (0.14×) |
| fast-array-diff           |   152 (0.00×) |   3.76 (0.00×) |         skipped |          timeout |  1.83 (0.00×) |
| myers-diff                |  1.4K (0.03×) |        skipped |         timeout |          timeout |   160 (0.15×) |
| mdiff                     | 15.0K (0.29×) |    943 (0.23×) |      38 (0.23×) |     1.37 (0.02×) |   104 (0.10×) |
| @jsonjoy.com/diff         | 10.6K (0.21×) |    914 (0.22×) |      46 (0.28×) |     3.05 (0.04×) |   185 (0.17×) |

### words: memory per call, node v26.15.0 (bytes allocated by one warm call, result included; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |   **6.1 KB** |      **70 KB** |      **894 KB** |      **2.78 MB** |    **167 KB** |
| @lukeed/diff (minimal)    |       6.1 KB |          70 KB |          894 KB |          2.76 MB |        167 KB |
| diff                      |       195 KB |        2.31 MB |         46.4 MB |          skipped |       18.5 MB |
| diff (diffWordsWithSpace) |       113 KB |        1.17 MB |         17.3 MB |          skipped |       27.0 MB |
| fast-myers-diff           |        47 KB |         573 KB |         11.1 MB |          8.28 MB |        351 KB |
| @jest/diff-sequences      |        36 KB |         482 KB |         8.66 MB |          2.88 MB |        124 KB |
| fast-array-diff           |      16.2 MB |       107.1 MB |         skipped |          timeout |      126.6 MB |
| myers-diff                |      1.09 MB |        skipped |         timeout |          timeout |       5.99 MB |
| mdiff                     |       104 KB |        1.42 MB |         30.2 MB |          12.6 MB |        495 KB |
| @jsonjoy.com/diff         |       104 KB |        1.13 MB |         21.3 MB |          17.8 MB |       1.39 MB |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library                   | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |           78 |            732 |             738 |           44,782 |         3,370 |
| @lukeed/diff (minimal)    |           78 |            732 |             738 |           44,640 |         3,370 |
| diff                      |   unverified |     unverified |      unverified |       unverified |    unverified |
| diff (diffWordsWithSpace) |           78 |            732 |             738 |           44,640 |         3,364 |
| fast-myers-diff           |           78 |            734 |             738 |           44,808 |         3,358 |
| @jest/diff-sequences      |           78 |            734 |             738 |           44,808 |         3,374 |
| fast-array-diff           |           78 |            734 |             738 |          timeout |         3,354 |
| myers-diff                |   unverified |     unverified |         timeout |          timeout |    unverified |
| mdiff                     |           78 |            734 |             738 |           44,808 |         3,362 |
| @jsonjoy.com/diff         |           78 |            734 |             722 |           44,728 |         3,344 |

### lines: bun 1.4.5 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **225K** |            **10.9K** |              **2.1K** |             **1.1K** |                         **96** |                 **48** |
| @lukeed/diff (file)  |       214K (0.95×) |         7.7K (0.71×) |          1.1K (0.51×) |          176 (0.15×) |                     78 (0.81×) |             33 (0.68×) |
| diff                 |      35.5K (0.16×) |         1.0K (0.09×) |            28 (0.01×) |         1.29 (0.00×) |                   3.46 (0.04×) |                timeout |
| diff-match-patch     |      35.5K (0.16×) |          586 (0.05×) |            41 (0.02×) |         2.16 (0.00×) |                   6.52 (0.07×) |                skipped |
| diff-match-patch-es  |      34.9K (0.16×) |          660 (0.06×) |            45 (0.02×) |         2.17 (0.00×) |                   7.31 (0.08×) |                skipped |
| fast-myers-diff      |       143K (0.64×) |         3.3K (0.30×) |           220 (0.10×) |         8.27 (0.01×) |                     28 (0.29×) |                skipped |
| @jest/diff-sequences |       185K (0.83×) |         2.5K (0.23×) |           249 (0.12×) |           11 (0.01×) |                     28 (0.29×) |                skipped |
| fast-array-diff      |       3.1K (0.01×) |           13 (0.00×) |               skipped |              skipped |                        timeout |                timeout |
| myers-diff           |        887 (0.00×) |         1.57 (0.00×) |               skipped |              skipped |                        timeout |                timeout |
| mdiff                |       110K (0.49×) |         1.8K (0.17×) |           187 (0.09×) |         5.58 (0.00×) |                     20 (0.21×) |                skipped |
| @jsonjoy.com/diff    |       3.0K (0.01×) |           14 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      28.4K (0.13×) |          174 (0.02×) |           143 (0.07×) |          501 (0.44×) |                   3.64 (0.04×) |           2.88 (0.06×) |
| @vscode/diff         |       4.3K (0.02×) |          196 (0.02×) |            33 (0.02×) |              timeout |                   1.52 (0.02×) |                skipped |
| @vscode/diff (wasm)  |       4.8K (0.02×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.15.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **142K** |             **7.7K** |              **1.8K** |              **887** |                         **76** |                 **36** |
| @lukeed/diff (file)  |       136K (0.96×) |         6.2K (0.80×) |           854 (0.48×) |           77 (0.09×) |                     65 (0.85×) |             24 (0.66×) |
| diff                 |      33.3K (0.23×) |         1.3K (0.17×) |            39 (0.02×) |         1.97 (0.00×) |                   5.27 (0.07×) |                timeout |
| diff-match-patch     |      23.7K (0.17×) |         1.3K (0.16×) |           233 (0.13×) |           13 (0.01×) |                     24 (0.31×) |                skipped |
| diff-match-patch-es  |      38.0K (0.27×) |         1.3K (0.17×) |           246 (0.14×) |           14 (0.02×) |                     26 (0.35×) |                skipped |
| fast-myers-diff      |      71.2K (0.50×) |         1.7K (0.22×) |           172 (0.10×) |         6.89 (0.01×) |                     18 (0.24×) |                skipped |
| @jest/diff-sequences |       101K (0.71×) |         2.1K (0.27×) |           252 (0.14×) |           13 (0.01×) |                     27 (0.36×) |                skipped |
| fast-array-diff      |       2.5K (0.02×) |           12 (0.00×) |          1.10 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       3.6K (0.03×) |           11 (0.00×) |          6.35 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                |      59.1K (0.42×) |         1.6K (0.21×) |           188 (0.11×) |         7.31 (0.01×) |                     19 (0.25×) |                skipped |
| @jsonjoy.com/diff    |       8.1K (0.06×) |           38 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      24.6K (0.17×) |          184 (0.02×) |           156 (0.09×) |          900 (1.01×) |                   2.14 (0.03×) |                skipped |
| @vscode/diff         |       7.1K (0.05×) |          388 (0.05×) |            42 (0.02×) |              timeout |                   2.30 (0.03×) |                skipped |
| @vscode/diff (wasm)  |       5.4K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.15.0 (bytes allocated by one warm call, result included; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |         **6.5 KB** |           **130 KB** |            **337 KB** |           **361 KB** |                    **6.46 MB** |            **8.16 MB** |
| @lukeed/diff (file)  |             8.0 KB |               174 KB |                714 KB |              1.98 MB |                        7.62 MB |                15.5 MB |
| diff                 |              57 KB |              1.62 MB |               19.4 MB |              68.8 MB |                       137.8 MB |                timeout |
| diff-match-patch     |              54 KB |              1.30 MB |               2.65 MB |              4.96 MB |                        38.7 MB |                skipped |
| diff-match-patch-es  |              47 KB |              1.54 MB |               9.90 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff      |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                skipped |
| @jest/diff-sequences |              12 KB |               251 KB |                274 KB |               364 KB |                        6.71 MB |                skipped |
| fast-array-diff      |            1.42 MB |             124.7 MB |               46.4 MB |              skipped |                        timeout |                timeout |
| myers-diff           |             459 KB |             147.9 MB |              223.7 MB |              skipped |                        timeout |                timeout |
| mdiff                |              22 KB |               605 KB |                887 KB |              1.09 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff    |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib              |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.5 MB |               162.1 MB |
| @vscode/diff         |             891 KB |              3.01 MB |               21.0 MB |              timeout |                       128.5 MB |                skipped |
| @vscode/diff (wasm)  |              22 KB |                error |                 error |                error |                          error |                  error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |                 62 |                2,753 |                29,605 |              213,541 |                        115,503 |                731,740 |
| @lukeed/diff (file)  |                 62 |                1,845 |                20,735 |              213,383 |                         77,343 |                524,644 |
| diff                 |                 62 |                2,753 |                29,605 |              213,579 |                        115,503 |                timeout |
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
