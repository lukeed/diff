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
| **@lukeed/diff**     | **10.22M / 4.21M** | **243K / 142K** | **22.7K / 16.3K** | **3.7K / 2.9K** |      **103 / 75** | **2.5K / 3.1K** |
| Bun.diff †           |          2.82M / – |        153K / – |          9.3K / – |         611 / – |           231 / – |        5.5K / – |
| diff                 |        348K / 277K |   11.9K / 11.6K |         930 / 841 |         90 / 68 | skipped / skipped |     3.19 / 5.28 |
| fast-diff            |      1.72M / 1.86M |   52.6K / 82.5K |       1.6K / 2.2K |         63 / 83 | skipped / skipped |         18 / 32 |
| diff-match-patch-es  |      1.63M / 1.01M |   43.1K / 37.1K |       5.7K / 5.1K |       346 / 445 |       1.03 / 1.00 |         19 / 17 |
| @jest/diff-sequences |      6.46M / 3.93M |   76.9K / 34.1K |       3.1K / 1.4K |        187 / 79 |       1.56 / 1.47 |         31 / 28 |

## words

| library                     |     1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |   2KB unrelated |
| --------------------------- | ---------------: | --------------: | ----------------: | --------------: |
| **@lukeed/diff**            | **156K / 96.1K** |   **336 / 244** |     **145 / 128** | **9.7K / 8.6K** |
| Bun.diff †                  |         183K / – |         412 / – |           461 / – |       13.8K / – |
| diff (`diffWords`)          |    12.5K / 15.3K |         49 / 45 | skipped / skipped |         48 / 51 |
| diff (`diffWordsWithSpace`) |    25.3K / 26.1K |       108 / 112 | skipped / skipped |         26 / 37 |
| @jest/diff-sequences        |    36.7K / 35.7K |         69 / 84 |       2.10 / 2.92 |       173 / 209 |

## lines

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **329K / 188K** |     **14.1K / 9.7K** |       **3.2K / 2.6K** |                  **121 / 115** |            **66 / 57** |
| @lukeed/diff (`file()`) |        312K / 181K |         11.8K / 6.9K |           1.6K / 1.4K |                        94 / 89 |                44 / 34 |
| Bun.diff †              |          1.07M / – |            43.3K / – |              9.7K / – |                        258 / – |                105 / – |
| diff                    |      52.1K / 50.6K |          1.4K / 1.9K |               36 / 53 |                    4.88 / 7.78 |      skipped / skipped |
| diff-match-patch-es     |      54.2K / 58.6K |          1.1K / 1.6K |              97 / 199 |                        12 / 21 |      skipped / skipped |
| fast-myers-diff         |       209K / 93.7K |          4.2K / 2.3K |             282 / 237 |                        34 / 26 |      skipped / skipped |
| @jest/diff-sequences    |        253K / 132K |          3.6K / 2.9K |             301 / 361 |                        42 / 35 |         0.84 / skipped |

`diffWords` is not an exact edit script; see `diffWordsWithSpace` for a lossless comparison. `file()` adds word detail inside changed lines. For the `checker.ts` version pair it marked 77,417 UTF-16 units as changed, compared with 115,503 for `lines` alone.

The default aims for speed on heavy edits. In the 32KB `chars` case it marked 10,579 units as changed, versus 10,505 with `{ minimal: true }`. See the [full results](https://github.com/lukeed/diff/blob/main/bench/readme.md) for edit costs and minimal-mode timings.

## Memory

Bytes one warm call allocates, result included, measured in Node. Lower is better.

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **632 B** |            **11 KB** |             **37 KB** |         **5.4 KB** |            **896 KB** |               **6.5 KB** |                 **130 KB** |                          **6.53 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                   8.0 KB |                     174 KB |                              7.69 MB |
| diff                    |            8.8 KB |              2.38 MB |               32.0 MB |             192 KB |               46.3 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.41 MB |               35.7 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.1 KB |               330 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |                13 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. The figures estimate allocation per warm call, not peak or retained memory. `chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

## Size

Min+gz, measured with `bun build --minify`: `@lukeed/diff` 6.2KB for `chars`, `words`, and `lines`, or 4.8KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.
