---
title: Read a result
summary: The [op, text] tuples that every diff function returns, the DELETE, EQUAL, and INSERT constants, and how to rebuild either input.
group: Guides
order: 2
---

Every diff function returns a list of `[op, text]` tuples. Each tuple is one run of text, and `op` says where the text is.

| `op` | Constant | The text is            |
| ---- | -------- | ---------------------- |
| `-1` | `DELETE` | only in the old string |
| `0`  | `EQUAL`  | in both strings        |
| `1`  | `INSERT` | only in the new string |

```ts
import * as diff from "@lukeed/diff";

diff.words("the quick fox", "the slow fox");
//=> [[0, "the "], [-1, "quick"], [1, "slow"], [0, " fox"]]
```

## Rebuild the inputs

Join every `op <= 0` text to get the old string. Join every `op >= 0` text to get the new string.

```ts
let changes = diff.words(a, b);

let old = changes
  .filter(([op]) => op <= 0)
  .map(([, text]) => text)
  .join("");
let neu = changes
  .filter(([op]) => op >= 0)
  .map(([, text]) => text)
  .join("");
// old === a, neu === b
```

## Order

A deletion always comes before the insertion at the same place. So a replacement is a `DELETE` tuple, then an `INSERT` tuple.

## Equal and empty inputs

When both strings are equal, the result is one `EQUAL` tuple, or an empty list when both are empty. When one side is empty, the result is one tuple for the other side.

```ts
diff.chars("abc", "abc"); //=> [[0, "abc"]]
diff.chars("", ""); //=> []
diff.chars("", "b"); //=> [[1, "b"]]
```

## Types

```ts
import type { Change, Op } from "@lukeed/diff";

// Op = -1 | 0 | 1
// Change = [op: Op, text: string]
```

The constants are exported too, so you can compare against names in place of numbers:

```ts
import { DELETE, INSERT } from "@lukeed/diff";

for (let [op, text] of diff.chars(a, b)) {
  if (op === DELETE) console.log("removed", text);
  else if (op === INSERT) console.log("added", text);
}
```
