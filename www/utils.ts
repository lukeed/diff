import * as code from "./code";

import type { Template } from "bongo";

export type Link = {
  title: string;
  path: string;
  /** `page` on the page itself. */
  current?: "page";
};

export type Group = {
  title: string;
  pages: Link[];
};

const GROUPS = ["Start", "Guides", "Reference"];

const REPO = "https://github.com/lukeed/diff";

/**
 * Group the docs pages for the sidebar, in the `GROUPS` order, then by each
 * page's `order` frontmatter.
 *
 * @example
 *   $utils.nav($pages, $page.path); //=> [{ title: 'Start', pages: [{ title: 'Introduction', path: '/intro/', current: 'page' }] }]
 */
export function nav(pages: Template.PageInfo[], current: string): Group[] {
  return GROUPS.map((title) => ({
    title,
    pages: pages
      .filter((page) => page.params.group === title)
      .toSorted((a, b) => Number(a.params.order) - Number(b.params.order))
      .map((page) => ({
        title: page.title,
        path: page.path,
        current: page.path === current ? ("page" as const) : undefined,
      })),
  }));
}

/**
 * The docs pages before and after the current one, in sidebar order.
 *
 * @example
 *   $utils.pager($pages, "/patches/"); //=> { prev: { title: 'Minimal diffs', … }, next: { title: 'API', … } }
 */
export function pager(
  pages: Template.PageInfo[],
  current: string,
): { prev?: Link; next?: Link } {
  let links = nav(pages, current).flatMap((group) => group.pages);
  let index = links.findIndex((link) => link.path === current);
  if (index === -1) return {};
  return { prev: links[index - 1], next: links[index + 1] };
}

/**
 * Text without the backticks of its `code` spans, for places that show no
 * markup, such as meta tags.
 *
 * @example
 *   $utils.plain("the `minimal` option"); //=> 'the minimal option'
 */
export function plain(text: string): string {
  return text.replace(/`([^`]+)`/g, "$1");
}

/**
 * Text cut at a word boundary to at most `max` characters, with an ellipsis
 * when cut.
 *
 * @example
 *   $utils.excerpt("Fast, small text diff for chars, words, and lines.", 20); //=> 'Fast, small text…'
 */
export function excerpt(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "") + "…";
}

/**
 * The GitHub URL that edits the Markdown source of a docs page.
 *
 * @example
 *   $utils.source("/patches/"); //=> 'https://github.com/lukeed/diff/edit/main/www/content/patches.md'
 */
export function source(path: string): string {
  return `${REPO}/edit/main/www/content/${path.replace(/^\/|\/$/g, "")}.md`;
}

/**
 * Whether this is a production build. `bongo dev` runs no Worker, so it has no
 * crowne.io paths.
 *
 * @example
 *   ```hbs
 *   {{#if $utils.production()}}<script defer src="/x/script.js" data-endpoint="/x"></script>{{/if}}
 *   ```
 */
export function production(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * Source code as highlighted HTML, as the Markdown fences render it.
 *
 * @example
 *   ```hbs
 *   {{{ $utils.highlight($data.usage.core, 'ts') }}}
 *   ```
 */
export function highlight(text: string, lang: string): string {
  return code.highlight(text, lang);
}

/**
 * A number of operations per second, as the benchmark tables print it.
 *
 * @example
 *   $utils.ops(173_000); //=> '173K'
 *   $utils.ops(9_800); //=> '9.8K'
 */
export function ops(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e5) return Math.round(n / 1e3) + "K";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  if (n >= 10) return String(Math.round(n));
  return n.toFixed(2);
}
