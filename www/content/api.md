---
title: API
summary: Every export of @lukeed/diff and @lukeed/diff/patch, with its signature, its options, and what it returns.
group: Reference
order: 1
---

## `@lukeed/diff`

```ts
import * as diff from "@lukeed/diff";
```

### `chars(a, b, options?)`

```ts
function chars(a: string, b: string, options?: Options): Change[];
```

Diffs two strings by UTF-16 code unit, never splitting a surrogate pair. See [chars](/modes/#chars).

### `words(a, b, options?)`

```ts
function words(a: string, b: string, options?: Options): Change[];
```

Diffs two strings by word. A token is a run of letters, digits, and underscores, a run of whitespace other than line breaks, or one other character, such as a line break. See [words](/modes/#words).

### `lines(a, b)`

```ts
function lines(a: string, b: string): Change[];
```

Diffs two strings by line. Each line keeps its trailing `\n`. See [lines](/modes/#lines).

### `file(a, b)`

```ts
function file(a: string, b: string): Change[];
```

Diffs two files: by line first, then by word inside each changed block. Changes stay inside the lines that changed. Lines that are mostly rewritten, and large rewrites, stay whole lines. See [file](/modes/#file).

### `arrays(a, b, options?)`

```ts
function arrays<T>(
  a: readonly T[],
  b: readonly T[],
  options?: Options,
): Change<T[]>[];
```

Diffs two arrays by item. Each segment holds an array of items instead of a string.

```ts
diff.arrays([1, 2, 3], [1, 4, 3]);
//=> [[0, [1]], [-1, [2]], [1, [4]], [0, [3]]]
```

Items are equal when `===` says so, or when both are `NaN`. Objects match by reference. To match them by content, map them to keys first, such as an ID or a JSON string.

### `Options`

```ts
type Options = {
  minimal?: boolean;
};
```

| Key       | Type      | Default | Description                                                                                         |
| --------- | --------- | ------- | --------------------------------------------------------------------------------------------------- |
| `minimal` | `boolean` | `false` | Always return the smallest edit script. The worst case is O(N × D). See [Minimal diffs](/minimal/). |

### `DELETE`, `EQUAL`, `INSERT`

```ts
const DELETE = -1; // text only in the old string
const EQUAL = 0; // text in both strings
const INSERT = 1; // text only in the new string
```

### `Op` and `Change`

```ts
type Op = typeof DELETE | typeof EQUAL | typeof INSERT;
type Change<T = string> = [op: Op, value: T];
```

One diff segment. Deletions always come before insertions at the same position. See [Read a result](/results/).

## `@lukeed/diff/patch`

```ts
import * as patch from "@lukeed/diff/patch";
```

### `create(a, b, options?)`

```ts
function create(a: string, b: string, options?: Patch.Options): string;
```

Creates a unified diff that turns `a` into `b`. Returns `""` when they are equal.

| Key       | Type     | Default | Description                             |
| --------- | -------- | ------- | --------------------------------------- |
| `from`    | `string` | `"a"`   | The old file name, in the `---` header. |
| `to`      | `string` | `"b"`   | The new file name, in the `+++` header. |
| `context` | `number` | `3`     | Unchanged lines around each change.     |

### `parse(text)`

```ts
function parse(text: string): Patch | undefined;
```

Parses a single-file unified diff. Returns `undefined` when it is malformed.

### `apply(source, diff)`

```ts
function apply(source: string, diff: string | Patch): string | undefined;
```

Applies a unified diff to `source`. A hunk may have moved; it must still match exactly. An empty diff, as `create` returns for equal inputs, leaves `source` as is. Returns `undefined` when the patch is malformed or a hunk does not fit.

### `Patch`

```ts
type Patch = {
  from: string;
  to: string;
  hunks: Patch.Hunk[];
};

namespace Patch {
  type Hunk = {
    oldStart: number;
    oldLines: number;
    newStart: number;
    newLines: number;
    lines: string[];
  };
}
```

Each line of a hunk keeps its `" "`, `"-"`, or `"+"` prefix and its own `\n`, if it had one.
