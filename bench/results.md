# @lukeed/diff benchmark results

Measured on a Linux x64 VM (AMD EPYC 9V74, 2 vCPUs, 4 GB) with Node v26.15.0 and Bun 1.4.5. The tables show median times and estimated allocation per warm call. Lower is better.

Times are in microseconds (µs). CPU includes user and system time across process threads, so it can exceed elapsed time. Allocation is in bytes (B), including the result and typed array buffers, not peak or retained memory.

## One insertion in a large file

The input is TypeScript v5.8.3’s `checker.ts` (53,015 lines) with one `X` inserted after the first `return` past the midpoint. The `chars` case (`charsSparse`) includes the temporary slices used to scan the equal prefix and suffix.

| Case           | Node elapsed (µs) | Bun elapsed (µs) | Node CPU (µs) | Bun CPU (µs) | Node allocation (B) |
| :------------- | ----------------: | ---------------: | ------------: | -----------: | ------------------: |
| `chars`        |            176.07 |           566.61 |        175.97 |       568.34 |               2,552 |
| `words`        |            178.59 |           574.04 |        178.97 |       578.71 |               3,668 |
| `lines`        |            176.48 |           566.56 |        176.54 |       567.20 |               2,680 |
| `file`         |            182.85 |           572.50 |        182.97 |       574.81 |               6,012 |
| `patch.create` |            801.47 |         1,144.25 |        798.88 |     1,147.89 |               4,080 |
| `patch.parse`  |             0.511 |            0.419 |         0.511 |        0.420 |               1,136 |
| `patch.apply`  |            575.66 |           468.42 |        575.22 |       469.62 |               2,152 |

## Characters and words

K = 1,024 UTF-16 code units. The edit counts are seeded mutations, not the length of the resulting edit script. Rows marked `minimal` use `{ minimal: true }`.

| Case                              | Node elapsed (µs) | Bun elapsed (µs) | Node CPU (µs) | Bun CPU (µs) | Node allocation (B) |
| :-------------------------------- | ----------------: | ---------------: | ------------: | -----------: | ------------------: |
| `chars` 64 units, 1 edit          |             0.128 |            0.109 |         0.128 |        0.108 |                 504 |
| `chars` 64 units, 1 edit, minimal |             0.134 |            0.124 |         0.134 |        0.124 |                 504 |
| `chars` 1K, 5 edits               |              7.27 |             4.91 |          7.58 |         4.92 |               1,988 |
| `chars` 1K, 5 edits, minimal      |              7.53 |             4.92 |          7.65 |         4.92 |               1,988 |
| `chars` 16K, 20 edits             |             75.40 |            57.65 |         76.20 |        58.16 |              12,200 |
| `chars` 16K, 20 edits, minimal    |             75.91 |            58.05 |         76.41 |        58.02 |              12,200 |
| `chars` 256K, 50 edits            |            454.58 |           379.07 |        455.55 |       380.73 |              35,108 |
| `chars` 256K, 50 edits, minimal   |            450.45 |           380.97 |        451.79 |       381.66 |              35,108 |
| `chars` 32K, 2,000 edits          |         23,389.03 |        17,972.62 |     23,238.00 |    18,022.33 |           1,470,071 |
| `chars` 32K, 2,000 edits, minimal |        269,327.62 |       182,601.92 |    269,075.00 |   185,364.00 |           1,469,751 |
| `chars` 2K unrelated              |          5,021.67 |         3,942.81 |      5,014.30 |     3,958.07 |             215,744 |
| `chars` 2K unrelated, minimal     |         15,141.35 |        10,238.24 |     15,155.88 |    10,316.82 |             217,080 |
| `words` 1K, 5 edits               |             11.31 |             7.34 |         11.82 |         7.32 |               6,180 |
| `words` 1K, 5 edits, minimal      |             11.80 |             7.43 |         12.33 |         7.46 |               6,180 |
| `words` 16K, 20 edits             |            167.27 |           120.18 |        168.21 |       123.21 |              71,380 |
| `words` 16K, 20 edits, minimal    |            171.09 |           120.63 |        172.91 |       121.07 |              71,380 |
| `words` 256K, 50 edits            |          4,430.84 |         3,535.13 |      4,435.85 |     3,575.81 |             915,328 |
| `words` 256K, 50 edits, minimal   |          4,429.62 |         3,481.84 |      4,429.92 |     3,509.94 |             915,328 |
| `words` 64K, 3,000 edits          |         12,813.44 |        10,222.12 |     12,986.00 |    10,288.36 |           2,910,308 |
| `words` 64K, 3,000 edits, minimal |         55,221.11 |        34,613.49 |     55,905.00 |    36,021.00 |           2,914,732 |
| `words` 2K unrelated              |            782.99 |           600.14 |        786.46 |       596.97 |             170,061 |
| `words` 2K unrelated, minimal     |            777.66 |           532.52 |        781.05 |       532.54 |             170,061 |

