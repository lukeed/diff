---
title: How it works
summary: The four steps a diff goes through, from the cheap prefix and suffix trim to linear-space Myers, and when each step runs.
group: Reference
order: 2
---

Most diffs are small, so the fast path comes first. Each step runs only when the one before it could not finish the diff.

## 1. Trim the ends

Skip the common prefix and suffix, comparing long runs in blocks. Back off to a token boundary.

## 2. Search greedily

Run greedy forward Myers on the input strings. `words` and `lines` use token offsets. When D is small, build the result directly from the edits, without hashing or marking every token.

## 3. Intern tokens

If the search exceeds its budget (about √N), intern word or line tokens as integer IDs. Discard tokens that occur on one side only: they must be edits. Retry the greedy search if that shortened the inputs.

## 4. Split the search

For larger diffs, switch to linear-space Myers. Unless `minimal` is set, git's xdiff heuristics limit the search. Parts that still have many edits are finished with a bit-parallel table, 32 cells at a time, which finds their smallest edit script. `chars` only copies the remaining span to integer arrays when it needs this search.

## Placement

When an insertion or deletion could sit in several equally small places, `chars` and `words` pick the most readable one, such as the start of a line.

## Memory

`chars` reads the strings directly on the greedy path. The packed trace is reused across calls, with at most 1 MiB retained. `words` caches non-ASCII character classes in lazily allocated pages.

N is the input size and D is the number of changed tokens.
