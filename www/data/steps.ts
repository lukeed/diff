type Step = { title: string; text: string; art: string };

const FILL: Record<string, string> = {
  ".": "var(--px-off)",
  o: "var(--ink-faint)",
  "#": "var(--ink)",
  "-": "var(--del)",
  "+": "var(--ins)",
};

/**
 * A pixel drawing from rows of characters: `.` is empty, `o` is dim, `#` is
 * equal text, `-` is a delete, and `+` is an insert.
 *
 * @example
 *   draw("#..\n.--\n..+");
 */
function draw(map: string): string {
  let rows = map.trim().split("\n");
  let cells = rows.flatMap((row, y) =>
    [...row.trim()].map((char, x) => {
      let size = char === "." ? 0.3 : 0.86;
      let at = (1 - size) / 2;
      return `<rect x="${x + at}" y="${y + at}" width="${size}" height="${size}" fill="${FILL[char]}"/>`;
    }),
  );
  return `<svg viewBox="0 0 ${rows[0]?.trim().length ?? 0} ${rows.length}" aria-hidden="true">${cells.join("")}</svg>`;
}

const steps: Step[] = [
  {
    title: "Trim the ends",
    text: "Skip the common prefix and suffix, comparing long runs in blocks. Back off to a token boundary.",
    art: draw(`
      ....................
      ....................
      oooooo-----ooooooooo
      oooooo-----ooooooooo
      ....................
      ....................
      oooooo+++ooooooooo..
      oooooo+++ooooooooo..
      ....................
      ....................
    `),
  },
  {
    title: "Search greedily",
    text: "Run greedy forward Myers on the input strings. When the diff is small, build the result straight from the edits, without hashing every token.",
    art: draw(`
      #...................
      .#..................
      ..#---..............
      ......#.............
      .......#............
      ........+...........
      ........+...........
      .........#..........
      ..........#----.....
      ...............#....
    `),
  },
  {
    title: "Intern tokens",
    text: "Past a budget of about √N, map word or line tokens to integer IDs. Tokens on one side only must be edits, so drop them and retry.",
    art: draw(`
      ....................
      ##.##.--.##.--.##.##
      ##.##.--.##.--.##.##
      o..o.....o.....o..o.
      o..o.....o.....o..o.
      o..o.....o.....o..o.
      o..o.....o.....o..o.
      ##.##.++.##.++.##.##
      ##.##.++.##.++.##.##
      ....................
    `),
  },
  {
    title: "Split the search",
    text: "For larger diffs, switch to linear-space Myers. Unless `minimal` is set, git's xdiff heuristics limit the search. A bit table finishes the hardest parts.",
    art: draw(`
      oooooooooo..........
      o#.......o..........
      o.#--....o..........
      o....#...o..........
      o.....+..o..........
      ooooooo##oooooooooo.
      .........o+.......o.
      .........o.#---...o.
      .........o.....##.o.
      .........oooooooooo.
    `),
  },
];

export default steps;
