# Benchmarks

Apple M1 Max, 64 GB. Bun 1.4.4 and Node v26.12.1. [mitata](https://github.com/evanwashere/mitata) 1.0.34. Each library runs with its defaults.

```sh
bun run bench         # verify, then mitata in bun and node
bun run bench:report  # print these tables from bench/results
bun run bench:size    # bundle sizes
```

## Method

- **Inputs:** prose comes from a Project Gutenberg book, with seeded random edits. Code comes from TypeScript's `checker.ts`. The real case diffs `checker.ts` v5.8.3 against v5.9.2. Every runtime gets the same inputs. See `fixtures.ts`.
- **Checks:** `verify.ts` runs each library once per case in a child process, with a 20s limit. It turns the output into edit ranges and confirms they turn `a` into `b`. "Cost" is the number of UTF-16 units marked as changed, so lower is better. When the edits are the same size, the cost should be the same for every library.
- **Timing:** a case is skipped for a library if one call takes over 1s, times out, or errors. Every case is warmed up before mitata runs.
- **Array libraries:** libraries that diff arrays (`fast-myers-diff`, `@jest/diff-sequences`, `fast-array-diff`, `mdiff`, `difflib`) get the same tokens as `textdiff`. The time to split the text is included.
- **`diff`:** `diffWords` takes whitespace in unchanged text from the new string, so it is not an exact a→b script. `diffWordsWithSpace` is exact, and it is listed apart.
- **`@vscode/diff`:** it refines changed lines down to characters, so its line cost is lower by design. Its WASM backend panics with "capacity overflow" on every case above 100 lines.
- **`myers-diff`:** it gives an invalid script on unrelated chars. Applied with its own positions, the result is not `b`.

Each time cell shows the mean time per call, and in brackets how many times slower it is than `textdiff` (default `auto` mode).

## Size

| library | import | min | min+gz |
| --- | --- | ---: | ---: |
| textdiff | `export { chars, words, lines } from "textdiff";` | 8.2KB | 3.5KB |
| diff | `export { diffChars, diffWords, diffLines } from "diff";` | 7.2KB | 2.7KB |
| fast-diff | `export { default } from "fast-diff";` | 8.4KB | 3.3KB |
| diff-match-patch | `export { default } from "diff-match-patch";` | 19.9KB | 6.5KB |
| @sanity/diff-match-patch | `export { makeDiff } from "@sanity/diff-match-patch";` | 8.8KB | 3.5KB |
| diff-match-patch-es | `export { diffMain, diffLinesToChars, diffCharsToLines } from "diff-match-patch-es";` | 7.5KB | 2.9KB |
| fast-myers-diff | `export { calcSlices } from "fast-myers-diff";` | 4.1KB | 1.8KB |
| @jest/diff-sequences | `export { default } from "@jest/diff-sequences";` | 5.0KB | 2.1KB |
| fast-array-diff | `export { getPatch } from "fast-array-diff";` | 3.9KB | 1.6KB |
| myers-diff | `export { diff } from "myers-diff";` | 5.2KB | 2.2KB |
| mdiff | `export { Diff } from "mdiff";` | 2.6KB | 1.2KB |
| @jsonjoy.com/diff | `export { str, word, line } from "@jsonjoy.com/diff";` | 48.6KB | 17.8KB |
| difflib | `export { SequenceMatcher } from "difflib";` | 92.0KB | 29.3KB |
| @vscode/diff | `export { createDiffComputer } from "@vscode/diff";` | 38.8KB | 11.6KB |
| textdiff: chars only | `export { chars } from "textdiff";` | 5.6KB | 2.5KB |
| textdiff: lines only | `export { lines } from "textdiff";` | 6.0KB | 2.7KB |

`@vscode/diff` also loads a 117.5KB `.wasm` file for its WASM backend.

## Results

### chars: bun 1.4.4

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff | **130ns** | **11.4µs** | **157.2µs** | **2.02ms** | **5.17ms** |
| textdiff (fast) | 134ns (1.0×) | 11.3µs (1.0×) | 154.0µs (1.0×) | 2.00ms (1.0×) | 1.63ms (0.3×) |
| diff | 2.54µs (20×) | 82.2µs (7.2×) | 1.21ms (7.7×) | 12.6ms (6.2×) | 327.9ms (63×) |
| fast-diff | 542ns (4.2×) | 19.7µs (1.7×) | 744.2µs (4.7×) | 15.6ms (7.7×) | 57.1ms (11×) |
| diff-match-patch | 494ns (3.8×) | 21.4µs (1.9×) | 235.5µs (1.5×) | 3.74ms (1.9×) | 104.5ms (20×) |
| @sanity/diff-match-patch | 648ns (5.0×) | 23.2µs (2.0×) | 241.8µs (1.5×) | 3.69ms (1.8×) | 103.3ms (20×) |
| diff-match-patch-es | 531ns (4.1×) | 20.3µs (1.8×) | 218.1µs (1.4×) | 3.41ms (1.7×) | 101.3ms (20×) |
| fast-myers-diff | 726ns (5.6×) | 23.1µs (2.0×) | 594.3µs (3.8×) | 9.51ms (4.7×) | 53.7ms (10×) |
| @jest/diff-sequences | 189ns (1.5×) | 17.8µs (1.6×) | 493.6µs (3.1×) | 6.84ms (3.4×) | 38.1ms (7.4×) |
| fast-array-diff | 110.5µs (851×) | 18.3ms (1610×) | skipped | timeout | skipped |
| myers-diff | 306.5µs (2360×) | 95.5ms (8375×) | timeout | timeout | skipped |
| mdiff | 2.01µs (15×) | 75.3µs (6.6×) | 1.46ms (9.3×) | 23.6ms (12×) | 60.1ms (12×) |
| @jsonjoy.com/diff | 553ns (4.3×) | 62.4µs (5.5×) | 1.89ms (12×) | 31.4ms (16×) | 95.4ms (18×) |

### chars: node v26.12.1

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff | **395ns** | **19.2µs** | **291.9µs** | **4.04ms** | **7.60ms** |
| textdiff (fast) | 395ns (1.0×) | 19.3µs (1.0×) | 289.5µs (1.0×) | 4.08ms (1.0×) | 2.32ms (0.3×) |
| diff | 3.97µs (10×) | 103.6µs (5.4×) | 1.52ms (5.2×) | 18.4ms (4.5×) | 243.9ms (32×) |
| fast-diff | 590ns (1.5×) | 13.4µs (0.7×) | 533.1µs (1.8×) | 13.6ms (3.4×) | 40.5ms (5.3×) |
| diff-match-patch | 776ns (2.0×) | 19.9µs (1.0×) | 234.8µs (0.8×) | 3.00ms (0.7×) | 43.7ms (5.8×) |
| @sanity/diff-match-patch | 1.01µs (2.6×) | 20.4µs (1.1×) | 238.7µs (0.8×) | 3.04ms (0.8×) | 41.8ms (5.5×) |
| diff-match-patch-es | 903ns (2.3×) | 18.9µs (1.0×) | 218.1µs (0.7×) | 2.79ms (0.7×) | 41.9ms (5.5×) |
| fast-myers-diff | 1.57µs (4.0×) | 74.7µs (3.9×) | 2.04ms (7.0×) | 36.8ms (9.1×) | 86.6ms (11×) |
| @jest/diff-sequences | 348ns (0.9×) | 48.1µs (2.5×) | 1.15ms (3.9×) | 20.3ms (5.0×) | 51.5ms (6.8×) |
| fast-array-diff | 138.2µs (350×) | 21.3ms (1106×) | skipped | timeout | skipped |
| myers-diff | 90.2µs (228×) | 21.6ms (1123×) | timeout | timeout | skipped |
| mdiff | 2.94µs (7.4×) | 108.5µs (5.6×) | 2.17ms (7.4×) | 40.7ms (10×) | 81.2ms (11×) |
| @jsonjoy.com/diff | 700ns (1.8×) | 27.8µs (1.4×) | 808.0µs (2.8×) | 16.4ms (4.1×) | 50.4ms (6.6×) |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff | 2 | 29 | 120 | 307 | 2,408 |
| textdiff (fast) | 2 | 29 | 120 | 307 | 2,482 |
| diff | 2 | 29 | 120 | 307 | 2,390 |
| fast-diff | 2 | 29 | 120 | 307 | 2,390 |
| diff-match-patch | 2 | 29 | 120 | 307 | 2,390 |
| @sanity/diff-match-patch | 2 | 29 | 120 | 307 | 2,390 |
| diff-match-patch-es | 2 | 29 | 120 | 307 | 2,390 |
| fast-myers-diff | 2 | 29 | 120 | 307 | 2,390 |
| @jest/diff-sequences | 2 | 29 | 120 | 307 | 2,390 |
| fast-array-diff | 2 | 29 | 120 | timeout | 2,390 |
| myers-diff | 2 | 29 | timeout | timeout | invalid |
| mdiff | 2 | 29 | 120 | 307 | 2,390 |
| @jsonjoy.com/diff | 2 | 29 | 120 | 307 | 2,390 |

### words: bun 1.4.4

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff | **26.8µs** | **439.9µs** | **8.80ms** | **772.8µs** |
| textdiff (fast) | 26.6µs (1.0×) | 440.6µs (1.0×) | 8.70ms (1.0×) | 377.8µs (0.5×) |
| diff | 89.1µs (3.3×) | 1.12ms (2.5×) | 21.0ms (2.4×) | 23.7ms (31×) |
| diff (diffWordsWithSpace) | 52.9µs (2.0×) | 675.2µs (1.5×) | 9.89ms (1.1×) | 40.5ms (52×) |
| fast-myers-diff | 31.3µs (1.2×) | 571.8µs (1.3×) | 12.6ms (1.4×) | 7.89ms (10×) |
| @jest/diff-sequences | 29.0µs (1.1×) | 570.5µs (1.3×) | 13.3ms (1.5×) | 5.89ms (7.6×) |
| fast-array-diff | 4.85ms (181×) | 204.7ms (465×) | skipped | 478.8ms (620×) |
| myers-diff | 2.11ms (79×) | skipped | timeout | 17.3ms (22×) |
| mdiff | 51.5µs (1.9×) | 853.5µs (1.9×) | 18.3ms (2.1×) | 8.99ms (12×) |
| @jsonjoy.com/diff | 47.6µs (1.8×) | 683.1µs (1.6×) | 13.7ms (1.6×) | 7.72ms (10.0×) |

### words: node v26.12.1

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff | **41.8µs** | **676.6µs** | **13.0ms** | **1.12ms** |
| textdiff (fast) | 41.9µs (1.0×) | 660.6µs (1.0×) | 13.1ms (1.0×) | 567.9µs (0.5×) |
| diff | 88.3µs (2.1×) | 1.13ms (1.7×) | 23.1ms (1.8×) | 21.8ms (20×) |
| diff (diffWordsWithSpace) | 56.6µs (1.4×) | 713.0µs (1.1×) | 10.9ms (0.8×) | 32.6ms (29×) |
| fast-myers-diff | 47.8µs (1.1×) | 838.5µs (1.2×) | 18.2ms (1.4×) | 9.75ms (8.7×) |
| @jest/diff-sequences | 37.7µs (0.9×) | 674.3µs (1.0×) | 16.1ms (1.2×) | 6.74ms (6.0×) |
| fast-array-diff | 5.63ms (135×) | 228.3ms (337×) | skipped | 451.7ms (405×) |
| myers-diff | 603.4µs (14×) | skipped | timeout | 5.72ms (5.1×) |
| mdiff | 59.4µs (1.4×) | 950.0µs (1.4×) | 21.6ms (1.7×) | 9.29ms (8.3×) |
| @jsonjoy.com/diff | 71.3µs (1.7×) | 998.7µs (1.5×) | 20.0ms (1.5×) | 4.55ms (4.1×) |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff | 78 | 734 | 738 | 3,374 |
| textdiff (fast) | 78 | 734 | 738 | 3,354 |
| diff | unverified | unverified | unverified | unverified |
| diff (diffWordsWithSpace) | 78 | 732 | 738 | 3,364 |
| fast-myers-diff | 78 | 734 | 738 | 3,358 |
| @jest/diff-sequences | 78 | 734 | 738 | 3,374 |
| fast-array-diff | 78 | 734 | 738 | 3,354 |
| myers-diff | unverified | unverified | timeout | unverified |
| mdiff | 78 | 734 | 738 | 3,362 |
| @jsonjoy.com/diff | 78 | 734 | 722 | 3,344 |

### lines: bun 1.4.4

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff | **10.3µs** | **264.1µs** | **923.8µs** | **9.09ms** |
| textdiff (fast) | 10.3µs (1.0×) | 265.1µs (1.0×) | 518.8µs (0.6×) | 8.79ms (1.0×) |
| diff | 19.8µs (1.9×) | 662.1µs (2.5×) | 575.8ms (623×) | 190.0ms (21×) |
| diff-match-patch | 18.9µs (1.8×) | 1.11ms (4.2×) | 343.2ms (371×) | 100.6ms (11×) |
| diff-match-patch-es | 18.1µs (1.8×) | 994.3µs (3.8×) | 336.0ms (364×) | 94.9ms (10×) |
| fast-myers-diff | 5.96µs (0.6×) | 319.7µs (1.2×) | 96.0ms (104×) | 31.5ms (3.5×) |
| @jest/diff-sequences | 4.69µs (0.5×) | 311.2µs (1.2×) | 68.9ms (75×) | 25.2ms (2.8×) |
| fast-array-diff | 265.1µs (26×) | 63.1ms (239×) | skipped | timeout |
| myers-diff | 950.3µs (92×) | 549.1ms (2079×) | skipped | timeout |
| mdiff | 8.67µs (0.8×) | 445.6µs (1.7×) | 103.3ms (112×) | 37.2ms (4.1×) |
| @jsonjoy.com/diff | 214.6µs (21×) | 49.6ms (188×) | timeout | timeout |
| difflib | 26.3µs (2.5×) | 3.51ms (13×) | 1.03ms (1.1×) | 190.9ms (21×) |
| @vscode/diff | 116.3µs (11×) | 2.62ms (9.9×) | timeout | 514.9ms (57×) |
| @vscode/diff (wasm) | 162.7µs (16×) | error | error | error |

### lines: node v26.12.1

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff | **17.9µs** | **351.5µs** | **1.30ms** | **12.8ms** |
| textdiff (fast) | 17.7µs (1.0×) | 350.5µs (1.0×) | 741.8µs (0.6×) | 12.3ms (1.0×) |
| diff | 23.3µs (1.3×) | 672.9µs (1.9×) | 400.7ms (308×) | 145.2ms (11×) |
| diff-match-patch | 27.1µs (1.5×) | 735.4µs (2.1×) | 71.2ms (55×) | 36.9ms (2.9×) |
| diff-match-patch-es | 23.6µs (1.3×) | 657.4µs (1.9×) | 68.4ms (53×) | 34.9ms (2.7×) |
| fast-myers-diff | 13.2µs (0.7×) | 581.9µs (1.7×) | 130.6ms (101×) | 50.1ms (3.9×) |
| @jest/diff-sequences | 9.72µs (0.5×) | 498.3µs (1.4×) | 79.3ms (61×) | 34.8ms (2.7×) |
| fast-array-diff | 337.3µs (19×) | 72.6ms (207×) | skipped | timeout |
| myers-diff | 231.6µs (13×) | 89.5ms (255×) | skipped | timeout |
| mdiff | 15.4µs (0.9×) | 622.8µs (1.8×) | 123.0ms (95×) | 49.1ms (3.8×) |
| @jsonjoy.com/diff | 113.8µs (6.4×) | 24.6ms (70×) | timeout | timeout |
| difflib | 36.5µs (2.0×) | 4.72ms (13×) | 986.2µs (0.8×) | 425.7ms (33×) |
| @vscode/diff | 120.6µs (6.7×) | 2.23ms (6.4×) | timeout | 350.8ms (27×) |
| @vscode/diff (wasm) | 184.5µs (10×) | error | error | error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff | 62 | 2,753 | 213,541 | 115,503 |
| textdiff (fast) | 62 | 2,753 | 213,493 | 115,503 |
| diff | 62 | 2,753 | 213,579 | 115,503 |
| diff-match-patch | 62 | 2,753 | 213,515 | 115,399 |
| diff-match-patch-es | 62 | 2,753 | 213,515 | 115,399 |
| fast-myers-diff | 62 | 2,753 | 213,515 | 115,503 |
| @jest/diff-sequences | 62 | 2,753 | 213,645 | 115,503 |
| fast-array-diff | 62 | 2,753 | 213,589 | timeout |
| myers-diff | 62 | 2,753 | 213,645 | timeout |
| mdiff | 62 | 2,753 | 213,645 | 115,399 |
| @jsonjoy.com/diff | 62 | 2,945 | timeout | timeout |
| difflib | 62 | 2,753 | 215,209 | 115,849 |
| @vscode/diff | 62 | 1,529 | timeout | 65,345 |
| @vscode/diff (wasm) | 62 | error | error | error |
