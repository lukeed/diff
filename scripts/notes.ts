export type Commit = {
  hash: string;
  subject: string;
  body: string;
};

export type Release = {
  /** The repository URL. */
  repo: string;
  /** The previous tag, if there is one. */
  from: string | undefined;
  /** The new tag. */
  to: string;
  commits: Commit[];
};

const SUBJECT =
  /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?: (?<text>.+)$/;

const SECTIONS = ["Breaking", "Features", "Patches", "Chores"] as const;

const TYPES: Record<string, (typeof SECTIONS)[number]> = {
  feat: "Features",
  fix: "Patches",
  perf: "Patches",
  build: "Chores",
  chore: "Chores",
  refactor: "Chores",
};

/**
 * Write the release notes for a list of conventional commits. Types that do not
 * reach users, such as `docs` and `ci`, are left out.
 *
 * @example
 *   notes.render({ repo, from: "v1.0.0", to: "v1.1.0", commits });
 */
export function render(release: Release): string {
  let { repo, from, to, commits } = release;

  let entries = commits.flatMap((commit) => {
    let match = SUBJECT.exec(commit.subject)?.groups;
    if (!match?.type || !match.text) return [];

    let isBreaking = match.bang || /^BREAKING[ -]CHANGE: /m.test(commit.body);
    let section = isBreaking ? "Breaking" : TYPES[match.type];
    if (!section) return [];

    let scope = match.scope ? `(\`${match.scope}\`) ` : "";
    let text = match.text.charAt(0).toUpperCase() + match.text.slice(1);
    return { section, line: `- ${scope}${text}: ${commit.hash}` };
  });

  let sections = SECTIONS.flatMap((name) => {
    let lines = entries.filter((e) => e.section === name).map((e) => e.line);
    return lines.length ? `## ${name}\n\n${lines.join("\n")}\n\n` : [];
  });
  if (sections.length) sections.push("---\n\n");

  let link = from ? `compare/${from}...${to}` : `commits/${to}`;
  return `${sections.join("")}> **Full Changelog**: ${repo}/${link}\n`;
}
