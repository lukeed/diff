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

For small differences, repeat the run and check both engines. This command reports in-process mitata averages. The [per-call results](results.md) use isolated processes and medians. The cross-library results below are from `bun bench all`. After a timeout, I reran `bun bench memory` for every library.

## Method

- **Inputs:** prose comes from a Project Gutenberg book, with seeded random edits. Code comes from TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. Every runtime gets the same inputs. See `fixtures.ts`.
- **Checks:** `scripts/verify.ts` runs each library once per case in a child process, with a 20s limit. It turns the output into edit ranges and confirms they turn `a` into `b`. "Cost" is the number of UTF-16 units marked as changed, so lower is better. When the edits are the same size, the cost should be the same for every library.
- **Memory:** `scripts/memory.ts` runs each library and case in its own Node process, with `--expose-gc` and 256MB semi-space settings to reduce the chance of GC during measurement. After a warm-up, it records `heapUsed + arrayBuffers` before and after one call, takes the median of 7 calls, and subtracts the cost of measuring an empty call. This estimates warm allocation including typed arrays and the result, not peak or retained memory. Bun has no matching counter, so this is Node only. Array libraries are charged for splitting the text, as in the timing runs.
- **Timing:** a case is skipped for a library if one call takes over 1s, times out, or errors. Every case is warmed up before mitata runs. The three `diff-match-patch` libraries also limit their search to 1s by default. When they reach that limit, edit cost can vary with machine load.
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
| @jest/diff-sequences     | `export { default } from "@jest/diff-sequences";`                                     |  5.1KB |  2.1KB |
| fast-array-diff          | `export { getPatch } from "fast-array-diff";`                                         |  3.9KB |  1.6KB |
| myers-diff               | `export { diff } from "myers-diff";`                                                  |  5.2KB |  2.2KB |
| mdiff                    | `export { Diff } from "mdiff";`                                                       |  2.6KB |  1.2KB |
| @jsonjoy.com/diff        | `export { str, word, line } from "@jsonjoy.com/diff";`                                | 48.9KB | 17.7KB |
| difflib                  | `export { SequenceMatcher } from "difflib";`                                          | 91.9KB | 29.0KB |
| @vscode/diff             | `export { createDiffComputer } from "@vscode/diff";`                                  | 38.9KB | 11.5KB |
| @lukeed/diff: chars only | `export { chars } from "@lukeed/diff";`                                               | 11.4KB |  4.8KB |
| @lukeed/diff: lines only | `export { lines } from "@lukeed/diff";`                                               |  9.4KB |  4.1KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.

### chars: bun 1.5.0 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |    64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | -------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **10.22M** |      **243K** |      **22.7K** |        **3.7K** |          **103** |      **2.5K** |
| @lukeed/diff (minimal)   | 10.36M (1.01×) |  241K (0.99×) |  23.1K (1.02×) |    3.8K (1.03×) |     7.12 (0.07×) |  2.6K (1.02×) |
| diff                     |   348K (0.03×) | 11.9K (0.05×) |    930 (0.04×) |      90 (0.02×) |          skipped |  3.19 (0.00×) |
| Bun.diff †               |  2.82M (0.28×) |  153K (0.63×) |   9.3K (0.41×) |     611 (0.17×) |      231 (2.25×) |  5.5K (2.20×) |
| fast-diff                |  1.72M (0.17×) | 52.6K (0.22×) |   1.6K (0.07×) |      63 (0.02×) |          skipped |    18 (0.01×) |
| diff-match-patch         |  1.89M (0.19×) | 44.6K (0.18×) |   5.2K (0.23×) |     296 (0.08×) |          skipped |    18 (0.01×) |
| @sanity/diff-match-patch |  1.35M (0.13×) | 40.9K (0.17×) |   4.8K (0.21×) |     286 (0.08×) |          skipped |    18 (0.01×) |
| diff-match-patch-es      |  1.63M (0.16×) | 43.1K (0.18×) |   5.7K (0.25×) |     346 (0.09×) |     1.03 (0.01×) |    19 (0.01×) |
| fast-myers-diff          |  1.35M (0.13×) | 47.3K (0.19×) |   1.8K (0.08×) |     112 (0.03×) |     1.16 (0.01×) |    21 (0.01×) |
| @jest/diff-sequences     |  6.46M (0.63×) | 76.9K (0.32×) |   3.1K (0.14×) |     187 (0.05×) |     1.56 (0.02×) |    31 (0.01×) |
| fast-array-diff          |   8.9K (0.00×) |    51 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |   2.6K (0.00×) |  9.73 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |   458K (0.04×) | 13.4K (0.06×) |    744 (0.03×) |      46 (0.01×) |          skipped |    18 (0.01×) |
| @jsonjoy.com/diff        |  1.74M (0.17×) | 18.0K (0.07×) |    736 (0.03×) |      45 (0.01×) |          skipped |    13 (0.01×) |

