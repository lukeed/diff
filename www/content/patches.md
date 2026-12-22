---
title: Patches
summary: Create a unified diff from two strings, parse it into hunks, and apply it to a source, with the @lukeed/diff/patch import.
group: Guides
order: 4
---

```ts
import * as patch from "@lukeed/diff/patch";
```

The patch code lives in its own import, so the core import does not include it. It works on single-file unified diffs.

## Create

`create` returns a unified diff that turns `a` into `b`:

```ts
let diff = patch.create("a\nb\n", "a\nc\n", {
  from: "old.txt",
  to: "new.txt",
});
```

```diff [old.txt to new.txt]
--- old.txt
+++ new.txt
@@ -1,2 +1,2 @@
 a
-b
+c
```

- `from` and `to` name the files in the header. They default to `"a"` and `"b"`.
- `context` is the number of unchanged lines around each change. It defaults to `3`. Fractions round down. Negative values and `NaN` count as `0`. Use `Infinity` to include the whole file. Changes whose context overlaps or touches go into one hunk.
- It returns `""` when `a` and `b` are equal.

When a line has no trailing newline, the patch adds the standard `\ No newline at end of file` marker after it:

```ts
patch.create("a\nb", "a\nc");
```

```diff
--- a
+++ b
@@ -1,2 +1,2 @@
 a
-b
\ No newline at end of file
+c
\ No newline at end of file
```

## Parse

`parse` reads a single-file unified diff into its file names and hunks. It returns `undefined` when the diff is malformed.

```ts
patch.parse("--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n");
//=> { from: "a", to: "b", hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ["-x\n", "+y\n"] }] }
```

Each line of a hunk keeps its `" "`, `"-"`, or `"+"` prefix and its own `\n`, if it had one. The parser accepts one `\ No newline at end of file` marker per line. It rejects unknown and duplicate markers.

## Apply

`apply` takes the source and a diff, as a string or as a parsed patch, and returns the new text:

```ts
let diff = patch.create("a\nb\n", "a\nc\n");

patch.apply("a\nb\n", diff); //=> "a\nc\n"
```

`apply` finds hunks that moved, but each hunk must still match exactly. Here the source gained a line above the hunk, and the hunk still applies:

```ts
patch.apply("z\na\nb\n", diff); //=> "z\na\nc\n"
```

It returns `undefined` when the patch is malformed or a hunk does not fit:

```ts
patch.apply("a\nX\n", diff); //=> undefined
```

An empty diff, as `create` returns for equal inputs, leaves the source as is.
