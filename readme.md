<p align="center">
  <a href="./brand/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./brand/wordmark-on-dark.svg">
      <img src="./brand/wordmark-on-light.svg" alt="diff brand assets" width="246" height="96">
    </picture>
  </a>
</p>

# @lukeed/diff

Fast text diffs & patches for chars, words, lines, and files.

5.9KB min+gz for `chars`, `words`, and `lines`. No dependencies, ESM only.

## Install

```sh
bun add @lukeed/diff
```

## Usage

```ts
import * as diff from "@lukeed/diff";

diff.chars("kitten", "sitting");
//=> [[-1, "k"], [1, "s"], [0, "itt"], [-1, "e"], [1, "i"], [0, "n"], [1, "g"]]

diff.words("the quick fox", "the slow fox");
//=> [[0, "the "], [-1, "quick"], [1, "slow"], [0, " fox"]]

diff.lines("a\nb\nc\n", "a\nx\nc\n");
//=> [[0, "a\n"], [-1, "b\n"], [1, "x\n"], [0, "c\n"]]

diff.file("a\nfoo bar\nc\n", "a\nfoo baz\nc\n");
//=> [[0, "a\nfoo "], [-1, "bar"], [1, "baz"], [0, "\nc\n"]]
```

Each result is a list of `[op, text]` tuples. `op` is `DELETE` (`-1`), `EQUAL` (`0`), or `INSERT` (`1`). Join every `op <= 0` text to get the old string. Join every `op >= 0` text to get the new string. A deletion always comes before the insertion at the same place.

- `chars` compares UTF-16 code units. It never splits a surrogate pair.
- When an insertion or deletion could sit in several equally small places, `chars` and `words` pick the most readable one, such as the start of a line.
- `words` compares tokens. A token is a run of letters, digits, and `_`, a run of whitespace other than line breaks, or one other character, such as a line break. Unicode letters count as letters.
- `lines` compares lines. Each line keeps its trailing `\n`.
- `file` diffs by line first, then by word inside each changed block, like a code review. Changes never cross into lines that did not change. Blocks over 16,384 UTF-16 units or 40,000 candidate line pairs stay as whole lines. This is the fast choice for whole files.

### Minimal diffs

```ts
diff.words(a, b, { minimal: true });
```

By default, `chars` and `words` are minimal for typical inputs. When the inputs are very different, they accept a larger diff to stay fast, with the cost bounded by git's heuristics: about O(N^1.5). Pass `{ minimal: true }` to always get the smallest edit script, at a worst case of O(N × D). `lines` and `file` take no options.

N is the input size and D is the number of changed tokens. Small diffs are always minimal.

### How it works

1. Skip the common prefix and suffix, comparing long runs in blocks. Back off to a token boundary.
2. Run greedy forward Myers on the input strings. `words` and `lines` use token offsets. When D is small, build the result directly from the edits, without hashing or marking every token.
3. If the search exceeds its budget (about √N), intern word or line tokens as integer IDs. Discard tokens that occur on one side only: they must be edits. Retry the greedy search if that shortened the inputs.
4. For larger diffs, switch to linear-space Myers. Unless `minimal` is set, git's xdiff heuristics limit the search. Parts that still have many edits are finished with a bit-parallel table, 32 cells at a time, which finds their smallest edit script. `chars` only copies the remaining span to integer arrays when it needs this search.

### Patches

```ts
import * as patch from "@lukeed/diff/patch";

let diff = patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });
//=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"

patch.apply("a\nb\n", diff); //=> "a\nc\n"
patch.parse(diff); //=> { from, to, hunks }
```

`apply` finds hunks that moved, but each hunk must still match exactly. It returns `undefined` when a hunk does not fit. The core import does not include the patch code.

## Benchmarks

Operations per second, shown as Bun 1.4.5 / Node v26.15.0, on a Linux x64 VM (AMD EPYC 9V74, 2 vCPUs). Higher is better. Each library runs with its defaults. "skipped" means one call took more than 1s. Verification has a 20s timeout. See [per-call timings and allocations](bench/results.md) for `@lukeed/diff`, including patches, or [bench/readme.md](bench/readme.md) for the method, other libraries, edit costs and sizes.

