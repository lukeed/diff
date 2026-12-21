type Row = {
  name: string;
  /** The function, when the library has more than one for this case. */
  fn?: string;
  bun: number;
  node: number;
  /** `us` for `@lukeed/diff`, `them` for `diff`. */
  role?: "us" | "them";
};

type Board = {
  kind: "chars" | "words" | "lines";
  label: string;
  rows: Row[];
};

// Numbers from the README tables: Bun 1.4.5 / Node v26.15.0, ops/s.
const boards: Board[] = [
  {
    kind: "chars",
    label: "1KB, 5 edits",
    rows: [
      { name: "@lukeed/diff", bun: 173e3, node: 90.4e3, role: "us" },
      { name: "@jest/diff-sequences", bun: 42.3e3, node: 22.2e3 },
      { name: "diff-match-patch-es", bun: 31.4e3, node: 45.4e3 },
      { name: "fast-diff", bun: 28.6e3, node: 59.9e3 },
      { name: "diff", bun: 9.8e3, node: 8.8e3, role: "them" },
    ],
  },
  {
    kind: "words",
    label: "1KB, 5 edits",
    rows: [
      { name: "@lukeed/diff", bun: 63.3e3, node: 51.1e3, role: "us" },
      { name: "@jest/diff-sequences", bun: 29.4e3, node: 28.6e3 },
      {
        name: "diff",
        fn: "diffWordsWithSpace",
        bun: 16.0e3,
        node: 15.6e3,
        role: "them",
      },
      { name: "diff", fn: "diffWords", bun: 8.2e3, node: 10.3e3, role: "them" },
    ],
  },
  {
    kind: "lines",
    label: "2,000 lines, 30 edits",
    rows: [
      { name: "@lukeed/diff", bun: 10.9e3, node: 7.7e3, role: "us" },
      { name: "@lukeed/diff", fn: "file", bun: 7.7e3, node: 6.2e3, role: "us" },
      { name: "fast-myers-diff", bun: 3.3e3, node: 1.7e3 },
      { name: "@jest/diff-sequences", bun: 2.5e3, node: 2.1e3 },
      { name: "diff", bun: 1.0e3, node: 1.3e3, role: "them" },
      { name: "diff-match-patch-es", bun: 660, node: 1.3e3 },
    ],
  },
];

// 32.0 MB in units of 34 KB, for the drawing on the home page.
const squares = Math.round((32.0 * 1024) / 34);

export default {
  boards,
  squares,
  memory: [
    { label: "chars, 64B, 1 edit", us: "632 B", them: "8.8 KB" },
    { label: "chars, 256KB, 50 edits", us: "34 KB", them: "32.0 MB" },
    { label: "words, 256KB, 50 edits", us: "894 KB", them: "46.4 MB" },
    { label: "lines, checker.ts (53k lines)", us: "6.46 MB", them: "137.8 MB" },
  ],
};