### chars: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                  |   64B, 1 edit |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ------------: | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |     **4.21M** |      **142K** |      **16.3K** |        **2.9K** |           **75** |      **3.1K** |
| @lukeed/diff (minimal)   | 4.33M (1.03×) |  150K (1.06×) |  16.5K (1.01×) |    3.0K (1.04×) |     5.05 (0.07×) |  3.1K (1.00×) |
| diff                     |  277K (0.07×) | 11.6K (0.08×) |    841 (0.05×) |      68 (0.02×) |          skipped |  5.28 (0.00×) |
| Bun.diff †               |             – |             – |              – |               – |                – |             – |
| fast-diff                | 1.86M (0.44×) | 82.5K (0.58×) |   2.2K (0.13×) |      83 (0.03×) |          skipped |    32 (0.01×) |
| diff-match-patch         | 1.39M (0.33×) | 51.6K (0.36×) |   5.6K (0.34×) |     506 (0.18×) |          skipped |    30 (0.01×) |
| @sanity/diff-match-patch | 1.00M (0.24×) | 39.4K (0.28×) |   4.9K (0.30×) |     435 (0.15×) |          skipped |    17 (0.01×) |
| diff-match-patch-es      | 1.01M (0.24×) | 37.1K (0.26×) |   5.1K (0.31×) |     445 (0.15×) |     1.00 (0.01×) |    17 (0.01×) |
| fast-myers-diff          |  816K (0.19×) | 20.7K (0.15×) |    784 (0.05×) |      44 (0.02×) |     0.91 (0.01×) |    17 (0.01×) |
| @jest/diff-sequences     | 3.93M (0.93×) | 34.1K (0.24×) |   1.4K (0.09×) |      79 (0.03×) |     1.47 (0.02×) |    28 (0.01×) |
| fast-array-diff          |  8.3K (0.00×) |    54 (0.00×) |        skipped |         timeout |          timeout |       skipped |
| myers-diff               | 13.2K (0.00×) |    58 (0.00×) |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |  407K (0.10×) | 10.8K (0.08×) |    656 (0.04×) |      27 (0.01×) |          skipped |    18 (0.01×) |
| @jsonjoy.com/diff        | 1.38M (0.33×) | 33.5K (0.24×) |   1.7K (0.11×) |      53 (0.02×) |          skipped |    27 (0.01×) |

