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

6.2KB min+gz for `chars`, `words`, and `lines`. No dependencies, ESM only.

[Documentation](https://diff.lukeed.com/intro/) · [Playground](https://diff.lukeed.com/playground/) · [Benchmarks](bench/readme.md)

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

Each result is a list of `[op, text]` tuples. `op` is `DELETE` (`-1`), `EQUAL` (`0`), or `INSERT` (`1`). Join every `op <= 0` text to get the old string, and every `op >= 0` text to get the new one.

- `chars` compares UTF-16 code units. It never splits a surrogate pair.
- `words` compares words, runs of whitespace, and single other characters.
- `lines` compares lines. Each line keeps its trailing `\n`.
- `file` diffs by line, then by word inside each changed block, like a code review.
- `arrays` returns `[op, items]` tuples. It compares items with `===` and treats two `NaN` values as equal.

See [Diff modes](https://diff.lukeed.com/modes/) for the exact rules, and [How it works](https://diff.lukeed.com/how-it-works/) for the algorithm.

### Minimal diffs

```ts
diff.words(a, b, { minimal: true });
```

When the inputs are very different, `chars`, `words`, and `arrays` accept a slightly larger diff to stay fast. Pass `minimal` to always get the smallest one. See [Minimal diffs](https://diff.lukeed.com/minimal/).

### Patches

```ts
import * as patch from "@lukeed/diff/patch";

let diff = patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });
//=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"

patch.apply("a\nb\n", diff); //=> "a\nc\n"
patch.parse(diff); //=> { from, to, hunks }
```

`apply` finds hunks that moved, but each hunk must still match exactly. It returns `undefined` when a hunk does not fit. The core import does not include the patch code. See [Patches](https://diff.lukeed.com/patches/).

## Benchmarks

Operations per second in Bun 1.5.0. Higher is better.

> **Note:** The `†` denotes that the candidate is built into Bun 1.5+ and written in native code. It does not run in Node or in browsers.

| ops/sec                                   | @lukeed/diff |  diff | fast-diff | Bun.diff † |
| ----------------------------------------- | -----------: | ----: | --------: | ---------: |
| `chars`, 1KB, 5 edits                     |     **252K** | 12.5K |     55.5K |       163K |
| `words`, 1KB, 5 edits                     |     **154K** | 13.0K |         – |       194K |
| `lines`, 2,000 lines, 30 edits            |    **15.0K** |  1.4K |         – |      44.2K |
| `lines`, `checker.ts` 5.8→5.9 (53K lines) |      **127** |  5.09 |         – |        274 |
| `arrays`, 10K integers, 50 edits          |    **11.6K** |  1.9K |         – |       2.1K |

### Arrays

On 10K integers with 50 replacements, `@lukeed/diff` ran **6×** as fast as `diffArrays` on Bun and **8.2×** as fast on Node.

| Library                  | Bun ops/sec | Node ops/sec | Node allocation |
| ------------------------ | ----------: | -----------: | --------------: |
| **@lukeed/diff**         |  **11,647** |   **16,274** |      **100 KB** |
| @lukeed/diff (`minimal`) |      11,395 |       16,472 |          100 KB |
| diff (`diffArrays`)      |       1,949 |        1,992 |          808 KB |
| Bun.diff.arrays†         |       2,075 |            – |               – |

Each library gets the same two arrays and returns the items kept, removed and added. Allocation is for one warm call in Node v26.15.1, including the result.

See [all seven array cases](https://diff.lukeed.com/benchmarks/#arrays) or [`bench`](bench/readme.md) for every library, edit costs, bundle sizes, and the method.

## License

MIT
