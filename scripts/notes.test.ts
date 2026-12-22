import { expect, test } from "bun:test";

import * as notes from "./notes";

const REPO = "https://github.com/lukeed/diff";

function commit(hash: string, subject: string, body = ""): notes.Commit {
  return { hash, subject, body };
}

test("groups commits by type, in a fixed order", () => {
  let output = notes.render({
    repo: REPO,
    from: "v1.0.0",
    to: "v1.1.0",
    commits: [
      commit("aaa1111", "chore: use typescript 7.1"),
      commit("bbb2222", "fix: place lone char edits (#6)"),
      commit("ccc3333", "feat(patch): add reverse option"),
      commit("ddd4444", "perf: reuse the trace"),
    ],
  });

  expect(output).toBe(`## Features

- (\`patch\`) Add reverse option: ccc3333

## Patches

- Place lone char edits (#6): bbb2222
- Reuse the trace: ddd4444

## Chores

- Use typescript 7.1: aaa1111

---

> **Full Changelog**: ${REPO}/compare/v1.0.0...v1.1.0
`);
});

test("lists a breaking change once, from the subject or the body", () => {
  let output = notes.render({
    repo: REPO,
    from: "v1.0.0",
    to: "v2.0.0",
    commits: [
      commit("aaa1111", "feat!: use minimal boolean option"),
      commit("bbb2222", "fix: drop node 20", "BREAKING CHANGE: needs node 22"),
    ],
  });

  expect(output).toStartWith(`## Breaking

- Use minimal boolean option: aaa1111
- Drop node 20: bbb2222

---
`);
});

test("leaves out commits that do not reach users", () => {
  let output = notes.render({
    repo: REPO,
    from: "v1.0.0",
    to: "v1.0.1",
    commits: [
      commit("aaa1111", "v1.0.1"),
      commit("bbb2222", "docs: lowercase readme"),
      commit("ccc3333", "ci: split out www job"),
      commit("ddd4444", "test: cover empty input"),
      commit("eee5555", "bench: record results"),
    ],
  });

  expect(output).toBe(
    `> **Full Changelog**: ${REPO}/compare/v1.0.0...v1.0.1\n`,
  );
});

test("links to the tag's history when there is no earlier release", () => {
  let output = notes.render({
    repo: REPO,
    from: undefined,
    to: "v1.0.0",
    commits: [commit("aaa1111", "feat: add chars")],
  });

  expect(output).toEndWith(`> **Full Changelog**: ${REPO}/commits/v1.0.0\n`);
});
