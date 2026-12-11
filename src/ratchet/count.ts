#!/usr/bin/env node
// Counts oxlint findings by area and rule, so a rule can be rolled into a codebase one area at a time.
//
// Usage: oxlint -c <config> --format json | node count.ts [--rule <rule>] [--depth <n>] [--area <path>] [--list <n>] [--json]
//
// - --rule: only this rule, written as in the config (`anti-slop/no-instanceof`) or as oxlint
//   reports it (`anti-slop(no-instanceof)`). Without it, every rule is counted.
// - --depth: how many leading path segments name an area (default 2, so `src/billing/a.ts` is in
//   `src/billing`). A file with fewer segments is its own area.
// - --area: only findings in files under this path.
// - --list: print the first n findings as `file:line:column rule`, sorted by file and line,
//   instead of the counts.
// - --json: print `{ total, rules: { <rule>: { total, areas: { <area>: n } } } }`.
//
// It uses only Node built-ins and erasable type syntax, so Node runs it directly.

// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console, no-console, effecttsgo/prefer-schema-over-json -- a standalone CLI outside any Effect runtime that reads oxlint's JSON report

import { readFileSync } from "node:fs";

import { errorMessage, hasMessage } from "../shared/error-message.ts";

const USAGE =
	"usage: oxlint --format json | node count.ts [--rule <rule>] [--depth <n>] [--area <path>] [--list <n>] [--json]";

interface Finding {
	readonly rule: string;
	readonly file: string;
	readonly line: number;
	readonly column: number;
}

interface Options {
	readonly rule: string | undefined;
	readonly depth: number;
	readonly area: string | undefined;
	readonly list: number | undefined;
	readonly json: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** A bad command line: reported with the usage line and exit code 2. */
const usageError = (message: string): Error => Object.assign(new Error(message), { usage: true });

const isUsageError = (error: unknown): error is { readonly message: string } => hasMessage(error) && error.usage === true;

/** `anti-slop/no-instanceof` and `anti-slop(no-instanceof)` name the same rule; oxlint reports the second. */
const reportedName = (rule: string): string => {
	const slash = rule.indexOf("/");
	return slash === -1 || rule.includes("(") ? rule : `${rule.slice(0, slash)}(${rule.slice(slash + 1)})`;
};

const positiveInteger = (flag: string, value: string | undefined): number => {
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed < 1) { throw usageError(`${flag} needs a positive integer`); }
	return parsed;
};

function parseArgs(args: ReadonlyArray<string>): Options {
	let rule: string | undefined;
	let depth = 2;
	let area: string | undefined;
	let list: number | undefined;
	let json = false;
	for (let index = 0; index < args.length; index += 1) {
		const flag = args[index];
		const value = args[index + 1];
		if (flag === "--json") {
			json = true;
			continue;
		}
		if (value === undefined) { throw usageError(`${flag ?? ""} needs a value`); }
		index += 1;
		if (flag === "--rule") { rule = reportedName(value); }
		else if (flag === "--depth") { depth = positiveInteger(flag, value); }
		else if (flag === "--area") { area = value.replace(/^\.\//, "").replace(/\/+$/, ""); }
		else if (flag === "--list") { list = positiveInteger(flag, value); }
		else { throw usageError(`unknown option ${flag ?? ""}`); }
	}
	return { rule, depth, area, list, json };
}

/** The findings in an `oxlint --format json` report. */
function readFindings(text: string): Finding[] {
	let report: unknown;
	try {
		report = JSON.parse(text);
	} catch (error) {
		throw new Error("stdin is not JSON; pipe in `oxlint --format json`", { cause: error });
	}
	if (!isRecord(report) || !Array.isArray(report.diagnostics)) {
		throw new Error("stdin has no `diagnostics` list; pipe in `oxlint --format json`");
	}
	return report.diagnostics.flatMap((diagnostic): Finding[] => {
		if (!isRecord(diagnostic) || typeof diagnostic.code !== "string" || typeof diagnostic.filename !== "string") { return []; }
		const label: unknown = Array.isArray(diagnostic.labels) ? diagnostic.labels[0] : undefined;
		const span = isRecord(label) && isRecord(label.span) ? label.span : {};
		return [
			{
				rule: diagnostic.code,
				file: diagnostic.filename.replace(/^\.\//, ""),
				line: typeof span.line === "number" ? span.line : 0,
				column: typeof span.column === "number" ? span.column : 0,
			},
		];
	});
}

const areaOf = (file: string, depth: number): string => {
	const segments = file.split("/");
	return segments.length <= depth ? file : segments.slice(0, depth).join("/");
};

const inArea = (file: string, area: string): boolean => file === area || file.startsWith(`${area}/`);

const increment = (counts: Map<string, number>, key: string): void => {
	counts.set(key, (counts.get(key) ?? 0) + 1);
};

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Most findings first, then by name, so the busiest area of each rule leads. */
const byCount = (counts: Map<string, number>): Array<[string, number]> =>
	[...counts].sort(([a, countA], [b, countB]) => (countA === countB ? compareText(a, b) : countB - countA));

const byLocation = (a: Finding, b: Finding): number => {
	if (a.file !== b.file) { return compareText(a.file, b.file); }
	return a.line === b.line ? a.column - b.column : a.line - b.line;
};

function count(findings: ReadonlyArray<Finding>, options: Options): string {
	const selected = findings.filter(
		(finding) =>
			(options.rule === undefined || finding.rule === options.rule) &&
			(options.area === undefined || inArea(finding.file, options.area)),
	);
	if (options.list !== undefined) {
		return selected
			.toSorted(byLocation)
			.slice(0, options.list)
			.map((finding) => `${finding.file}:${finding.line}:${finding.column} ${finding.rule}`)
			.join("\n");
	}
	const rules = new Map<string, Map<string, number>>();
	for (const finding of selected) {
		const areas = rules.get(finding.rule) ?? new Map<string, number>();
		increment(areas, areaOf(finding.file, options.depth));
		rules.set(finding.rule, areas);
	}
	const totals = new Map([...rules].map(([rule, areas]) => [rule, [...areas.values()].reduce((sum, n) => sum + n, 0)]));
	if (options.json) {
		return JSON.stringify({
			total: selected.length,
			rules: Object.fromEntries(
				byCount(totals).map(([rule, total]) => [rule, { total, areas: Object.fromEntries(byCount(rules.get(rule) ?? new Map<string, number>())) }]),
			),
		});
	}
	if (selected.length === 0) { return `0 findings${options.rule === undefined ? "" : ` for ${options.rule}`}.`; }
	return byCount(totals)
		.map(([rule, total]) => {
			const areas = byCount(rules.get(rule) ?? new Map<string, number>());
			const rows = areas.map(([area, n]) => `${String(n).padStart(6)}  ${area}`);
			return [`${rule}: ${total} finding(s) in ${areas.length} area(s)`, ...rows].join("\n");
		})
		.join("\n\n");
}

try {
	const options = parseArgs(process.argv.slice(2));
	console.log(count(readFindings(readFileSync(0, "utf8")), options));
} catch (error) {
	console.error(isUsageError(error) ? `${error.message}\n${USAGE}` : `anti-slop count: ${errorMessage(error)}`);
	process.exit(2);
}
