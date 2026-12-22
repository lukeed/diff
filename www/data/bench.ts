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
      { name: "@lukeed/diff", bun: 243e3, node: 142e3, role: "us" },
      { name: "Bun.diff", bun: 153e3, native: true },
      { name: "@jest/diff-sequences", bun: 76.9e3, node: 34.1e3 },
      { name: "fast-diff", bun: 52.6e3, node: 82.5e3 },
      { name: "diff-match-patch-es", bun: 43.1e3, node: 37.1e3 },
      { name: "diff", bun: 11.9e3, node: 11.6e3, role: "them" },
    ],
  },
  {
    kind: "words",
    label: "1KB, 5 edits",
    rows: [
      { name: "Bun.diff", bun: 183e3, native: true },
      { name: "@lukeed/diff", bun: 156e3, node: 96.1e3, role: "us" },
      { name: "@jest/diff-sequences", bun: 36.7e3, node: 35.7e3 },
      {
        name: "diff",
        fn: "diffWordsWithSpace",
        bun: 25.3e3,
        node: 26.1e3,
        role: "them",
      },
      {
        name: "diff",
        fn: "diffWords",
        bun: 12.5e3,
        node: 15.3e3,
        role: "them",
      },
    ],
  },
  {
    kind: "lines",
    label: "2,000 lines, 30 edits",
    rows: [
      { name: "Bun.diff", bun: 43.3e3, native: true },
      { name: "@lukeed/diff", bun: 14.1e3, node: 9.7e3, role: "us" },
      {
        name: "@lukeed/diff",
        fn: "file",
        bun: 11.8e3,
        node: 6.9e3,
        role: "us",
      },
      { name: "fast-myers-diff", bun: 4.2e3, node: 2.3e3 },
      { name: "@jest/diff-sequences", bun: 3.6e3, node: 2.9e3 },
      { name: "diff", bun: 1.4e3, node: 1.9e3, role: "them" },
      { name: "diff-match-patch-es", bun: 1.1e3, node: 1.6e3 },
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
