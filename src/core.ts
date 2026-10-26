import type { Mode } from ".";

type Env = {
	needMin: boolean;
	mxcost: number;
	heurMin: number;
	snakeCnt: number;
};

const MAX = 0x7fffffff;
const K_HEUR = 4;

let splitI1 = 0;
let splitI2 = 0;
let splitMinLo = false;
let splitMinHi = false;

function bogosqrt(n: number): number {
	let i = 1;
	for (; n > 0; n >>>= 2) i <<= 1;
	return i;
}

/**
 * Finds the middle snake of the [off1, lim1) x [off2, lim2) box, as in git's xdiff.
 * When the box is too expensive and `needMin` is unset, it falls back to a good split point.
 */
function split(
	ha1: Int32Array, off1: number, lim1: number,
	ha2: Int32Array, off2: number, lim2: number,
	kvdf: Int32Array, kvdb: Int32Array, k: number,
	needMin: boolean, env: Env,
): void {
	let dmin = off1 - lim2, dmax = lim1 - off2;
	let fmid = off1 - off2, bmid = lim1 - lim2;
	let odd = (fmid - bmid) & 1;
	let fmin = fmid, fmax = fmid;
	let bmin = bmid, bmax = bmid;
	let i1 = 0, i2 = 0, prev1 = 0, d = 0;

	kvdf[fmid + k] = off1;
	kvdb[bmid + k] = lim1;

	for (let ec = 1; ; ec++) {
		let gotSnake = false;

		if (fmin > dmin) kvdf[--fmin - 1 + k] = -1;
		else ++fmin;
		if (fmax < dmax) kvdf[++fmax + 1 + k] = -1;
		else --fmax;

		for (d = fmax; d >= fmin; d -= 2) {
			i1 = kvdf[d - 1 + k]! >= kvdf[d + 1 + k]! ? kvdf[d - 1 + k]! + 1 : kvdf[d + 1 + k]!;
			prev1 = i1;
			i2 = i1 - d;
			while (i1 < lim1 && i2 < lim2 && ha1[i1] === ha2[i2]) i1++, i2++;
			if (i1 - prev1 > env.snakeCnt) gotSnake = true;
			kvdf[d + k] = i1;
			if (odd && bmin <= d && d <= bmax && kvdb[d + k]! <= i1) {
				splitI1 = i1;
				splitI2 = i2;
				splitMinLo = splitMinHi = true;
				return;
			}
		}

		if (bmin > dmin) kvdb[--bmin - 1 + k] = MAX;
		else ++bmin;
		if (bmax < dmax) kvdb[++bmax + 1 + k] = MAX;
		else --bmax;

		for (d = bmax; d >= bmin; d -= 2) {
			i1 = kvdb[d - 1 + k]! < kvdb[d + 1 + k]! ? kvdb[d - 1 + k]! : kvdb[d + 1 + k]! - 1;
			prev1 = i1;
			i2 = i1 - d;
			while (i1 > off1 && i2 > off2 && ha1[i1 - 1] === ha2[i2 - 1]) i1--, i2--;
			if (prev1 - i1 > env.snakeCnt) gotSnake = true;
			kvdb[d + k] = i1;
			if (!odd && fmin <= d && d <= fmax && i1 <= kvdf[d + k]!) {
				splitI1 = i1;
				splitI2 = i2;
				splitMinLo = splitMinHi = true;
				return;
			}
		}

		if (needMin) continue;

		if (gotSnake && ec > env.heurMin) {
			let best = 0;
			for (d = fmax; d >= fmin; d -= 2) {
				let dd = d > fmid ? d - fmid : fmid - d;
				i1 = kvdf[d + k]!;
				i2 = i1 - d;
				let v = i1 - off1 + (i2 - off2) - dd;
				if (
					v > K_HEUR * ec && v > best &&
					off1 + env.snakeCnt <= i1 && i1 < lim1 &&
					off2 + env.snakeCnt <= i2 && i2 < lim2
				) {
					for (let n = 1; ha1[i1 - n] === ha2[i2 - n]; n++) {
						if (n === env.snakeCnt) {
							best = v;
							splitI1 = i1;
							splitI2 = i2;
							break;
						}
					}
				}
			}
			if (best > 0) {
				splitMinLo = true;
				splitMinHi = false;
				return;
			}

			for (d = bmax; d >= bmin; d -= 2) {
				let dd = d > bmid ? d - bmid : bmid - d;
				i1 = kvdb[d + k]!;
				i2 = i1 - d;
				let v = lim1 - i1 + (lim2 - i2) - dd;
				if (
					v > K_HEUR * ec && v > best &&
					off1 < i1 && i1 <= lim1 - env.snakeCnt &&
					off2 < i2 && i2 <= lim2 - env.snakeCnt
				) {
					for (let n = 0; ha1[i1 + n] === ha2[i2 + n]; n++) {
						if (n === env.snakeCnt - 1) {
							best = v;
							splitI1 = i1;
							splitI2 = i2;
							break;
						}
					}
				}
			}
			if (best > 0) {
				splitMinLo = false;
				splitMinHi = true;
				return;
			}
		}

		if (ec >= env.mxcost) {
			let fbest = -1, fbest1 = -1;
			for (d = fmax; d >= fmin; d -= 2) {
				i1 = Math.min(kvdf[d + k]!, lim1);
				i2 = i1 - d;
				if (lim2 < i2) {
					i1 = lim2 + d;
					i2 = lim2;
				}
				if (fbest < i1 + i2) {
					fbest = i1 + i2;
					fbest1 = i1;
				}
			}

			let bbest = MAX, bbest1 = MAX;
			for (d = bmax; d >= bmin; d -= 2) {
				i1 = Math.max(off1, kvdb[d + k]!);
				i2 = i1 - d;
				if (i2 < off2) {
					i1 = off2 + d;
					i2 = off2;
				}
				if (i1 + i2 < bbest) {
					bbest = i1 + i2;
					bbest1 = i1;
				}
			}

			if (lim1 + lim2 - bbest < fbest - (off1 + off2)) {
				splitI1 = fbest1;
				splitI2 = fbest - fbest1;
				splitMinLo = true;
				splitMinHi = false;
			} else {
				splitI1 = bbest1;
				splitI2 = bbest - bbest1;
				splitMinLo = false;
				splitMinHi = true;
			}
			return;
		}
	}
}

