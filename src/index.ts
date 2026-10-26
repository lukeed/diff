import * as core from "./core";

/** Text only in the old string. */
export const DELETE = -1;
/** Text in both strings. */
export const EQUAL = 0;
/** Text only in the new string. */
export const INSERT = 1;

export type Op = typeof DELETE | typeof EQUAL | typeof INSERT;

/** One diff segment. Deletions always come before insertions at the same position. */
export type Change = [op: Op, text: string];

/**
 * - `auto`: minimal for typical inputs; bounds the cost of very different inputs with git's heuristics.
 * - `minimal`: always the smallest edit script. The worst case is O(N * D).
 * - `fast`: like `auto`, but gives up on minimality sooner.
 */
export type Mode = "auto" | "minimal" | "fast";

export type Options = {
	/** @default "auto" */
	mode?: Mode;
};

const WORD = 0;
const SPACE = 1;
const PUNCT = 2;

const WORD_RE = /[\p{L}\p{M}\p{N}_]/u;
const SPACE_RE = /\s/u;
const TOKEN_RE = /[\p{L}\p{M}\p{N}_]+|\s+|[^]/uy;

function prefix(a: string, b: string): number {
	let max = Math.min(a.length, b.length);
	let i = 0;
	while (i < max && a.charCodeAt(i) === b.charCodeAt(i)) i++;
	return i;
}

function suffix(a: string, b: string, max: number): number {
	let n = a.length, m = b.length;
	let i = 0;
	while (i < max && a.charCodeAt(n - 1 - i) === b.charCodeAt(m - 1 - i)) i++;
	return i;
}

function isHigh(c: number): boolean {
	return c >= 0xd800 && c <= 0xdbff;
}

function isLow(c: number): boolean {
	return c >= 0xdc00 && c <= 0xdfff;
}

function classify(cp: number): number {
	if (cp < 128) {
		if ((cp >= 48 && cp <= 57) || (cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122) || cp === 95) return WORD;
		if (cp === 32 || (cp >= 9 && cp <= 13)) return SPACE;
		return PUNCT;
	}
	let ch = String.fromCodePoint(cp);
	if (WORD_RE.test(ch)) return WORD;
	if (SPACE_RE.test(ch)) return SPACE;
	return PUNCT;
}

/** Whether a word token starts at `q`; decided by the code points around `q` only. */
function boundary(s: string, q: number): boolean {
	if (q <= 0 || q >= s.length) return true;
	if (isLow(s.charCodeAt(q))) return false;
	let before = isLow(s.charCodeAt(q - 1)) && q > 1 ? s.codePointAt(q - 2)! : s.charCodeAt(q - 1);
	let left = classify(before);
	return left === PUNCT || left !== classify(s.codePointAt(q)!);
}

function emit(
	a: string, b: string,
	ta: Int32Array | undefined, tb: Int32Array | undefined,
	loA: number, loB: number,
	ca: Uint8Array, cb: Uint8Array,
): Change[] {
	let n = ca.length, m = cb.length;
	let out: Change[] = [];
	let eq = 0;
	let i = 0, j = 0;
	while (i < n || j < m) {
		if (i < n && j < m && !ca[i] && !cb[j]) {
			i++, j++;
			continue;
		}
		let start = ta ? ta[i]! : loA + i;
		if (start > eq) out.push([EQUAL, a.slice(eq, start)]);
		let si = i, sj = j;
		while (i < n && ca[i]) i++;
		while (j < m && cb[j]) j++;
		eq = ta ? ta[i]! : loA + i;
		if (i > si) out.push([DELETE, a.slice(start, eq)]);
		if (j > sj) out.push([INSERT, b.slice(tb ? tb[sj]! : loB + sj, tb ? tb[j]! : loB + j)]);
	}
	if (a.length > eq) out.push([EQUAL, a.slice(eq)]);
	return out;
}

function trivial(a: string, b: string): Change[] | undefined {
	if (a === b) return a ? [[EQUAL, a]] : [];
	if (!a) return [[INSERT, b]];
	if (!b) return [[DELETE, a]];
}

/**
 * Diffs two strings by UTF-16 code unit, never splitting a surrogate pair.
 *
 * @example
 * ```ts
 * import * as textdiff from "textdiff";
 *
 * textdiff.chars("kitten", "sitting");
 * //=> [[-1, "k"], [1, "s"], [0, "itt"], [-1, "e"], [1, "i"], [0, "n"], [1, "g"]]
 * ```
 */