## Lines and files

“Checker versions” uses `checker.ts` from TypeScript v5.8.3 and v5.9.2. The 8,000-edit case applies seeded changes to the v5.8.3 file.

| Case                           | Node elapsed (µs) | Bun elapsed (µs) | Node CPU (µs) | Bun CPU (µs) | Node allocation (B) |
| :----------------------------- | ----------------: | ---------------: | ------------: | -----------: | ------------------: |
| `lines` 100 lines, 3 edits     |              6.47 |             3.62 |          6.73 |         3.62 |               6,496 |
| `lines` 2,000 lines, 30 edits  |            102.89 |            73.96 |        103.76 |        73.86 |             133,532 |
| `lines` 2,000 lines, 400 edits |            452.96 |           387.40 |        455.42 |       389.01 |             345,433 |
| `lines` 2,000 unrelated lines  |            923.13 |           780.46 |        927.27 |       782.69 |             391,469 |
| `lines` checker versions       |         10,694.65 |         9,326.89 |     10,819.20 |     9,398.69 |           6,780,709 |
| `lines` checker, 8,000 edits   |         23,473.31 |        20,276.35 |     24,092.20 |    20,355.83 |           8,564,648 |
| `file` 100 lines, 3 edits      |              6.67 |             3.73 |          6.85 |         3.74 |               7,152 |
| `file` 2,000 lines, 30 edits   |            148.41 |            99.08 |        164.05 |        99.65 |             161,120 |
| `file` 2,000 lines, 400 edits  |          1,013.00 |           781.80 |      1,111.25 |       785.86 |             726,981 |
| `file` 2,000 unrelated lines   |          6,097.15 |         5,245.42 |      6,514.30 |     5,536.09 |           2,079,810 |
| `file` checker versions        |         13,961.10 |        12,781.48 |     14,806.38 |    14,045.50 |           7,986,705 |
| `file` checker, 8,000 edits    |         37,808.77 |        31,833.58 |     40,718.00 |    33,939.67 |          16,261,832 |

## Patches

`parse` and `apply` use prebuilt patch text. `apply` includes parsing. The two extra rows marked “+ read” also read the middle character of the returned string, which can force the engine to materialize it.

| Case                                  | Node elapsed (µs) | Bun elapsed (µs) | Node CPU (µs) | Bun CPU (µs) | Node allocation (B) |
| :------------------------------------ | ----------------: | ---------------: | ------------: | -----------: | ------------------: |
| `patch.create` checker versions       |         12,254.25 |        10,813.44 |     12,319.22 |    10,970.60 |           7,096,909 |
| `patch.parse` checker versions        |            110.00 |            93.38 |        109.72 |        94.65 |             210,632 |
| `patch.apply` checker versions        |          1,477.45 |         1,290.45 |      1,480.29 |     1,283.08 |             398,816 |
| `patch.create` checker, 8,000 edits   |         29,143.72 |        24,042.93 |     29,717.00 |    24,982.40 |          12,833,392 |
| `patch.parse` checker, 8,000 edits    |          2,335.12 |         1,846.21 |      2,453.46 |     1,922.16 |           2,985,352 |
| `patch.apply` checker, 8,000 edits    |          7,717.87 |         6,443.65 |      9,907.86 |     6,915.68 |           5,766,168 |
| `patch.apply` local insertion + read  |            797.58 |           805.13 |        801.30 |       832.55 |           6,053,496 |
| `patch.apply` checker versions + read |          1,836.28 |         1,714.98 |      1,844.89 |     1,746.09 |           6,533,264 |

## Bundle size

Minified and gzipped with Bun 1.4.5: **5,564 B** for `chars`, `words` and `lines` together, or **4,041 B** for `chars` alone. See the [size tables](readme.md#size) for the imports used.

## Method

- **Timing:** Five fresh processes per case and runtime. Each process warmed up for at least 520 ms, then ran nine calibrated batches. The tables report the median of the five process medians. Imports and input preparation were outside the timed region.
- **Allocation:** A separate Node process measured 11 warm `heapUsed + arrayBuffers` deltas with the result still reachable. We forced GC before each sample, excluded samples overlapping GC and subtracted the cost of measuring an empty call.
- **Inputs:** See [fixtures.ts](fixtures.ts) for seeded cases and [scripts/compare.ts](scripts/compare.ts) for the local insertion and patch inputs. The [cross-library benchmarks](readme.md#results) use mitata averages rather than isolated medians.
