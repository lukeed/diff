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
  kind: "chars" | "words" | "lines" | "arrays";
  label: string;
  rows: Row[];
};

// Numbers from the tables in bench/readme.md, in ops/s.
const boards: Board[] = [
  {
    kind: "chars",
    label: "1KB, 5 edits",
    rows: [
      { name: "@lukeed/diff", bun: 252e3, node: 144e3, role: "us" },
      { name: "Bun.diff", bun: 163e3, native: true },
      { name: "@jest/diff-sequences", bun: 72.9e3, node: 35.2e3 },
      { name: "fast-diff", bun: 55.5e3, node: 88.1e3 },
      { name: "diff-match-patch-es", bun: 44.8e3, node: 39.5e3 },
      { name: "diff", bun: 12.5e3, node: 11.4e3, role: "them" },
    ],
  },
  {
    kind: "words",
    label: "1KB, 5 edits",
    rows: [
      { name: "Bun.diff", bun: 194e3, native: true },
      { name: "@lukeed/diff", bun: 154e3, node: 101e3, role: "us" },
      { name: "@jest/diff-sequences", bun: 40.8e3, node: 37.8e3 },
      {
        name: "diff",
        fn: "diffWordsWithSpace",
        bun: 24.8e3,
        node: 26e3,
        role: "them",
      },
      {
        name: "diff",
        fn: "diffWords",
        bun: 13e3,
        node: 14.8e3,
        role: "them",
      },
    ],
  },
  {
    kind: "lines",
    label: "2,000 lines, 30 edits",
    rows: [
      { name: "Bun.diff", bun: 44.2e3, native: true },
      { name: "@lukeed/diff", bun: 15e3, node: 9.7e3, role: "us" },
      {
        name: "@lukeed/diff",
        fn: "file",
        bun: 11.7e3,
        node: 7.5e3,
        role: "us",
      },
      { name: "fast-myers-diff", bun: 4.6e3, node: 2.3e3 },
      { name: "@jest/diff-sequences", bun: 4.5e3, node: 3e3 },
      { name: "diff", bun: 1.4e3, node: 1.9e3, role: "them" },
      { name: "diff-match-patch-es", bun: 1.2e3, node: 1.6e3 },
    ],
  },
  {
    kind: "arrays",
    label: "10K integers, 50 edits",
    rows: [
      { name: "@lukeed/diff", bun: 11_647, node: 16_274, role: "us" },
      { name: "fast-myers-diff", bun: 2773, node: 4870 },
      { name: "@jest/diff-sequences", bun: 2616, node: 2806 },
      { name: "Bun.diff", bun: 2075, native: true },
      { name: "diff", bun: 1949, node: 1992, role: "them" },
      { name: "mdiff", bun: 1837, node: 2895 },
      { name: "difflib", bun: 34, node: 64 },
      { name: "fast-array-diff", bun: 1.75, node: 1.9 },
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
    { label: "lines, checker.ts (53k lines)", us: "6.55 MB", them: "137.8 MB" },
    { label: "arrays, 10K integers, 50 edits", us: "100 KB", them: "808 KB" },
  ],
};
