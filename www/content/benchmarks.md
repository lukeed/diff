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
| **@lukeed/diff**     | **11.89M / 4.42M** | **230K / 131K** | **22.2K / 15.7K** | **3.7K / 2.8K** |      **108 / 85** | **2.6K / 3.4K** |
| Bun.diff †           |          2.94M / – |        161K / – |          9.5K / – |         610 / – |           240 / – |        5.6K / – |
| diff                 |        343K / 284K |   12.4K / 11.9K |         964 / 886 |         91 / 67 | skipped / skipped |     3.30 / 5.48 |
| fast-diff            |      1.78M / 1.97M |   55.0K / 88.2K |       1.6K / 2.0K |         72 / 74 | skipped / skipped |         19 / 32 |
| diff-match-patch-es  |      1.70M / 1.03M |   46.3K / 40.6K |       5.9K / 5.7K |       362 / 477 |       1.07 / 1.00 |         19 / 17 |
| @jest/diff-sequences |      7.20M / 4.18M |   78.7K / 34.4K |       3.1K / 1.5K |        186 / 80 |       1.80 / 1.53 |         30 / 29 |

## words

| library                     |     1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |    2KB unrelated |
| --------------------------- | ---------------: | --------------: | ----------------: | ---------------: |
| **@lukeed/diff**            | **153K / 98.9K** |   **332 / 248** |     **139 / 133** | **10.3K / 8.7K** |
| Bun.diff †                  |         195K / – |         450 / – |           463 / – |        14.0K / – |
| diff (`diffWords`)          |    13.3K / 15.8K |         52 / 47 | skipped / skipped |          49 / 56 |
| diff (`diffWordsWithSpace`) |    26.0K / 26.7K |       104 / 115 | skipped / skipped |          28 / 39 |
| @jest/diff-sequences        |    41.9K / 37.2K |         76 / 88 |       2.31 / 3.05 |        180 / 207 |

## lines

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **312K / 202K** |     **14.9K / 9.9K** |       **3.3K / 2.8K** |                  **126 / 118** |            **66 / 58** |
| @lukeed/diff (`file()`) |        290K / 191K |         12.2K / 7.8K |           1.6K / 1.4K |                       101 / 94 |                47 / 40 |
| Bun.diff †              |          1.18M / – |            44.2K / – |              9.8K / – |                        279 / – |                110 / – |
| diff                    |      52.5K / 56.5K |          1.5K / 1.9K |               41 / 56 |                    5.33 / 8.11 |      skipped / skipped |
| diff-match-patch-es     |      58.1K / 57.5K |          1.2K / 1.7K |             105 / 203 |                        12 / 22 |      skipped / skipped |
| fast-myers-diff         |       216K / 96.2K |          5.0K / 2.4K |             297 / 240 |                        35 / 26 |      skipped / skipped |
| @jest/diff-sequences    |        253K / 139K |          4.6K / 3.0K |             397 / 357 |                        40 / 41 |         1.00 / skipped |

`diffWords` is not an exact edit script; see `diffWordsWithSpace` for a lossless comparison. `file()` adds word detail inside changed lines. For the `checker.ts` version pair it marked 77,417 UTF-16 units as changed, compared with 115,503 for `lines` alone.

The default aims for speed on heavy edits. In the 32KB `chars` case it marked 10,579 units as changed, versus 10,505 with `{ minimal: true }`. See the [full results](https://github.com/lukeed/diff/blob/main/bench/readme.md) for edit costs and minimal-mode timings.

## Memory

Bytes one warm call allocates, result included, measured in Node. Lower is better.

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **632 B** |            **12 KB** |             **37 KB** |         **5.4 KB** |            **896 KB** |               **6.5 KB** |                 **130 KB** |                          **6.53 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                   8.0 KB |                     174 KB |                              7.68 MB |
| diff                    |            8.8 KB |              2.38 MB |               32.0 MB |             192 KB |               46.3 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.41 MB |               35.7 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.1 KB |               330 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |                13 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. The figures estimate allocation per warm call, not peak or retained memory. `chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

## Size

Min+gz, measured with `bun build --minify`: `@lukeed/diff` 5.9KB for `chars`, `words`, and `lines`, or 4.5KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.
