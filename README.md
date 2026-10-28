# @lukeed/diff

Fast, small text diff for chars, words, and lines.

3.6KB min+gz, no dependencies, ESM only.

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
```

Each result is a list of `[op, text]` tuples. `op` is `DELETE` (`-1`), `EQUAL` (`0`), or `INSERT` (`1`). Join every `op <= 0` text to get the old string. Join every `op >= 0` text to get the new string. A deletion always comes before the insertion at the same place.

- `chars` compares UTF-16 code units. It never splits a surrogate pair.
- `words` compares tokens. A token is a run of letters, digits, and `_`, a run of whitespace, or one other character. Unicode letters count as letters.
- `lines` compares lines. Each line keeps its trailing `\n`.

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

| library               |       64B, 1 edit |      1KB, 5 edits |  16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits | 2KB unrelated |
| --------------------- | ----------------: | ----------------: | --------------: | --------------: | ----------------: | ------------: |
| **@lukeed/diff**      | **7.60M / 2.64M** | **91.0K / 59.1K** | **6.4K / 3.5K** |   **494 / 254** |       **40 / 30** | **177 / 133** |
| @lukeed/diff (`fast`) |     7.52M / 2.62M |     90.9K / 59.3K |     6.5K / 3.5K |       494 / 255 |         163 / 124 |     570 / 435 |
| diff                  |       397K / 262K |      12.2K / 9.8K |       835 / 662 |         80 / 57 | skipped / skipped |   3.08 / 4.46 |
| fast-diff             |     1.86M / 1.87M |     51.0K / 77.1K |     1.4K / 1.9K |         64 / 75 | skipped / skipped |       18 / 25 |
| diff-match-patch-es   |     1.90M / 1.21M |     49.5K / 56.8K |     4.6K / 4.8K |       294 / 367 | skipped / skipped |     9.91 / 24 |
| @jest/diff-sequences  |     4.84M / 2.92M |     56.8K / 21.2K |      2.0K / 890 |        146 / 50 |       1.17 / 0.96 |       23 / 20 |

**words**

| library                     |      1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |  2KB unrelated |
| --------------------------- | ----------------: | --------------: | ----------------: | -------------: |
| **@lukeed/diff**            | **55.3K / 35.2K** |   **180 / 116** |       **81 / 60** | **1.1K / 872** |
| @lukeed/diff (`fast`)       |     56.5K / 35.3K |       181 / 116 |         183 / 135 |    2.2K / 1.6K |
| diff (`diffWords`)          |     11.6K / 11.6K |         48 / 44 | skipped / skipped |        42 / 46 |
| diff (`diffWordsWithSpace`) |     18.9K / 17.9K |        101 / 94 | skipped / skipped |        25 / 31 |
| @jest/diff-sequences        |     30.8K / 26.8K |         62 / 64 |       1.53 / 1.94 |      130 / 150 |

**lines**

| library               | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| --------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**      |    **202K / 112K** |      **6.1K / 4.4K** |       **2.0K / 1.5K** |                    **92 / 66** |            **46 / 35** |
| @lukeed/diff (`fast`) |        204K / 113K |          6.0K / 4.4K |           2.2K / 1.7K |                        94 / 69 |                77 / 57 |
| diff                  |      51.7K / 43.1K |          1.5K / 1.5K |               36 / 45 |                    5.11 / 6.90 |      skipped / skipped |
| diff-match-patch-es   |      53.7K / 45.1K |           993 / 1.5K |              71 / 279 |                      9.80 / 30 |      skipped / skipped |
| fast-myers-diff       |       168K / 75.7K |          2.9K / 1.7K |             270 / 188 |                        32 / 20 |      skipped / skipped |
| @jest/diff-sequences  |        197K / 102K |          2.6K / 2.0K |             239 / 243 |                        33 / 29 |      skipped / skipped |

Every result above is a valid edit script. When there are few edits, all libraries produce edits of the same size. When there are many edits, `auto` gives up to 1.2% more changed text than the minimum to stay fast, and `fast` up to 3.8%. `diff-match-patch` is much less exact there: on the heavy `chars` and `lines` cases, its diffs are 6–8× larger than the minimum. Use `{ mode: "minimal" }` when you need the exact minimum.

`@lukeed/diff` is fastest in every case above, except `chars` on Node:

- 64B, 1 edit: `@jest/diff-sequences` is 1.10× faster.
- 1KB, 5 edits: `fast-diff` is 1.30× faster.
- 16KB and 256KB: `diff-match-patch-es` is 1.38× and 1.45× faster. It splits the text with a heuristic that is not always minimal.

**Size** (min+gz, measured with `bun build --minify`): `@lukeed/diff` 3.6KB for all three modes, or 2.6KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.

## License

MIT
