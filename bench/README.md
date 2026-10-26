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

Each speed cell shows operations per second (1 / mean time per call). The number in brackets is the speed relative to `textdiff (auto)`: above 1× is faster, below 1× is slower. `textdiff` appears once for each mode.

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

### chars: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff (auto) | **7.55M** | **87.3K** | **6.4K** | **498** | **176** |
| textdiff (fast) | 7.50M (0.99×) | 87.5K (1.00×) | 6.5K (1.01×) | 497 (1.00×) | 562 (3.20×) |
| textdiff (minimal) | 7.49M (0.99×) | 87.2K (1.00×) | 6.6K (1.03×) | 499 (1.00×) | 54 (0.31×) |
| diff | 391K (0.05×) | 12.2K (0.14×) | 834 (0.13×) | 80 (0.16×) | 3.12 (0.02×) |
| fast-diff | 1.84M (0.24×) | 50.5K (0.58×) | 1.4K (0.21×) | 64 (0.13×) | 18 (0.10×) |
| diff-match-patch | 2.01M (0.27×) | 47.4K (0.54×) | 4.2K (0.66×) | 267 (0.54×) | 9.58 (0.05×) |
| @sanity/diff-match-patch | 1.54M (0.20×) | 43.0K (0.49×) | 4.2K (0.66×) | 275 (0.55×) | 9.76 (0.06×) |
| diff-match-patch-es | 1.87M (0.25×) | 48.5K (0.56×) | 4.6K (0.72×) | 298 (0.60×) | 9.87 (0.06×) |
| fast-myers-diff | 1.37M (0.18×) | 43.3K (0.50×) | 1.7K (0.26×) | 105 (0.21×) | 19 (0.11×) |
| @jest/diff-sequences | 5.48M (0.73×) | 56.5K (0.65×) | 2.1K (0.32×) | 146 (0.29×) | 26 (0.15×) |
| fast-array-diff | 9.3K (0.00×) | 56 (0.00×) | skipped | timeout | skipped |
| myers-diff | 3.2K (0.00×) | 11 (0.00×) | timeout | timeout | skipped |
| mdiff | 500K (0.07×) | 13.3K (0.15×) | 689 (0.11×) | 42 (0.09×) | 17 (0.09×) |
| @jsonjoy.com/diff | 1.78M (0.24×) | 15.5K (0.18×) | 549 (0.09×) | 33 (0.07×) | 10 (0.06×) |

### chars: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff (auto) | **2.60M** | **51.0K** | **3.5K** | **244** | **131** |
| textdiff (fast) | 2.60M (1.00×) | 51.0K (1.00×) | 3.5K (1.00×) | 243 (1.00×) | 427 (3.27×) |
| textdiff (minimal) | 2.60M (1.00×) | 51.2K (1.00×) | 3.5K (1.00×) | 245 (1.00×) | 42 (0.32×) |
| diff | 261K (0.10×) | 9.2K (0.18×) | 640 (0.19×) | 53 (0.22×) | 4.22 (0.03×) |
| fast-diff | 1.84M (0.71×) | 76.1K (1.49×) | 1.9K (0.54×) | 73 (0.30×) | 25 (0.19×) |
| diff-match-patch | 1.41M (0.54×) | 53.7K (1.05×) | 4.5K (1.29×) | 341 (1.40×) | 23 (0.18×) |
| @sanity/diff-match-patch | 1.09M (0.42×) | 53.0K (1.04×) | 4.4K (1.28×) | 339 (1.39×) | 24 (0.18×) |
| diff-match-patch-es | 1.21M (0.47×) | 56.9K (1.12×) | 4.9K (1.41×) | 368 (1.50×) | 24 (0.18×) |
| fast-myers-diff | 646K (0.25×) | 13.5K (0.27×) | 487 (0.14×) | 27 (0.11×) | 12 (0.09×) |
| @jest/diff-sequences | 2.86M (1.10×) | 20.9K (0.41×) | 875 (0.25×) | 50 (0.20×) | 19 (0.15×) |
| fast-array-diff | 7.5K (0.00×) | 48 (0.00×) | skipped | timeout | skipped |
| myers-diff | 11.0K (0.00×) | 46 (0.00×) | timeout | timeout | skipped |
| mdiff | 347K (0.13×) | 9.2K (0.18×) | 458 (0.13×) | 25 (0.10×) | 12 (0.09×) |
| @jsonjoy.com/diff | 1.53M (0.59×) | 36.4K (0.71×) | 1.2K (0.36×) | 61 (0.25×) | 20 (0.15×) |

