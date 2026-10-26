import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Kind } from "./fixtures";
import type { Result } from "./index";
import type { Check } from "./verify";

type Run = { runtime: string; rows: Result[] };

const DIR = join(process.cwd(), "bench", "results");
const KINDS: Kind[] = ["chars", "words", "lines"];
const BASE = "textdiff";

async function json<T>(file: string): Promise<T> {
	return JSON.parse(await readFile(join(DIR, file), "utf8"));
}

function duration(ns: number): string {
	if (ns < 1e3) return `${ns.toFixed(0)}ns`;
	if (ns < 1e6) return `${(ns / 1e3).toFixed(ns < 1e4 ? 2 : 1)}µs`;
	if (ns < 1e9) return `${(ns / 1e6).toFixed(ns < 1e7 ? 2 : 1)}ms`;
	return `${(ns / 1e9).toFixed(2)}s`;
}

function cell(run: Run, kind: Kind, name: string, lib: string): string {
	let row = run.rows.find((r) => r.kind === kind && r.case === name && r.lib === lib);
	if (!row) return "–";
	if (row.avg === undefined) return row.skipped?.startsWith("timeout") ? "timeout" : row.skipped?.startsWith("error") ? "error" : "skipped";
	let base = run.rows.find((r) => r.kind === kind && r.case === name && r.lib === BASE)?.avg;
	if (!base || lib === BASE) return `**${duration(row.avg)}**`;
	let ratio = row.avg / base;
	return `${duration(row.avg)} (${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1)}×)`;
}

let checks = await json<Check[]>("verify.json");
let runs = await Promise.all(["bun.json", "node.json"].map((file) => json<Run>(file)));

for (let kind of KINDS) {
	let cases = [...new Set(checks.filter((c) => c.kind === kind).map((c) => c.case))];
	let libs = [...new Set(checks.filter((c) => c.kind === kind).map((c) => c.lib))];

	for (let run of runs) {
		console.log(`\n### ${kind}: ${run.runtime}\n`);
		console.log(`| library | ${cases.join(" | ")} |`);
		console.log(`| --- | ${cases.map(() => "---:").join(" | ")} |`);
		for (let lib of libs) console.log(`| ${lib} | ${cases.map((c) => cell(run, kind, c, lib)).join(" | ")} |`);
	}

	console.log(`\n### ${kind}: edit cost (UTF-16 units marked changed; lower is better)\n`);
	console.log(`| library | ${cases.join(" | ")} |`);
	console.log(`| --- | ${cases.map(() => "---:").join(" | ")} |`);
	for (let lib of libs) {
		let cells = cases.map((name) => {
			let check = checks.find((c) => c.kind === kind && c.case === name && c.lib === lib);
			if (!check) return "–";
			if (check.failure) return check.failure.split(":")[0]!.replace(/ \(.*/, "");
			return check.cost!.toLocaleString("en");
		});
		console.log(`| ${lib} | ${cells.join(" | ")} |`);
	}
}