function recurse(
	ha1: Int32Array, rc1: Uint8Array, off1: number, lim1: number,
	ha2: Int32Array, rc2: Uint8Array, off2: number, lim2: number,
	kvdf: Int32Array, kvdb: Int32Array, k: number,
	needMin: boolean, env: Env,
): void {
	while (off1 < lim1 && off2 < lim2 && ha1[off1] === ha2[off2]) off1++, off2++;
	while (off1 < lim1 && off2 < lim2 && ha1[lim1 - 1] === ha2[lim2 - 1]) lim1--, lim2--;

	if (off1 === lim1) {
		rc2.fill(1, off2, lim2);
		return;
	}
	if (off2 === lim2) {
		rc1.fill(1, off1, lim1);
		return;
	}

	split(ha1, off1, lim1, ha2, off2, lim2, kvdf, kvdb, k, needMin, env);
	let i1 = splitI1, i2 = splitI2, minLo = splitMinLo, minHi = splitMinHi;
	recurse(ha1, rc1, off1, i1, ha2, rc2, off2, i2, kvdf, kvdb, k, minLo, env);
	recurse(ha1, rc1, i1, lim1, ha2, rc2, i2, lim2, kvdf, kvdb, k, minHi, env);
}

function environment(mode: Mode, ndiags: number): Env {
	if (mode === "minimal") return { needMin: true, mxcost: MAX, heurMin: MAX, snakeCnt: MAX };
	if (mode === "fast") return { needMin: false, mxcost: Math.max(bogosqrt(ndiags) >>> 2, 64), heurMin: 32, snakeCnt: 8 };
	return { needMin: false, mxcost: Math.max(bogosqrt(ndiags), 256), heurMin: 256, snakeCnt: 20 };
}

/**
 * Marks every changed token of `a` and `b`.
 * Tokens are integer IDs in [0, size). Unmarked tokens form a common subsequence, in order.
 */
export function compare(a: Int32Array, b: Int32Array, size: number, mode: Mode): [Uint8Array, Uint8Array] {
	let n = a.length, m = b.length;
	let ca = new Uint8Array(n);
	let cb = new Uint8Array(m);

	let off = 0;
	while (off < n && off < m && a[off] === b[off]) off++;
	let la = n, lb = m;
	while (la > off && lb > off && a[la - 1] === b[lb - 1]) la--, lb--;

	if (off === la) {
		cb.fill(1, off, lb);
		return [ca, cb];
	}
	if (off === lb) {
		ca.fill(1, off, la);
		return [ca, cb];
	}

	let ha1 = a.subarray(off, la);
	let ha2 = b.subarray(off, lb);
	let ix1: Int32Array | undefined;
	let ix2: Int32Array | undefined;

	if (size <= 4 * (ha1.length + ha2.length)) {
		let seen1 = new Uint8Array(size);
		let seen2 = new Uint8Array(size);
		for (let i = 0; i < ha1.length; i++) seen1[ha1[i]!] = 1;
		for (let i = 0; i < ha2.length; i++) seen2[ha2[i]!] = 1;

		let r1 = new Int32Array(ha1.length);
		let x1 = new Int32Array(ha1.length);
		let n1 = 0;
		for (let i = 0; i < ha1.length; i++) {
			if (seen2[ha1[i]!]) r1[n1] = ha1[i]!, x1[n1++] = off + i;
			else ca[off + i] = 1;
		}

		let r2 = new Int32Array(ha2.length);
		let x2 = new Int32Array(ha2.length);
		let n2 = 0;
		for (let i = 0; i < ha2.length; i++) {
			if (seen1[ha2[i]!]) r2[n2] = ha2[i]!, x2[n2++] = off + i;
			else cb[off + i] = 1;
		}

		if (n1 < ha1.length || n2 < ha2.length) {
			ha1 = r1.subarray(0, n1);
			ha2 = r2.subarray(0, n2);
			ix1 = x1;
			ix2 = x2;
		}
	}

	let n1 = ha1.length, n2 = ha2.length;
	let rc1 = ix1 ? new Uint8Array(n1) : ca.subarray(off, off + n1);
	let rc2 = ix2 ? new Uint8Array(n2) : cb.subarray(off, off + n2);

	if (n1 > 0 && n2 > 0) {
		let ndiags = n1 + n2 + 3;
		let kvdf = new Int32Array(ndiags);
		let kvdb = new Int32Array(ndiags);
		let env = environment(mode, ndiags);
		recurse(ha1, rc1, 0, n1, ha2, rc2, 0, n2, kvdf, kvdb, n2 + 1, env.needMin, env);
	} else {
		rc1.fill(1);
		rc2.fill(1);
	}

	if (ix1) for (let i = 0; i < n1; i++) if (rc1[i]) ca[ix1[i]!] = 1;
	if (ix2) for (let i = 0; i < n2; i++) if (rc2[i]) cb[ix2[i]!] = 1;
	return [ca, cb];
}