### chars: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |   **632 B** |   **1.9 KB** |      **11 KB** |       **37 KB** |      **2.00 MB** |    **752 KB** |
| @lukeed/diff (minimal)   |       632 B |       1.9 KB |          11 KB |           37 KB |          2.87 MB |        752 KB |
| diff                     |      8.8 KB |       156 KB |        2.38 MB |         32.0 MB |          skipped |      190.2 MB |
| Bun.diff †               |           – |            – |              – |               – |                – |             – |
| fast-diff                |      1.6 KB |        33 KB |        1.41 MB |         35.7 MB |          skipped |       3.13 MB |
| diff-match-patch         |      1.8 KB |        47 KB |         341 KB |         3.67 MB |          skipped |       4.56 MB |
| @sanity/diff-match-patch |      3.5 KB |        65 KB |         396 KB |         4.39 MB |          skipped |       5.31 MB |
| diff-match-patch-es      |      2.1 KB |        40 KB |         330 KB |         4.51 MB |          21.9 MB |       3.57 MB |
| fast-myers-diff          |      3.2 KB |        12 KB |         137 KB |         4.01 MB |          6.40 MB |        459 KB |
| @jest/diff-sequences     |      1.1 KB |       2.0 KB |          13 KB |           24 KB |           627 KB |        138 KB |
| fast-array-diff          |      624 KB |      48.4 MB |        skipped |         timeout |          timeout |       skipped |
| myers-diff               |      173 KB |      31.9 MB |        timeout |         timeout |          timeout |       skipped |
| mdiff                    |      9.2 KB |       206 KB |        3.42 MB |         58.2 MB |          skipped |       1.12 MB |
| @jsonjoy.com/diff        |      1.5 KB |        80 KB |        2.68 MB |         52.4 MB |          skipped |       3.02 MB |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library                  | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 32KB, 2000 edits | 2KB unrelated |
| ------------------------ | ----------: | -----------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff             |           2 |           31 |            122 |             311 |           10,579 |         2,394 |
| @lukeed/diff (minimal)   |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| diff                     |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| Bun.diff †               |           2 |           31 |            122 |             311 |           10,505 |         2,394 |
| fast-diff                |           2 |           31 |            122 |             311 |           10,571 |         2,394 |
| diff-match-patch         |           2 |           31 |            122 |             311 |           16,303 |         2,394 |
| @sanity/diff-match-patch |           2 |           31 |            122 |             311 |           24,969 |         2,394 |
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
| @lukeed/diff              |      **156K** |       **9.2K** |         **336** |          **145** |      **9.7K** |
| @lukeed/diff (minimal)    |  160K (1.03×) |   9.7K (1.05×) |     331 (0.98×) |       35 (0.24×) | 10.3K (1.07×) |
| diff                      | 12.5K (0.08×) |    861 (0.09×) |      49 (0.15×) |          skipped |    48 (0.00×) |
| diff (diffWordsWithSpace) | 25.3K (0.16×) |   1.7K (0.18×) |     108 (0.32×) |          skipped |    26 (0.00×) |
| Bun.diff †                |  183K (1.17×) |  12.1K (1.31×) |     412 (1.23×) |      461 (3.17×) | 13.8K (1.43×) |
| fast-myers-diff           | 37.8K (0.24×) |   2.4K (0.26×) |      84 (0.25×) |     1.87 (0.01×) |   133 (0.01×) |
| @jest/diff-sequences      | 36.7K (0.24×) |   1.8K (0.19×) |      69 (0.21×) |     2.10 (0.01×) |   173 (0.02×) |
| fast-array-diff           |   265 (0.00×) |   5.13 (0.00×) |         skipped |          timeout |  2.17 (0.00×) |
| myers-diff                |   394 (0.00×) |        skipped |         timeout |          timeout |    56 (0.01×) |
| mdiff                     | 22.1K (0.14×) |   1.2K (0.12×) |      45 (0.13×) |     1.58 (0.01×) |   116 (0.01×) |
| @jsonjoy.com/diff         | 21.1K (0.14×) |   1.6K (0.17×) |      74 (0.22×) |     2.21 (0.02×) |   142 (0.01×) |

