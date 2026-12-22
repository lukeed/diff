---
title: Diff modes
summary: The four diff modes, chars, words, lines, and file, how each one splits the input, and what it returns.
group: Guides
order: 1
---

All four functions take the old string and the new string, and return the same [result shape](/results/). They differ in the unit they compare.

## chars

```ts
diff.chars(a, b, options?);
```

`chars` compares UTF-16 code units. It never splits a surrogate pair, so an emoji is deleted or inserted whole:

```ts
diff.chars("😀a", "😁a");
//=> [[-1, "😀"], [1, "😁"], [0, "a"]]
```

When an insertion or deletion could sit in several equally small places, `chars` picks the most readable one, such as the start of a line.

It takes the [`minimal`](/minimal/) option.

## words

```ts
diff.words(a, b, options?);
```

`words` compares tokens. A token is one of:

- a run of letters, digits, and `_`
- a run of whitespace other than line breaks
- one other character, such as a line break

Unicode letters count as letters:

```ts
diff.words("café olé", "cafe olé");
//=> [[-1, "café"], [1, "cafe"], [0, " olé"]]
```

Whitespace is a token too, so a change in spacing shows up:

```ts
diff.words("a  b\nc", "a b\nc d");
//=> [[0, "a"], [-1, "  "], [1, " "], [0, "b\nc"], [1, " d"]]
```

To ignore spacing, as `diffWords` from `diff` does, drop those changes from the result. It keeps the spacing of the new string, so you can no longer rebuild the old one:

```ts
let changes = diff
  .words(a, b)
  .filter(([op, text]) => op !== diff.DELETE || text.trim())
  .map(([op, text]) => [text.trim() ? op : diff.EQUAL, text]);
```

To show what changed in a file, use [`file`](#file) instead.

Like `chars`, `words` picks the most readable place for an edit, and it takes the [`minimal`](/minimal/) option.

## lines

```ts
diff.lines(a, b);
```

`lines` compares lines. Each line keeps its trailing `\n`, so a missing final newline is a change:

```ts
diff.lines("a\nb", "a\nb\n");
//=> [[0, "a\n"], [-1, "b"], [1, "b\n"]]
```

`lines` takes no options.

## file

```ts
diff.file(a, b);
```

`file` diffs by line first, then by word inside each changed block, like a code review. This is the fast choice for whole files.

```ts
diff.file("a\nfoo bar\nc\n", "a\nfoo baz\nc\n");
//=> [[0, "a\nfoo "], [-1, "bar"], [1, "baz"], [0, "\nc\n"]]
```

- Changes never cross into lines that did not change.
- Blocks over 16,384 UTF-16 units, or with over 40,000 candidate line pairs, stay as whole lines.

For the `checker.ts` 5.8 to 5.9 pair in the [benchmarks](/benchmarks/), `file` marked 77,417 UTF-16 units as changed, compared with 115,503 for `lines` alone.

`file` takes no options.
