declare module "myers-diff" {
  type Part = { at: number; pos: number; text: string; length: number };
  type Change = { lhs: Part & { del: number }; rhs: Part & { add: number } };
  type Options = {
    compare?: "lines" | "words" | "chars";
    ignoreWhitespace?: boolean;
    ignoreCase?: boolean;
    ignoreAccents?: boolean;
  };
  export function diff(lhs: string, rhs: string, options?: Options): Change[];
  export function diff(
    lhs: unknown[],
    rhs: unknown[],
    options: { compare: "chars" },
  ): {
    lhs: { at: number; del: number };
    rhs: { at: number; add: number };
  }[];
}
