import * as diff from "../../src/index";
import * as patch from "../../src/patch";

let made = patch.create("a\nb\n", "a\nc\n", { from: "old.txt", to: "new.txt" });

export default {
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
