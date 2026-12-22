type Row = {
  name: string;
  /** The function, when the library has more than one for this case. */
  fn?: string;
  bun: number;
  /** Not set for a library that Node does not have. */
  node?: number;
  /** Built into its runtime, and written in native code. */
  native?: boolean;
  /** `us` for `@lukeed/diff`, `them` for `diff`. */
  role?: "us" | "them";
};

type Board = {
  kind: "chars" | "words" | "lines";
  label: string;
  rows: Row[];
};

// Numbers from the tables in bench/readme.md, in ops/s.
const boards: Board[] = [
  {
    kind: "chars",
    label: "1KB, 5 edits",
    rows: [
      { name: "@lukeed/diff", bun: 230e3, node: 131e3, role: "us" },
      { name: "Bun.diff", bun: 161e3, native: true },
      { name: "@jest/diff-sequences", bun: 78.7e3, node: 34.4e3 },
      { name: "fast-diff", bun: 55.0e3, node: 88.2e3 },
      { name: "diff-match-patch-es", bun: 46.3e3, node: 40.6e3 },
      { name: "diff", bun: 12.4e3, node: 11.9e3, role: "them" },
    ],
  },
  {
    kind: "words",
    label: "1KB, 5 edits",
    rows: [
      { name: "Bun.diff", bun: 195e3, native: true },
      { name: "@lukeed/diff", bun: 153e3, node: 98.9e3, role: "us" },
      { name: "@jest/diff-sequences", bun: 41.9e3, node: 37.2e3 },
      {
        name: "diff",
        fn: "diffWordsWithSpace",
        bun: 26.0e3,
        node: 26.7e3,
        role: "them",
      },
      {
        name: "diff",
        fn: "diffWords",
        bun: 13.3e3,
        node: 15.8e3,
        role: "them",
      },
    ],
  },
  {
    kind: "lines",
    label: "2,000 lines, 30 edits",
    rows: [
      { name: "Bun.diff", bun: 44.2e3, native: true },
      { name: "@lukeed/diff", bun: 14.9e3, node: 9.9e3, role: "us" },
      {
        name: "@lukeed/diff",
        fn: "file",
        bun: 12.2e3,
        node: 7.8e3,
        role: "us",
      },
      { name: "fast-myers-diff", bun: 5.0e3, node: 2.4e3 },
      { name: "@jest/diff-sequences", bun: 4.6e3, node: 3.0e3 },
      { name: "diff", bun: 1.5e3, node: 1.9e3, role: "them" },
      { name: "diff-match-patch-es", bun: 1.2e3, node: 1.7e3 },
    ],
  },
];

// 32.0 MB in units of 37 KB, for the drawing on the home page.
const squares = Math.round((32.0 * 1024) / 37);

export default {
  bun: "1.5.0",
  node: "v26.15.1",
  cpu: "AMD EPYC 9V45, 8 vCPUs",
  boards,
  squares,
  memory: [
    { label: "chars, 64B, 1 edit", us: "632 B", them: "8.8 KB" },
    { label: "chars, 256KB, 50 edits", us: "37 KB", them: "32.0 MB" },
    { label: "words, 256KB, 50 edits", us: "896 KB", them: "46.3 MB" },
    { label: "lines, checker.ts (53k lines)", us: "6.53 MB", them: "137.8 MB" },
  ],
};
