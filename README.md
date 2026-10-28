# @lukeed/diff

Fast, small text diff for chars, words, and lines.

4.0KB min+gz, no dependencies, ESM only.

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

| library               |       64B, 1 edit |     1KB, 5 edits |  16KB, 20 edits | 256KB, 50 edits |  32KB, 2000 edits | 2KB unrelated |
| --------------------- | ----------------: | ---------------: | --------------: | --------------: | ----------------: | ------------: |
| **@lukeed/diff**      | **7.79M / 2.65M** | **131K / 77.1K** | **9.8K / 5.3K** |   **866 / 437** |       **40 / 30** | **177 / 132** |
| @lukeed/diff (`fast`) |     7.69M / 2.65M |     133K / 74.4K |     9.7K / 5.3K |       868 / 433 |         163 / 124 |     568 / 427 |
| diff                  |       394K / 261K |     12.2K / 9.7K |       832 / 658 |         80 / 55 | skipped / skipped |   3.17 / 4.22 |
| fast-diff             |     1.86M / 1.84M |    51.1K / 76.0K |     1.4K / 1.8K |         64 / 73 | skipped / skipped |       18 / 24 |
| diff-match-patch-es   |     1.89M / 1.11M |    49.0K / 55.0K |     4.6K / 4.6K |       292 / 368 | skipped / skipped |     9.93 / 24 |
| @jest/diff-sequences  |     5.39M / 2.90M |    56.7K / 20.9K |      2.1K / 879 |        147 / 50 |       1.16 / 0.95 |       23 / 20 |

**words**

| library                     |      1KB, 5 edits | 256KB, 50 edits |  64KB, 3000 edits |  2KB unrelated |
| --------------------------- | ----------------: | --------------: | ----------------: | -------------: |
| **@lukeed/diff**            | **73.6K / 45.1K** |   **212 / 144** |       **82 / 61** | **1.2K / 869** |
| @lukeed/diff (`fast`)       |     74.8K / 45.7K |       212 / 144 |         191 / 142 |    2.3K / 1.6K |
| diff (`diffWords`)          |     11.5K / 11.5K |         48 / 43 | skipped / skipped |        43 / 47 |
| diff (`diffWordsWithSpace`) |     19.0K / 17.6K |        100 / 93 | skipped / skipped |        25 / 31 |
| @jest/diff-sequences        |     30.6K / 26.5K |         62 / 63 |       1.53 / 1.95 |      128 / 150 |

**lines**

| library               | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines, 400 edits | checker.ts 5.8→5.9 (53k lines) | checker.ts, 8000 edits |
| --------------------- | -----------------: | -------------------: | --------------------: | -----------------------------: | ---------------------: |
| **@lukeed/diff**      |    **205K / 122K** |      **6.3K / 4.9K** |       **2.0K / 1.5K** |                    **93 / 68** |            **46 / 35** |
| @lukeed/diff (`fast`) |        207K / 121K |          6.2K / 4.9K |           2.3K / 1.8K |                        96 / 71 |                77 / 58 |
| diff                  |      51.4K / 43.4K |          1.5K / 1.5K |               37 / 45 |                    5.25 / 6.89 |      skipped / skipped |
| diff-match-patch-es   |      55.3K / 45.2K |          1.0K / 1.5K |              72 / 280 |                      9.96 / 29 |      skipped / skipped |
| fast-myers-diff       |       170K / 75.2K |          3.1K / 1.7K |             269 / 187 |                        31 / 20 |      skipped / skipped |
| @jest/diff-sequences  |        198K / 102K |          2.6K / 2.0K |             240 / 239 |                        33 / 29 |      skipped / skipped |

Every result above is a valid edit script. When there are few edits, all libraries produce edits of the same size. When there are many edits, `auto` gives up to 1.2% more changed text than the minimum to stay fast, and `fast` up to 3.8%. `diff-match-patch` is much less exact there: on the heavy `chars` and `lines` cases, its diffs are 6–8× larger than the minimum. Use `{ mode: "minimal" }` when you need the exact minimum.

`@lukeed/diff` is fastest in every case above except one: on Node, `@jest/diff-sequences` is 1.09× faster on `chars` with 64B and 1 edit. Both spend most of that time in V8's `charCodeAt`.

**Memory** (bytes one warm call allocates, result included, measured in Node; lower is better):

| library              | chars 64B, 1 edit | chars 16KB, 20 edits | chars 256KB, 50 edits | words 1KB, 5 edits | words 256KB, 50 edits | lines 100 lines, 3 edits | lines 2000 lines, 30 edits | lines checker.ts 5.8→5.9 (53k lines) |
| -------------------- | ----------------: | -------------------: | --------------------: | -----------------: | --------------------: | -----------------------: | -------------------------: | -----------------------------------: |
| **@lukeed/diff**     |         **656 B** |           **226 KB** |           **3.37 MB** |          **29 KB** |           **5.65 MB** |                **10 KB** |                 **202 KB** |                          **11.1 MB** |
| diff                 |            8.8 KB |              2.37 MB |               32.0 MB |             195 KB |               46.4 MB |                    57 KB |                    1.62 MB |                             137.8 MB |
| fast-diff            |            1.6 KB |              1.42 MB |               34.0 MB |                  – |                     – |                        – |                          – |                                    – |
| diff-match-patch-es  |            2.1 KB |               371 KB |               4.51 MB |                  – |                     – |                    47 KB |                    1.54 MB |                              38.5 MB |
| @jest/diff-sequences |            1.1 KB |                13 KB |                 24 KB |              36 KB |               8.66 MB |                    12 KB |                     251 KB |                              6.71 MB |

"–" means the library has no such mode. `@lukeed/diff` allocates far less than `diff`, `fast-diff`, and `diff-match-patch` everywhere. `@jest/diff-sequences` allocates less on large `chars` and `lines` inputs, because it reports matches through callbacks and builds no strings. Large `chars` inputs cost `@lukeed/diff` about 13 bytes per character, mostly for two typed-array copies of the text.

**Size** (min+gz, measured with `bun build --minify`): `@lukeed/diff` 4.0KB for all three modes, or 2.9KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.

## License

MIT