**chars**

| library              |       64B, 1 edit |     1KB, 5 edits |    16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits | 2KB unrelated |
| -------------------- | ----------------: | ---------------: | ----------------: | --------------: | ----------------: | ------------: |
| **@lukeed/diff**     | **7.93M / 3.18M** | **173K / 90.4K** | **15.3K / 10.6K** | **2.6K / 1.8K** |       **52 / 38** | **236 / 175** |
| diff                 |       234K / 208K |      9.8K / 8.8K |         640 / 575 |         61 / 48 | skipped / skipped |   2.20 / 3.55 |
| fast-diff            |      918K / 1.52M |    28.6K / 59.9K |        763 / 1.8K |         36 / 60 | skipped / skipped |     9.70 / 23 |
| diff-match-patch-es  |       945K / 762K |    31.4K / 45.4K |       2.8K / 1.9K |       210 / 381 | skipped / skipped |     9.08 / 23 |
| @jest/diff-sequences |     4.53M / 3.04M |    42.3K / 22.2K |        1.7K / 846 |         86 / 51 |       1.51 / 1.00 |       20 / 19 |

**words**

| library                     |      1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |   2KB unrelated |
| --------------------------- | ----------------: | --------------: | ----------------: | --------------: |
| **@lukeed/diff**            | **63.3K / 51.1K** |   **276 / 165** |       **88 / 69** | **1.4K / 1.1K** |
| diff (`diffWords`)          |      8.2K / 10.3K |         32 / 28 | skipped / skipped |         35 / 40 |
| diff (`diffWordsWithSpace`) |     16.0K / 15.6K |         79 / 81 | skipped / skipped |         18 / 27 |
| @jest/diff-sequences        |     29.4K / 28.6K |         60 / 62 |       1.57 / 1.85 |       108 / 154 |

**lines**

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **225K / 142K** |     **10.9K / 7.7K** |       **2.1K / 1.8K** |                    **96 / 76** |            **48 / 36** |
| @lukeed/diff (`file()`) |        214K / 136K |          7.7K / 6.2K |            1.1K / 854 |                        78 / 65 |                33 / 24 |
| diff                    |      35.5K / 33.3K |          1.0K / 1.3K |               28 / 39 |                    3.46 / 5.27 |      timeout / timeout |
| diff-match-patch-es     |      34.9K / 38.0K |           660 / 1.3K |              45 / 246 |                      7.31 / 26 |      skipped / skipped |
| fast-myers-diff         |       143K / 71.2K |          3.3K / 1.7K |             220 / 172 |                        28 / 18 |      skipped / skipped |
| @jest/diff-sequences    |        185K / 101K |          2.5K / 2.1K |             249 / 252 |                        28 / 27 |      skipped / skipped |

`diffWords` is not an exact edit script; see `diffWordsWithSpace` for a lossless comparison. `file()` adds word detail inside changed lines. For the `checker.ts` version pair it marked 77,343 UTF-16 units as changed, compared with 115,503 for `lines` alone.

The default aims for speed on heavy edits. In the 32KB `chars` case it marked 10,651 units as changed, versus 10,525 with `{ minimal: true }`. See the [full results](bench/readme.md) for edit costs and minimal-mode timings.

**Memory** (bytes one warm call allocates, result included, measured in Node; lower is better):

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **632 B** |            **12 KB** |             **34 KB** |         **6.1 KB** |            **894 KB** |               **6.5 KB** |                 **130 KB** |                          **6.46 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                   8.0 KB |                     174 KB |                              7.62 MB |
| diff                    |            8.8 KB |              2.37 MB |               32.0 MB |             195 KB |               46.4 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.42 MB |               34.0 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.2 KB |               367 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |               9.3 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. The figures estimate allocation per warm call, not peak or retained memory. `chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

**Size** (min+gz, measured with `bun build --minify`): `@lukeed/diff` 5.9KB for `chars`, `words`, and `lines`, or 4.4KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.

## License

MIT