export function chars(a: string, b: string, options?: Options): Change[] {
	let early = trivial(a, b);
	if (early) return early;

	let lo = prefix(a, b);
	if (lo > 0 && isHigh(a.charCodeAt(lo - 1))) lo--;
	let tail = suffix(a, b, Math.min(a.length, b.length) - lo);
	if (tail > 0 && isLow(a.charCodeAt(a.length - tail))) tail--;

	let n = a.length - tail - lo;
	let m = b.length - tail - lo;

	let long = n < m ? b.slice(lo, lo + m) : a.slice(lo, lo + n);
	let short = n < m ? a.slice(lo, lo + n) : b.slice(lo, lo + m);
	let at = n === m ? -1 : long.indexOf(short);
	if (at >= 0 || n === 1 || m === 1) {
		let out: Change[] = [];
		let push = (op: Op, text: string) => {
			let last = out[out.length - 1];
			if (!text) return;
			if (last && last[0] === op) last[1] += text;
			else out.push([op, text]);
		};
		let op: Op = n < m ? INSERT : DELETE;
		push(EQUAL, a.slice(0, lo));
		if (at < 0) {
			push(DELETE, a.slice(lo, lo + n));
			push(INSERT, b.slice(lo, lo + m));
		} else {
			push(op, long.slice(0, at));
			push(EQUAL, short);
			push(op, long.slice(at + short.length));
		}
		push(EQUAL, a.slice(a.length - tail));
		return out;
	}

	let xa = new Int32Array(n);
	let xb = new Int32Array(m);
	for (let i = 0; i < n; i++) xa[i] = a.charCodeAt(lo + i);
	for (let i = 0; i < m; i++) xb[i] = b.charCodeAt(lo + i);

	let [ca, cb] = core.compare(xa, xb, 0, options?.mode ?? "auto");

	for (let i = 0, j = 0; i < n && j < m; ) {
		if (ca[i]) i++;
		else if (cb[j]) j++;
		else {
			let c = xa[i]!;
			if (
				(isLow(c) && (i === 0 || j === 0 || ca[i - 1] || cb[j - 1])) ||
				(isHigh(c) && (i + 1 === n || j + 1 === m || ca[i + 1] || cb[j + 1]))
			) ca[i] = cb[j] = 1;
			i++, j++;
		}
	}

	return emit(a, b, undefined, undefined, lo, lo, ca, cb);
}

/**
 * Diffs two strings by word. A token is a run of letters, digits, and underscores,
 * a run of whitespace, or one other character.
 *
 * @example
 * ```ts
 * import * as textdiff from "textdiff";
 *
 * textdiff.words("the quick fox", "the slow fox");
 * //=> [[0, "the "], [-1, "quick"], [1, "slow"], [0, " fox"]]
 * ```
 */
export function words(a: string, b: string, options?: Options): Change[] {
	let early = trivial(a, b);
	if (early) return early;

	let lo = prefix(a, b);
	if (lo > 0) lo--;
	while (lo > 0 && !boundary(a, lo)) lo--;

	let n = a.length, m = b.length;
	let tail = suffix(a, b, Math.min(n, m) - lo);
	let hiA = tail > 0 ? n - tail + 1 : n;
	while (hiA < n && !boundary(a, hiA)) hiA++;
	let hiB = m - (n - hiA);

	let ids = new Map<string, number>();
	let [xa, ta] = tokenize(a, lo, hiA, ids);
	let [xb, tb] = tokenize(b, lo, hiB, ids);
	let [ca, cb] = core.compare(xa, xb, ids.size, options?.mode ?? "auto");
	return emit(a, b, ta, tb, lo, lo, ca, cb);

	function tokenize(s: string, start: number, end: number, ids: Map<string, number>): [Int32Array, Int32Array] {
		let tokens: number[] = [];
		let starts: number[] = [];
		let pos = start;
		while (pos < end) {
			TOKEN_RE.lastIndex = pos;
			TOKEN_RE.test(s);
			let next = Math.min(TOKEN_RE.lastIndex, end);
			let token = s.slice(pos, next);
			let id = ids.get(token);
			if (id === undefined) ids.set(token, (id = ids.size));
			tokens.push(id);
			starts.push(pos);
			pos = next;
		}
		starts.push(end);
		return [Int32Array.from(tokens), Int32Array.from(starts)];
	}
}

/**
 * Diffs two strings by line. Each line keeps its trailing `\n`.
 *
 * @example
 * ```ts
 * import * as textdiff from "textdiff";
 *
 * textdiff.lines("a\nb\nc\n", "a\nx\nc\n");
 * //=> [[0, "a\n"], [-1, "b\n"], [1, "x\n"], [0, "c\n"]]
 * ```
 */
export function lines(a: string, b: string, options?: Options): Change[] {
	let early = trivial(a, b);
	if (early) return early;

	let lo = prefix(a, b);
	lo = lo > 0 ? a.lastIndexOf("\n", lo - 1) + 1 : 0;

	let n = a.length, m = b.length;
	let tail = suffix(a, b, Math.min(n, m) - lo);
	let nl = tail > 0 ? a.indexOf("\n", n - tail) : -1;
	let hiA = nl < 0 ? n : nl + 1;
	let hiB = m - (n - hiA);

	let ids = new Map<string, number>();
	let [xa, ta] = tokenize(a, lo, hiA, ids);
	let [xb, tb] = tokenize(b, lo, hiB, ids);
	let [ca, cb] = core.compare(xa, xb, ids.size, options?.mode ?? "auto");
	return emit(a, b, ta, tb, lo, lo, ca, cb);

	function tokenize(s: string, start: number, end: number, ids: Map<string, number>): [Int32Array, Int32Array] {
		let tokens: number[] = [];
		let starts: number[] = [];
		let pos = start;
		while (pos < end) {
			let next = s.indexOf("\n", pos) + 1;
			if (next === 0 || next > end) next = end;
			let line = s.slice(pos, next);
			let id = ids.get(line);
			if (id === undefined) ids.set(line, (id = ids.size));
			tokens.push(id);
			starts.push(pos);
			pos = next;
		}
		starts.push(end);
		return [Int32Array.from(tokens), Int32Array.from(starts)];
	}
}
