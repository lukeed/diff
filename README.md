# @lukeed/diff

Fast, small text diff for chars, words, and lines.

4.5KB min+gz, no dependencies, ESM only.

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
- `file` diffs by line first, then by word inside each changed block, like a code review. Changes never cross into lines that did not change. A changed block over 16KB stays as whole lines. This is the fast choice for whole files.

### Modes

```ts
diff.lines(a, b, { mode: "minimal" });
```

| mode             | result                                                                                                          | worst case        |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | ----------------- |
| `auto` (default) | Minimal for typical inputs. When the inputs are very different, it accepts a slightly larger diff to stay fast. | about O(N^1.5)    |
| `minimal`        | Always the smallest edit script.                                                                                | O(N × D)          |
| `fast`           | Like `auto`, but gives up on minimality sooner.                                                                 | lower than `auto` |

N is the input size and D is the number of changed tokens. Small diffs are always minimal, in every mode.

### How it works

1. Trim the common prefix and suffix. Back off to a token boundary.
2. For `lines` and `words`, run greedy forward Myers on the token strings. When D is small, this finishes with no hashing, and each equal run is walked once.
3. If D grows past about √N, turn each token into an integer ID.
4. Drop tokens that occur on one side only. They must be edits.
5. Run greedy forward Myers on the IDs. If D is still too large, switch to linear-space Myers with git's xdiff heuristics. In `auto` and `fast` mode, these bound the cost of very different inputs.

`chars` starts at step 5, since characters are already small integers.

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

Operations per second, shown as Bun 1.4.4 / Node v26.12.1, on an Apple M1 Max. Higher is better. Each library runs with its defaults. "skipped" means one call took more than 1s. [bench/README.md](bench/README.md) has the method, all 15 libraries, all three `@lukeed/diff` modes, edit-cost checks, and sizes.

**chars**

| library               |       64B, 1 edit |     1KB, 5 edits |   16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits | 2KB unrelated |
| --------------------- | ----------------: | ---------------: | ---------------: | --------------: | ----------------: | ------------: |
| **@lukeed/diff**      | **8.08M / 2.70M** | **144K / 91.9K** | **10.3K / 6.2K** |   **933 / 517** |       **42 / 32** | **185 / 138** |
| @lukeed/diff (`fast`) |     8.05M / 2.71M |     146K / 92.0K |     10.4K / 6.2K |       925 / 520 |         169 / 129 |     592 / 453 |
| diff                  |       415K / 271K |    12.7K / 10.1K |        866 / 697 |         84 / 61 | skipped / skipped |   3.31 / 4.70 |
| fast-diff             |     1.97M / 1.95M |    53.5K / 81.3K |      1.4K / 2.0K |         67 / 77 | skipped / skipped |       19 / 26 |
| diff-match-patch-es   |     1.99M / 1.28M |    51.1K / 59.4K |      4.8K / 5.1K |       284 / 393 | skipped / skipped |       10 / 25 |
| @jest/diff-sequences  |     5.66M / 3.06M |    59.1K / 22.2K |       2.2K / 925 |        152 / 52 |       1.21 / 1.01 |       24 / 21 |

**words**

| library                     |      1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |  2KB unrelated |
| --------------------------- | ----------------: | --------------: | ----------------: | -------------: |
| **@lukeed/diff**            | **79.0K / 50.9K** |   **227 / 150** |       **86 / 65** | **1.2K / 883** |
| @lukeed/diff (`fast`)       |     80.3K / 50.1K |       224 / 151 |         199 / 150 |    2.3K / 1.7K |
| diff (`diffWords`)          |     11.8K / 12.2K |         50 / 46 | skipped / skipped |        45 / 50 |
| diff (`diffWordsWithSpace`) |     20.0K / 18.8K |        106 / 98 | skipped / skipped |        26 / 34 |
| @jest/diff-sequences        |     32.4K / 28.2K |         66 / 66 |       1.61 / 2.04 |      134 / 159 |

**lines**

| library                 | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| ----------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**        |    **212K / 130K** |      **6.7K / 5.2K** |       **2.1K / 1.7K** |                    **89 / 73** |            **48 / 37** |
| @lukeed/diff (`fast`)   |        218K / 130K |          6.8K / 5.1K |           2.4K / 1.8K |                        99 / 74 |                79 / 62 |
| @lukeed/diff (`file()`) |        216K / 128K |          5.4K / 4.3K |            1.1K / 839 |                        75 / 60 |                33 / 25 |
| diff                    |      54.2K / 45.5K |          1.6K / 1.6K |               39 / 48 |                    5.46 / 7.39 |      skipped / skipped |
| diff-match-patch-es     |      58.7K / 47.2K |          1.0K / 1.6K |              73 / 290 |                      9.89 / 30 |      skipped / skipped |
| fast-myers-diff         |       180K / 78.0K |          3.2K / 1.8K |             286 / 199 |                        33 / 21 |      skipped / skipped |
| @jest/diff-sequences    |        210K / 105K |          2.8K / 2.1K |             256 / 255 |                        35 / 30 |      skipped / skipped |

Every result above is a valid edit script. When there are few edits, all libraries produce edits of the same size. When there are many edits, `auto` gives up to 1.2% more changed text than the minimum to stay fast, and `fast` up to 3.8%. `diff-match-patch` is much less exact there: on the heavy `chars` and `lines` cases, its diffs are 6–8× larger than the minimum. Use `{ mode: "minimal" }` when you need the exact minimum.

`@lukeed/diff` is fastest in every case above except one: on Node, `@jest/diff-sequences` is 1.13× faster on `chars` with 64B and 1 edit. Both spend most of that time in V8's `charCodeAt`. In the [full results](bench/README.md), `difflib` is also faster on 2000 unrelated lines (1.39× on Node), with a less exact diff.

`file()` does a line diff plus word detail inside changed lines, so it costs more than `lines` alone: about the same on small edits, 1.2–2× on larger ones, and up to 6× on files that share little. It is still faster than every other library in every case above, except `difflib` on 2000 unrelated lines.

**Memory** (bytes one warm call allocates, result included, measured in Node; lower is better):

| library                 | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| ----------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**        |         **656 B** |            **80 KB** |           **1.05 MB** |          **23 KB** |           **5.29 MB** |                **10 KB** |                 **180 KB** |                          **9.57 MB** |
| @lukeed/diff (`file()`) |                 – |                    – |                     – |                  – |                     – |                    12 KB |                     307 KB |                              12.0 MB |
| diff                    |            8.8 KB |              2.37 MB |               32.0 MB |             195 KB |               46.4 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff               |            1.6 KB |              1.42 MB |               34.0 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es     |            2.1 KB |               371 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences    |            1.1 KB |                13 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. `@lukeed/diff` allocates 2.4× to 850× less than `diff`, `fast-diff`, and `diff-match-patch` in every case. `@jest/diff-sequences` allocates less on large `chars` inputs and on heavy-edit or unrelated inputs, because it reports matches through callbacks and builds no strings. Large `chars` inputs cost `@lukeed/diff` about 4 bytes per character, for two `Uint16Array` copies of the text. Warm calls reuse one trace buffer, which stays allocated between calls, up to 1MB.

**Size** (min+gz, measured with `bun build --minify`): `@lukeed/diff` 4.5KB for `chars`, `words`, and `lines`, or 3.4KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.

## License

MIT
