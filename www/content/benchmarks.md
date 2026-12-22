---
title: Benchmarks
summary: Operations per second, memory, and bundle size for @lukeed/diff, diff, and the other text diff libraries, in Bun and Node.
group: Reference
order: 3
---

Operations per second, shown as Bun 1.5.0 / Node v26.15.1, on a Linux x64 VM (AMD EPYC 9V45, 8 vCPUs). Higher is better. Each library runs with its defaults. "skipped" means one call took more than 1s. Verification has a 20s timeout. See [bench/readme.md](https://github.com/lukeed/diff/blob/main/bench/readme.md) for the method, other libraries, edit costs and sizes, or [per-call times](https://github.com/lukeed/diff/blob/main/bench/results.md) for `@lukeed/diff`, including patches.

> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.

## chars

| library              |        64B, 1 edit |    1KB, 5 edits |    16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits |   2KB unrelated |
| -------------------- | -----------------: | --------------: | ----------------: | --------------: | ----------------: | --------------: |
| **@lukeed/diff**     | **11.00M / 3.92M** | **252K / 144K** | **23.5K / 16.7K** | **3.8K / 2.7K** |      **109 / 81** | **2.6K / 3.4K** |
| Bun.diff †           |          2.89M / – |        163K / – |          9.5K / – |         631 / – |           239 / – |        5.5K / – |
| diff                 |        363K / 270K |   12.5K / 11.4K |         923 / 877 |         90 / 64 | skipped / skipped |     3.22 / 5.27 |
| fast-diff            |      1.80M / 2.02M |   55.5K / 88.1K |       1.4K / 2.0K |         66 / 77 | skipped / skipped |         19 / 32 |
| diff-match-patch-es  |      1.62M / 1.03M |   44.8K / 39.5K |       5.8K / 5.5K |       349 / 448 |       1.05 / 1.00 |         18 / 17 |
| @jest/diff-sequences |      7.11M / 3.93M |   72.9K / 35.2K |       3.2K / 1.4K |        172 / 75 |       1.73 / 1.46 |         28 / 28 |

## words

| library                     |    1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |    2KB unrelated |
| --------------------------- | --------------: | --------------: | ----------------: | ---------------: |
| **@lukeed/diff**            | **154K / 101K** |   **340 / 247** |     **136 / 130** | **10.5K / 8.6K** |
| Bun.diff †                  |        194K / – |         446 / – |           450 / – |        14.2K / – |
| diff (`diffWords`)          |   13.0K / 14.8K |         50 / 44 | skipped / skipped |          49 / 54 |
| diff (`diffWordsWithSpace`) |   24.8K / 26.0K |       104 / 105 | skipped / skipped |          26 / 38 |
| @jest/diff-sequences        |   40.8K / 37.8K |         75 / 82 |       2.31 / 2.90 |        177 / 211 |

## lines

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **325K / 193K** |     **15.0K / 9.7K** |       **3.0K / 2.7K** |                  **127 / 106** |            **62 / 57** |
| @lukeed/diff (`file()`) |        312K / 186K |         11.7K / 7.5K |           1.6K / 1.4K |                        97 / 86 |                45 / 39 |
| Bun.diff †              |          1.15M / – |            44.2K / – |              9.7K / – |                        274 / – |                106 / – |
| diff                    |      52.9K / 54.8K |          1.4K / 1.9K |               40 / 56 |                    5.09 / 7.73 |      skipped / skipped |
| diff-match-patch-es     |      55.3K / 57.9K |          1.2K / 1.6K |             103 / 197 |                        12 / 22 |      skipped / skipped |
| fast-myers-diff         |       208K / 92.6K |          4.6K / 2.3K |             290 / 239 |                        35 / 24 |      skipped / skipped |
| @jest/diff-sequences    |        255K / 136K |          4.5K / 3.0K |             391 / 354 |                        38 / 36 |         0.98 / skipped |

`diffWords` is not an exact edit script; see `diffWordsWithSpace` for a lossless comparison. `file()` adds word detail inside changed lines. For the `checker.ts` version pair it marked 77,417 UTF-16 units as changed, compared with 115,503 for `lines` alone.

The default aims for speed on heavy edits. In the 32KB `chars` case it marked 10,579 units as changed, versus 10,505 with `{ minimal: true }`. See the [full results](https://github.com/lukeed/diff/blob/main/bench/readme.md) for edit costs and minimal-mode timings.

## Memory

Bytes one warm call allocates, result included, measured in Node. Lower is better.

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **632 B** |            **11 KB** |             **37 KB** |         **5.4 KB** |            **896 KB** |               **6.5 KB** |                 **130 KB** |                          **6.55 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                   8.0 KB |                     174 KB |                              7.69 MB |
| diff                    |            8.8 KB |              2.38 MB |               32.0 MB |             192 KB |               46.3 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.41 MB |               35.7 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.1 KB |               330 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |                13 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. The figures estimate allocation per warm call, not peak or retained memory. `chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

## Size

Min+gz, measured with `bun build --minify`: `@lukeed/diff` 6.2KB for `chars`, `words`, and `lines`, or 4.8KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.
