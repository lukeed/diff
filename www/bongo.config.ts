import { markdown } from "@bongo/markdown";
import { twinkleplop } from "@bongo/markdown/twinkleplop";

import * as code from "./code";
import * as utils from "./utils";

import type { Config } from "bongo";

export default {
  $site: {
    lang: "en",
    title: "@lukeed/diff",
    url: "https://diff.lukeed.com/",
    description:
      "Fast text diffs & patches for chars, words, lines, and files.",
  },
  $utils: { ...utils },
  $hooks: {
    transform: code.transform,
  },
  plugins: [
    markdown({
      headingIds: true,
      highlighter: twinkleplop({ languages: code.languages }),
      fence: code.fence,
    }),
  ],
} satisfies Config;
