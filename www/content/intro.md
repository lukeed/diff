---
title: Introduction
summary: What @lukeed/diff does, how to install it, the four diff functions, and the shape of every result.
group: Start
order: 1
---

`@lukeed/diff` compares two strings and returns the edits that turn the first into the second. It diffs by character, by word, by line, or by line and then by word, like a code review. A separate import creates, parses, and applies unified patches.

It is 5.9KB min+gz for `chars`, `words`, and `lines`, or 4.5KB for `chars` only. It has no dependencies, and it is ESM only.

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

## The result

Each result is a list of `[op, text]` tuples. `op` is `DELETE` (-1), `EQUAL` (0), or `INSERT` (1).

- Join every `op <= 0` text to get the old string.
- Join every `op >= 0` text to get the new string.
- A deletion always comes before the insertion at the same place.

See [Read a result](/results/) for more.

## Which function

- `chars` compares UTF-16 code units.
- `words` compares tokens: runs of letters, digits, and `_`, runs of whitespace, and single other characters.
- `lines` compares lines.
- `file` diffs by line first, then by word inside each changed block, like a code review. This is the fast choice for whole files.

See [Diff modes](/modes/) for the exact rules of each one. To diff two arrays of any values, use [`arrays`](/api/#arraysa-b-options).

## Patches

```ts
import * as patch from "@lukeed/diff/patch";

let diff = patch.create("a\nb\n", "a\nc\n", {
  from: "old.txt",
  to: "new.txt",
});
//=> "--- old.txt\n+++ new.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n"

patch.apply("a\nb\n", diff); //=> "a\nc\n"
patch.parse(diff); //=> { from, to, hunks }
```

The core import does not include the patch code. See [Patches](/patches/).