### chars: edit cost (UTF-16 units marked changed; lower is better)

| library | 64B, 1 edit | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: | ---: |
| textdiff (auto) | 2 | 29 | 120 | 307 | 2,408 |
| textdiff (fast) | 2 | 29 | 120 | 307 | 2,482 |
| textdiff (minimal) | 2 | 29 | 120 | 307 | 2,390 |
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

### words: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | **36.4K** | **2.3K** | **114** | **1.2K** |
| textdiff (fast) | 37.4K (1.03×) | 2.2K (1.00×) | 114 (1.00×) | 2.4K (2.03×) |
| textdiff (minimal) | 37.4K (1.03×) | 2.3K (1.00×) | 114 (1.00×) | 1.2K (1.00×) |
| diff | 11.4K (0.31×) | 909 (0.40×) | 48 (0.42×) | 42 (0.04×) |
| diff (diffWordsWithSpace) | 18.9K (0.52×) | 1.5K (0.66×) | 101 (0.88×) | 25 (0.02×) |
| fast-myers-diff | 31.8K (0.87×) | 1.7K (0.77×) | 79 (0.69×) | 126 (0.10×) |
| @jest/diff-sequences | 34.5K (0.95×) | 1.7K (0.77×) | 75 (0.65×) | 170 (0.14×) |
| fast-array-diff | 214 (0.01×) | 5.02 (0.00×) | skipped | 2.12 (0.00×) |
| myers-diff | 473 (0.01×) | skipped | timeout | 58 (0.05×) |
| mdiff | 19.4K (0.53×) | 1.2K (0.51×) | 54 (0.47×) | 111 (0.09×) |
| @jsonjoy.com/diff | 20.8K (0.57×) | 1.5K (0.65×) | 73 (0.64×) | 131 (0.11×) |

### words: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | **23.6K** | **1.5K** | **77** | **894** |
| textdiff (fast) | 23.5K (1.00×) | 1.5K (1.02×) | 77 (1.00×) | 1.8K (1.96×) |
| textdiff (minimal) | 23.5K (1.00×) | 1.5K (1.02×) | 78 (1.01×) | 899 (1.01×) |
| diff | 11.6K (0.49×) | 897 (0.61×) | 43 (0.56×) | 46 (0.05×) |
| diff (diffWordsWithSpace) | 17.6K (0.75×) | 1.4K (0.95×) | 93 (1.21×) | 31 (0.03×) |
| fast-myers-diff | 21.1K (0.89×) | 1.2K (0.81×) | 55 (0.72×) | 103 (0.12×) |
| @jest/diff-sequences | 26.5K (1.12×) | 1.5K (1.01×) | 63 (0.82×) | 150 (0.17×) |
| fast-array-diff | 181 (0.01×) | 4.45 (0.00×) | skipped | 2.25 (0.00×) |
| myers-diff | 1.7K (0.07×) | skipped | timeout | 175 (0.20×) |
| mdiff | 17.2K (0.73×) | 1.1K (0.72×) | 46 (0.60×) | 109 (0.12×) |
| @jsonjoy.com/diff | 14.0K (0.59×) | 980 (0.67×) | 50 (0.65×) | 220 (0.25×) |

### words: edit cost (UTF-16 units marked changed; lower is better)

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | 78 | 734 | 738 | 3,374 |
| textdiff (fast) | 78 | 734 | 738 | 3,354 |
| textdiff (minimal) | 78 | 734 | 738 | 3,374 |
| diff | unverified | unverified | unverified | unverified |
| diff (diffWordsWithSpace) | 78 | 732 | 738 | 3,364 |
| fast-myers-diff | 78 | 734 | 738 | 3,358 |
| @jest/diff-sequences | 78 | 734 | 738 | 3,374 |
| fast-array-diff | 78 | 734 | 738 | 3,354 |
| myers-diff | unverified | unverified | timeout | unverified |
| mdiff | 78 | 734 | 738 | 3,362 |
| @jsonjoy.com/diff | 78 | 734 | 722 | 3,344 |

