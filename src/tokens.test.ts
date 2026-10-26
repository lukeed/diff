import { describe, expect, test } from "bun:test";

import * as tokens from "./tokens";

describe("table", () => {
	test("equal substrings share an ID", () => {
		let ids = tokens.table(0);
		let s = "foo bar foo baz bar";
		expect(ids.id(s, 0, 3)).toBe(0);
		expect(ids.id(s, 4, 7)).toBe(1);
		expect(ids.id(s, 8, 11)).toBe(0);
		expect(ids.id(s, 12, 15)).toBe(2);
		expect(ids.id(s, 16, 19)).toBe(1);
		expect(ids.id("xfoo", 1, 4)).toBe(0);
		expect(ids.size()).toBe(3);
	});

	test("survives tokens that differ only between samples", () => {
		let ids = tokens.table(0);
		let rows = Array.from({ length: 20_000 }, (_, i) => `${"x".repeat(40)}${String(i).padStart(5, "0")}${"y".repeat(40)}\n`);
		let text = rows.join("");
		let seen = new Map<number, string>();
		let start = performance.now();
		for (let i = 0, pos = 0; i < rows.length; pos += rows[i]!.length, i++) {
			let id = ids.id(text, pos, pos + rows[i]!.length);
			expect(seen.has(id)).toBe(false);
			seen.set(id, rows[i]!);
		}
		for (let i = 0, pos = 0; i < rows.length; pos += rows[i]!.length, i++) {
			expect(ids.id(text, pos, pos + rows[i]!.length)).toBe(i);
		}
		expect(ids.size()).toBe(rows.length);
		expect(performance.now() - start).toBeLessThan(1000);
	});
});

describe("words", () => {
	test("splits by class", () => {
		let s = "foo_1  bar,\tété \u{1D49C}x!?";
		let [ids, starts] = tokens.words(s, 0, s.length, tokens.table(0));
		let parts = Array.from(ids, (_, i) => s.slice(starts[i], starts[i + 1]));
		expect(parts).toEqual(["foo_1", "  ", "bar", ",", "\t", "été", " ", "\u{1D49C}x", "!", "?"]);
	});
});

describe("lines", () => {
	test("keeps newlines", () => {
		let s = "a\n\nb\nc";
		let [ids, starts] = tokens.lines(s, 0, s.length, tokens.table(0));
		let parts = Array.from(ids, (_, i) => s.slice(starts[i], starts[i + 1]));
		expect(parts).toEqual(["a\n", "\n", "b\n", "c"]);
	});
});
