import type { Kind } from "./fixtures";
import type { ArrayResult } from "./libs";

/**
 * Outcome of one library on one case: edit cost in UTF-16 units or array items
 * plus one cold call, or why it failed.
 */
export type Check = {
  kind: Kind;
  case: string;
  lib: string;
  cost?: number;
  ms?: number;
  failure?: string;
};

export const BUDGET_MS = 1000;

export function skip(check: Check | undefined): string | undefined {
  if (!check) throw new Error("Missing benchmark case. Run bun bench verify.");
  if (check.failure && check.failure !== "unverified") return check.failure;
  if ((check.ms ?? 0) > BUDGET_MS) return `>${BUDGET_MS / 1000}s`;
}

export function arrayCost(
  a: unknown[],
  b: unknown[],
  changes: ArrayResult,
): number {
  let i = 0,
    j = 0,
    cost = 0;
  for (let change of changes) {
    let op: number, items: unknown[];
    if (Array.isArray(change)) {
      [op, items] = change;
    } else {
      if (
        change.count !== change.value.length ||
        (change.added && change.removed)
      )
        throw new Error("inconsistent array change");
      op = change.added ? 1 : change.removed ? -1 : 0;
      items = change.value;
    }
    if (!Array.isArray(items) || (op !== -1 && op !== 0 && op !== 1))
      throw new Error("expected array items and an operation");
    for (let item of items) {
      if (op <= 0 && item !== a[i++])
        throw new Error(`wrong old item at ${i - 1}`);
      if (op >= 0 && item !== b[j++])
        throw new Error(`wrong new item at ${j - 1}`);
    }
    if (op) cost += items.length;
  }
  if (i !== a.length || j !== b.length)
    throw new Error(`incomplete: ${i}/${a.length} ${j}/${b.length}`);
  return cost;
}
