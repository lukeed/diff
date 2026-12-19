import * as diff from "../../src/index";
import * as patch from "../../src/patch";

import type { Change } from "../../src/index";

const show = (list: Change[]) =>
  "//=> [" +
  list.map(([op, text]) => `[${op}, ${JSON.stringify(text)}]`).join(", ") +
  "]";

let made = patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });

export default {
  core: [
    'import * as diff from "@lukeed/diff";',
    "",
    'diff.chars("kitten", "sitting");',
    show(diff.chars("kitten", "sitting")),
    "",
    'diff.words("the quick fox", "the slow fox");',
    show(diff.words("the quick fox", "the slow fox")),
    "",
    'diff.lines("a\\nb\\nc\\n", "a\\nx\\nc\\n");',
    show(diff.lines("a\nb\nc\n", "a\nx\nc\n")),
    "",
    'diff.file("a\\nfoo bar\\nc\\n", "a\\nfoo baz\\nc\\n");',
    show(diff.file("a\nfoo bar\nc\n", "a\nfoo baz\nc\n")),
    "",
    "// always the smallest edit script, at a worst case of O(N × D)",
    "diff.words(a, b, { minimal: true });",
  ].join("\n"),
  kitten: diff.chars("kitten", "sitting"),
  patch: {
    code: [
      'import * as patch from "@lukeed/diff/patch";',
      "",
      'let diff = patch.create("a\\nb\\n", "a\\nc\\n", {',
      '  from: "old.txt",',
      '  to: "new.txt",',
      "});",
      "",
      'patch.apply("a\\nb\\n", diff); //=> "a\\nc\\n"',
      "patch.parse(diff); //=> { from, to, hunks }",
    ].join("\n"),
    text: made,
    hunks: patch.parse(made)?.hunks.length ?? 0,
    applied: JSON.stringify(patch.apply("a\nb\n", made)),
  },
};
