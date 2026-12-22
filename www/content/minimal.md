---
title: Minimal diffs
summary: When chars, words, and arrays return the smallest edit script, when they trade size for speed, and the minimal option that always asks for the smallest one.
group: Guides
order: 3
---

```ts
diff.words(a, b, { minimal: true });
```

By default, `chars`, `words`, and `arrays` are minimal for typical inputs. When the inputs are very different, they accept a larger diff to stay fast, with the cost bounded by git's heuristics: about O(N^1.5).

Pass `{ minimal: true }` to always get the smallest edit script, at a worst case of O(N × D).

N is the input size and D is the number of changed tokens. Small diffs are always minimal.

`lines` and `file` take no options.

## What you trade

The default aims for speed on heavy edits. In the 32KB `chars` benchmark, with 2,000 edits, the default marked 10,579 units as changed, compared with 10,505 with `{ minimal: true }`.

The [full benchmark results](https://github.com/lukeed/diff/blob/main/bench/readme.md) list the edit costs and the timings of both settings.
