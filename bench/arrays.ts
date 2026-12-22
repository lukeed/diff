function pair<T>(length: number, edits: number, item: (n: number) => T) {
  let a = Array.from({ length }, (_, i) => item(i + 1));
  let b = a.slice();
  for (let i = 0; i < edits; i++) {
    let at = Math.floor((i * (length - 1)) / (edits - 1));
    b[at] = item(-at - 1);
  }
  return { a, b };
}

function integers(length: number, edits: number) {
  return pair(length, edits, (n) => n);
}

export function sparse() {
  return integers(10_000, 50);
}

export const cases = [
  { name: "100 integers, 3 edits", create: () => integers(100, 3) },
  { name: "10K integers, 50 edits", create: sparse },
  { name: "10K integers, 5K edits", create: () => integers(10_000, 5000) },
  { name: "100K integers, 2 edits", create: () => integers(100_000, 2) },
  { name: "2K unrelated integers", create: () => integers(2000, 2000) },
  {
    name: "10K strings, 50 edits",
    create: () => pair(10_000, 50, (n) => `item:${n}`),
  },
  {
    name: "10K objects, 50 edits",
    create: () => pair(10_000, 50, (n) => ({ id: Math.abs(n) })),
  },
];