### words: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library                   |  1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 64KB, 3000 edits | 2KB unrelated |
| ------------------------- | ------------: | -------------: | --------------: | ---------------: | ------------: |
| @lukeed/diff              |     **96.1K** |       **5.3K** |         **244** |          **128** |      **8.6K** |
| @lukeed/diff (minimal)    | 95.7K (1.00×) |   5.4K (1.03×) |     247 (1.01×) |       26 (0.20×) |  8.3K (0.96×) |
| diff                      | 15.3K (0.16×) |   1.1K (0.20×) |      45 (0.19×) |          skipped |    51 (0.01×) |
| diff (diffWordsWithSpace) | 26.1K (0.27×) |   1.8K (0.34×) |     112 (0.46×) |          skipped |    37 (0.00×) |
| Bun.diff †                |             – |              – |               – |                – |             – |
| fast-myers-diff           | 27.6K (0.29×) |   1.7K (0.31×) |      70 (0.29×) |     1.88 (0.01×) |   128 (0.01×) |
| @jest/diff-sequences      | 35.7K (0.37×) |   2.2K (0.42×) |      84 (0.34×) |     2.92 (0.02×) |   209 (0.02×) |
| fast-array-diff           |   239 (0.00×) |   5.19 (0.00×) |         skipped |          timeout |  2.58 (0.00×) |
| myers-diff                |  2.0K (0.02×) |        skipped |         timeout |          timeout |   183 (0.02×) |
| mdiff                     | 23.1K (0.24×) |   1.4K (0.27×) |      57 (0.23×) |     2.00 (0.02×) |   133 (0.02×) |
| @jsonjoy.com/diff         | 18.2K (0.19×) |   1.4K (0.27×) |      66 (0.27×) |     4.55 (0.04×) |   254 (0.03×) |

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
| fast-array-diff           |      13.2 MB |       108.2 MB |         skipped |          timeout |      130.7 MB |
| myers-diff                |      1.08 MB |        skipped |         timeout |          timeout |       5.94 MB |
| mdiff                     |        93 KB |        1.34 MB |         29.3 MB |          12.8 MB |        473 KB |
| @jsonjoy.com/diff         |        97 KB |        1.12 MB |         21.6 MB |          17.8 MB |       1.45 MB |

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
| @lukeed/diff         |           **329K** |            **14.1K** |              **3.2K** |             **4.6K** |                        **121** |                 **66** |
| @lukeed/diff (file)  |       312K (0.95×) |        11.8K (0.84×) |          1.6K (0.49×) |          223 (0.05×) |                     94 (0.78×) |             44 (0.67×) |
| diff                 |      52.1K (0.16×) |         1.4K (0.10×) |            36 (0.01×) |         1.73 (0.00×) |                   4.88 (0.04×) |                skipped |
| Bun.diff †           |      1.07M (3.26×) |        43.3K (3.07×) |          9.7K (3.02×) |        10.1K (2.20×) |                    258 (2.14×) |            105 (1.60×) |
| diff-match-patch     |      50.5K (0.15×) |         1.1K (0.08×) |            97 (0.03×) |         4.04 (0.00×) |                     11 (0.09×) |                skipped |
| diff-match-patch-es  |      54.2K (0.17×) |         1.1K (0.08×) |            97 (0.03×) |         4.19 (0.00×) |                     12 (0.10×) |                skipped |
| fast-myers-diff      |       209K (0.64×) |         4.2K (0.30×) |           282 (0.09×) |           11 (0.00×) |                     34 (0.28×) |                skipped |
| @jest/diff-sequences |       253K (0.77×) |         3.6K (0.26×) |           301 (0.09×) |           17 (0.00×) |                     42 (0.35×) |           0.84 (0.01×) |
| fast-array-diff      |       3.9K (0.01×) |           16 (0.00×) |          1.32 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |        963 (0.00×) |         1.85 (0.00×) |          1.11 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                |       141K (0.43×) |         2.5K (0.18×) |           248 (0.08×) |         9.89 (0.00×) |                     24 (0.20×) |                skipped |
| @jsonjoy.com/diff    |       4.8K (0.01×) |           22 (0.00×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      29.8K (0.09×) |          217 (0.02×) |           190 (0.06×) |          926 (0.20×) |                   4.72 (0.04×) |           3.72 (0.06×) |
| @vscode/diff         |       7.1K (0.02×) |          298 (0.02×) |            74 (0.02×) |              timeout |                   2.30 (0.02×) |                skipped |
| @vscode/diff (wasm)  |       7.4K (0.02×) |                error |                 error |                error |                          error |                  error |

### lines: node v26.15.1 (ops/sec, higher is better; (n×) is speed relative to @lukeed/diff)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |           **188K** |             **9.7K** |              **2.6K** |             **3.6K** |                        **115** |                 **57** |
| @lukeed/diff (file)  |       181K (0.96×) |         6.9K (0.71×) |          1.4K (0.53×) |          222 (0.06×) |                     89 (0.78×) |             34 (0.61×) |
| diff                 |      50.6K (0.27×) |         1.9K (0.20×) |            53 (0.02×) |         3.03 (0.00×) |                   7.78 (0.07×) |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |      50.0K (0.27×) |         1.8K (0.18×) |           299 (0.12×) |           19 (0.01×) |                     29 (0.25×) |                skipped |
| diff-match-patch-es  |      58.6K (0.31×) |         1.6K (0.16×) |           199 (0.08×) |         8.53 (0.00×) |                     21 (0.19×) |                skipped |
| fast-myers-diff      |      93.7K (0.50×) |         2.3K (0.24×) |           237 (0.09×) |         9.35 (0.00×) |                     26 (0.22×) |                skipped |
| @jest/diff-sequences |       132K (0.70×) |         2.9K (0.30×) |           361 (0.14×) |           19 (0.01×) |                     35 (0.31×) |                skipped |
| fast-array-diff      |       3.3K (0.02×) |           16 (0.00×) |          1.53 (0.00×) |              skipped |                        timeout |                timeout |
| myers-diff           |       5.0K (0.03×) |           16 (0.00×) |          9.22 (0.00×) |              skipped |                        timeout |                timeout |
| mdiff                |      77.6K (0.41×) |         2.1K (0.22×) |           258 (0.10×) |           10 (0.00×) |                     25 (0.22×) |                skipped |
| @jsonjoy.com/diff    |      11.1K (0.06×) |           52 (0.01×) |               skipped |              timeout |                        timeout |                timeout |
| difflib              |      31.9K (0.17×) |          258 (0.03×) |           215 (0.08×) |         1.4K (0.40×) |                   2.64 (0.02×) |           2.30 (0.04×) |
| @vscode/diff         |      10.0K (0.05×) |          541 (0.06×) |            72 (0.03×) |              timeout |                   3.41 (0.03×) |                skipped |
| @vscode/diff (wasm)  |       7.7K (0.04×) |                error |                 error |                error |                          error |                  error |

### lines: memory per call, node v26.15.1 (bytes allocated by one warm call, result included; lower is better)

| library              | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| -------------------- | -----------------: | -------------------: | --------------------: | -------------------: | -----------------------------: | ---------------------: |
| @lukeed/diff         |         **6.5 KB** |           **130 KB** |            **352 KB** |           **396 KB** |                    **6.53 MB** |            **8.67 MB** |
| @lukeed/diff (file)  |             8.0 KB |               174 KB |                741 KB |              1.99 MB |                        7.69 MB |                16.1 MB |
| diff                 |              57 KB |              1.62 MB |               19.4 MB |              68.9 MB |                       137.8 MB |                skipped |
| Bun.diff †           |                  – |                    – |                     – |                    – |                              – |                      – |
| diff-match-patch     |              54 KB |              1.30 MB |               2.65 MB |              4.95 MB |                        38.7 MB |                skipped |
| diff-match-patch-es  |              47 KB |              1.54 MB |               10.1 MB |              3.81 MB |                        38.5 MB |                skipped |
| fast-myers-diff      |              16 KB |               301 KB |                491 KB |               464 KB |                        8.08 MB |                15.7 MB |
| @jest/diff-sequences |              12 KB |               251 KB |                274 KB |               364 KB |                        6.71 MB |                6.97 MB |
| fast-array-diff      |            1.41 MB |             125.4 MB |               47.7 MB |              skipped |                        timeout |                timeout |
| myers-diff           |             459 KB |             147.9 MB |              223.7 MB |              skipped |                        timeout |                timeout |
| mdiff                |              22 KB |               605 KB |                887 KB |              1.09 MB |                        23.1 MB |                skipped |
| @jsonjoy.com/diff    |             290 KB |              28.4 MB |               skipped |              timeout |                        timeout |                timeout |
| difflib              |             205 KB |              34.9 MB |               45.0 MB |              3.06 MB |                        63.6 MB |               162.7 MB |
| @vscode/diff         |             891 KB |              3.02 MB |               21.1 MB |              timeout |                       128.6 MB |               196.3 MB |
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
