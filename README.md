# textdiff

Fast, small text diff for chars, words, and lines. 3.5KB min+gz, no dependencies, ESM only.

## Install

```sh
bun add textdiff
```

## Usage

```ts
import * as textdiff from "textdiff";

textdiff.chars("kitten", "sitting");
//=> [[-1, "k"], [1, "s"], [0, "itt"], [-1, "e"], [1, "i"], [0, "n"], [1, "g"]]

textdiff.words("the quick fox", "the slow fox");
//=> [[0, "the "], [-1, "quick"], [1, "slow"], [0, " fox"]]

textdiff.lines("a\nb\nc\n", "a\nx\nc\n");
//=> [[0, "a\n"], [-1, "b\n"], [1, "x\n"], [0, "c\n"]]
```

Each result is a list of `[op, text]` tuples. `op` is `DELETE` (`-1`), `EQUAL` (`0`), or `INSERT` (`1`). Join every `op <= 0` text to get the old string. Join every `op >= 0` text to get the new string. A deletion always comes before the insertion at the same place.

- `chars` compares UTF-16 code units. It never splits a surrogate pair.
- `words` compares tokens. A token is a run of letters, digits, and `_`, a run of whitespace, or one other character. Unicode letters count as letters.
- `lines` compares lines. Each line keeps its trailing `\n`.

### Modes

```ts
textdiff.lines(a, b, { mode: "minimal" });
```

| mode | result | worst case |
| --- | --- | --- |
| `auto` (default) | Minimal for typical inputs. When the inputs are very different, it accepts a slightly larger diff to stay fast. | about O(N^1.5) |
| `minimal` | Always the smallest edit script. | O(N × D) |
| `fast` | Like `auto`, but gives up on minimality sooner. | lower than `auto` |

N is the input size and D is the number of changed tokens. Small diffs are always minimal, in every mode.

### How it works

1. Trim the common prefix and suffix. Back off to a token boundary.
2. Turn each token into an integer ID.
3. Drop tokens that occur on one side only. They must be edits.
4. Run greedy forward Myers when D is small. Each equal run is walked once.
5. If D grows past about √N, switch to linear-space Myers with git's xdiff heuristics. In `auto` and `fast` mode, these bound the cost of very different inputs.

### Patches

```ts
import * as patch from "textdiff/patch";

let diff = patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });
//=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"

patch.apply("a\nb\n", diff); //=> "a\nc\n"
patch.parse(diff); //=> { from, to, hunks }
```

`apply` finds hunks that moved, but each hunk must still match exactly. It returns `undefined` when a hunk does not fit. The core import does not include the patch code.

## Benchmarks

Mean time per call, shown as Bun 1.4.4 / Node v26.12.1, on an Apple M1 Max. Each library runs with its defaults. [bench/README.md](bench/README.md) has the method, all 15 libraries, edit-cost checks, and sizes.

**chars**

| library | 64B, 1 edit | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| **textdiff** | **130ns / 395ns** | **157µs / 292µs** | **2.02ms / 4.04ms** | **5.17ms / 7.60ms** |
| diff | 2.54µs / 3.97µs | 1.21ms / 1.52ms | 12.6ms / 18.4ms | 328ms / 244ms |
| fast-diff | 542ns / 590ns | 744µs / 533µs | 15.6ms / 13.6ms | 57.1ms / 40.5ms |
| diff-match-patch-es | 531ns / 903ns | 218µs / 218µs | 3.41ms / 2.79ms | 101ms / 41.9ms |
| @jest/diff-sequences | 189ns / 348ns | 494µs / 1.15ms | 6.84ms / 20.3ms | 38.1ms / 51.5ms |

**words**

| library | 1KB, 5 edits | 16KB, 20 edits | 256KB, 50 edits | 2KB unrelated |
| --- | ---: | ---: | ---: | ---: |
| **textdiff** | **26.8µs / 41.8µs** | **440µs / 677µs** | **8.80ms / 13.0ms** | **773µs / 1.12ms** |
| diff (`diffWords`) | 89.1µs / 88.3µs | 1.12ms / 1.13ms | 21.0ms / 23.1ms | 23.7ms / 21.8ms |
| diff (`diffWordsWithSpace`) | 52.9µs / 56.6µs | 675µs / 713µs | 9.89ms / 10.9ms | 40.5ms / 32.6ms |
| @jest/diff-sequences | 29.0µs / 37.7µs | 571µs / 674µs | 13.3ms / 16.1ms | 5.89ms / 6.74ms |

**lines**

| library | 100 lines, 3 edits | 2000 lines, 30 edits | 2000 lines unrelated | checker.ts 5.8→5.9 (53k lines) |
| --- | ---: | ---: | ---: | ---: |
| **textdiff** | **10.3µs / 17.9µs** | **264µs / 352µs** | **924µs / 1.30ms** | **9.09ms / 12.8ms** |
| diff | 19.8µs / 23.3µs | 662µs / 673µs | 576ms / 401ms | 190ms / 145ms |
| diff-match-patch-es | 18.1µs / 23.6µs | 994µs / 657µs | 336ms / 68.4ms | 94.9ms / 34.9ms |
| fast-myers-diff | 5.96µs / 13.2µs | 320µs / 582µs | 96.0ms / 131ms | 31.5ms / 50.1ms |
| @jest/diff-sequences | 4.69µs / 9.72µs | 311µs / 498µs | 68.9ms / 79.3ms | 25.2ms / 34.8ms |

Every result above is a valid edit script. On the cases with few edits, all libraries produce edits of the same size. On unrelated inputs, `auto` mode gives up to 0.8% more changed text to stay fast. Use `{ mode: "minimal" }` when you need the exact minimum.

Where `textdiff` is not fastest:

- Small line diffs. Array libraries compare strings directly, but `textdiff` hashes every line first. That hashing makes large and very different inputs 3–600× faster.
- Mid-size `chars` on Node. `diff-match-patch` is up to 1.4× faster there, because it splits the text with a heuristic that is not always minimal.
- `words` on Node. `@jest/diff-sequences` is 1.1× faster at 1KB, and `diffWordsWithSpace` is 1.2× faster at 256KB.

**Size** (min+gz, measured with `bun build --minify`): `textdiff` 3.5KB for all three modes, or 2.5KB for `chars` only. `diff` is 2.7KB, `fast-diff` 3.3KB, `diff-match-patch` 6.5KB, and `@jest/diff-sequences` 2.1KB.

## License

MIT