### lines: bun 1.4.4 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | **96.9K** | **3.8K** | **1.0K** | **110** |
| textdiff (fast) | 98.0K (1.01×) | 3.8K (1.00×) | 1.8K (1.81×) | 115 (1.05×) |
| textdiff (minimal) | 98.3K (1.01×) | 3.8K (1.00×) | 1.0K (1.00×) | 110 (1.00×) |
| diff | 51.0K (0.53×) | 1.5K (0.40×) | 1.74 (0.00×) | 5.15 (0.05×) |
| diff-match-patch | 53.8K (0.56×) | 892 (0.24×) | 2.71 (0.00×) | 9.55 (0.09×) |
| diff-match-patch-es | 55.6K (0.57×) | 1.0K (0.27×) | 2.97 (0.00×) | 10 (0.10×) |
| fast-myers-diff | 168K (1.73×) | 3.1K (0.83×) | 10 (0.01×) | 32 (0.29×) |
| @jest/diff-sequences | 213K (2.20×) | 3.2K (0.85×) | 15 (0.01×) | 39 (0.36×) |
| fast-array-diff | 3.8K (0.04×) | 16 (0.00×) | skipped | timeout |
| myers-diff | 1.1K (0.01×) | 1.87 (0.00×) | skipped | timeout |
| mdiff | 116K (1.19×) | 2.2K (0.59×) | 9.58 (0.01×) | 27 (0.24×) |
| @jsonjoy.com/diff | 4.7K (0.05×) | 20 (0.01×) | timeout | timeout |
| difflib | 37.4K (0.39×) | 284 (0.08×) | 975 (0.97×) | 5.09 (0.05×) |
| @vscode/diff | 8.7K (0.09×) | 388 (0.10×) | timeout | 1.95 (0.02×) |
| @vscode/diff (wasm) | 6.2K (0.06×) | error | error | error |

### lines: node v26.12.1 (ops/sec, higher is better; (n×) is speed relative to textdiff (auto))

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | **55.2K** | **2.8K** | **765** | **78** |
| textdiff (fast) | 56.4K (1.02×) | 2.8K (0.99×) | 1.3K (1.75×) | 82 (1.05×) |
| textdiff (minimal) | 55.1K (1.00×) | 2.8K (0.99×) | 766 (1.00×) | 79 (1.00×) |
| diff | 43.6K (0.79×) | 1.5K (0.53×) | 2.48 (0.00×) | 6.92 (0.09×) |
| diff-match-patch | 40.4K (0.73×) | 1.4K (0.49×) | 14 (0.02×) | 28 (0.35×) |
| diff-match-patch-es | 45.3K (0.82×) | 1.5K (0.55×) | 15 (0.02×) | 30 (0.38×) |
| fast-myers-diff | 74.6K (1.35×) | 1.7K (0.61×) | 7.55 (0.01×) | 20 (0.25×) |
| @jest/diff-sequences | 102K (1.84×) | 2.0K (0.71×) | 13 (0.02×) | 29 (0.37×) |
| fast-array-diff | 3.1K (0.06×) | 14 (0.01×) | skipped | timeout |
| myers-diff | 4.2K (0.08×) | 11 (0.00×) | skipped | timeout |
| mdiff | 65.1K (1.18×) | 1.6K (0.57×) | 8.08 (0.01×) | 20 (0.26×) |
| @jsonjoy.com/diff | 8.8K (0.16×) | 41 (0.01×) | timeout | timeout |
| difflib | 28.0K (0.51×) | 210 (0.07×) | 1.0K (1.34×) | 2.41 (0.03×) |
| @vscode/diff | 8.5K (0.15×) | 446 (0.16×) | timeout | 2.86 (0.04×) |
| @vscode/diff (wasm) | 5.4K (0.10×) | error | error | error |

### lines: edit cost (UTF-16 units marked changed; lower is better)

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| textdiff (auto) | 62 | 2,753 | 213,541 | 115,503 |
| textdiff (fast) | 62 | 2,753 | 213,493 | 115,503 |
| textdiff (minimal) | 62 | 2,753 | 213,541 | 115,503 |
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
