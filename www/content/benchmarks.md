---
title: Benchmarks
summary: Operations per second, memory, and bundle size for @lukeed/diff, diff, and the other text diff libraries, in Bun and Node.
group: Reference
order: 3
---

Operations per second, shown as Bun 1.4.5 / Node v26.15.0, on a Linux x64 VM (AMD EPYC 9V74, 2 vCPUs). Higher is better. Each library runs with its defaults. "skipped" means one call took more than 1s. Verification has a 20s timeout. See [per-call timings and allocations](https://github.com/lukeed/diff/blob/main/bench/results.md) for `@lukeed/diff`, including patches, or [bench/readme.md](https://github.com/lukeed/diff/blob/main/bench/readme.md) for the method, other libraries, edit costs and sizes.

## chars

| library              |       64B, 1 edit |     1KB, 5 edits |    16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits | 2KB unrelated |
| -------------------- | ----------------: | ---------------: | ----------------: | --------------: | ----------------: | ------------: |
| **@lukeed/diff**     | **7.93M / 3.18M** | **173K / 90.4K** | **15.3K / 10.6K** | **2.6K / 1.8K** |       **52 / 38** | **236 / 175** |
| diff                 |       234K / 208K |      9.8K / 8.8K |         640 / 575 |         61 / 48 | skipped / skipped |   2.20 / 3.55 |
| fast-diff            |      918K / 1.52M |    28.6K / 59.9K |        763 / 1.8K |         36 / 60 | skipped / skipped |     9.70 / 23 |
| diff-match-patch-es  |       945K / 762K |    31.4K / 45.4K |       2.8K / 1.9K |       210 / 381 | skipped / skipped |     9.08 / 23 |
| @jest/diff-sequences |     4.53M / 3.04M |    42.3K / 22.2K |        1.7K / 846 |         86 / 51 |       1.51 / 1.00 |       20 / 19 |

## words

| library                     |      1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |   2KB unrelated |
| --------------------------- | ----------------: | --------------: | ----------------: | --------------: |
| **@lukeed/diff**            | **63.3K / 51.1K** |   **276 / 165** |       **88 / 69** | **1.4K / 1.1K** |
| diff (`diffWords`)          |      8.2K / 10.3K |         32 / 28 | skipped / skipped |         35 / 40 |
| diff (`diffWordsWithSpace`) |     16.0K / 15.6K |         79 / 81 | skipped / skipped |         18 / 27 |
| @jest/diff-sequences        |     29.4K / 28.6K |         60 / 62 |       1.57 / 1.85 |       108 / 154 |

## lines

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **225K / 142K** |     **10.9K / 7.7K** |       **2.1K / 1.8K** |                    **96 / 76** |            **48 / 36** |
| @lukeed/diff (`file()`) |        214K / 136K |          7.7K / 6.2K |            1.1K / 854 |                        78 / 65 |                33 / 24 |
| diff                    |      35.5K / 33.3K |          1.0K / 1.3K |               28 / 39 |                    3.46 / 5.27 |      timeout / timeout |
| diff-match-patch-es     |      34.9K / 38.0K |           660 / 1.3K |              45 / 246 |                      7.31 / 26 |      skipped / skipped |
| fast-myers-diff         |       143K / 71.2K |          3.3K / 1.7K |             220 / 172 |                        28 / 18 |      skipped / skipped |
| @jest/diff-sequences    |        185K / 101K |          2.5K / 2.1K |             249 / 252 |                        28 / 27 |      skipped / skipped |

`diffWords` is not an exact edit script; see `diffWordsWithSpace` for a lossless comparison. `file()` adds word detail inside changed lines. For the `checker.ts` version pair it marked 77,343 UTF-16 units as changed, compared with 115,503 for `lines` alone.

The default aims for speed on heavy edits. In the 32KB `chars` case it marked 10,651 units as changed, versus 10,525 with `{ minimal: true }`. See the [full results](https://github.com/lukeed/diff/blob/main/bench/readme.md) for edit costs and minimal-mode timings.

## Memory

Bytes one warm call allocates, result included, measured in Node. Lower is better.

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **632 B** |            **12 KB** |             **34 KB** |         **6.1 KB** |            **894 KB** |               **6.5 KB** |                 **130 KB** |                          **6.46 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                   8.0 KB |                     174 KB |                              7.62 MB |
| diff                    |            8.8 KB |              2.37 MB |               32.0 MB |             195 KB |               46.4 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.42 MB |               34.0 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.2 KB |               367 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |               9.3 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. The figures estimate allocation per warm call, not peak or retained memory. `chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

## Size

Min+gz, measured with `bun build --minify`: `@lukeed/diff` 5.4KB for `chars`, `words`, and `lines`, or 3.9KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.
