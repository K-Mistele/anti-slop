// Reads the JSON report of `ai-guard integrity --json` and drops the checks that block intentional test changes:
// deleted, skipped, or shrunken test files, weaker assertions, and snapshot updates. The checks that remain catch
// weakened guardrails: lint and TypeScript configs, Git hooks, suppressions, CI, coverage, and focused tests.
// ai-guard has no option to turn off a single check, so the report is filtered here.

export const DROPPED_AI_GUARD_CHECKS: ReadonlySet<string> = new Set([
	"ai-guard/integrity-test-file-deleted",
	"ai-guard/integrity-test-skipped",
	"ai-guard/integrity-test-count-reduced",
	"ai-guard/integrity-assertions-reduced",
	"ai-guard/integrity-assertion-loosened",
	"ai-guard/integrity-snapshot-update",
]);

export interface AiGuardFinding {
	readonly ruleId: string;
	readonly blocking: boolean;
	readonly high: boolean;
	readonly file: string;
	readonly line?: number;
	readonly message: string;
}

export interface AiGuardReport {
	readonly baseRef: string;
	readonly baseCommit?: string;
	readonly findings: ReadonlyArray<AiGuardFinding>;
	readonly dropped: ReadonlyArray<AiGuardFinding>;
}

const field = (record: object, key: string): unknown => (key in record ? Reflect.get(record, key) : undefined);

function parseFinding(value: unknown): AiGuardFinding {
	if (typeof value !== "object" || value === null) { throw new Error("ai-guard integrity reported a finding that is not an object"); }
	const ruleId = field(value, "ruleId");
	const file = field(value, "file");
	const message = field(value, "message");
	const line = field(value, "line");
	if (typeof ruleId !== "string" || typeof file !== "string" || typeof message !== "string") {
		throw new Error("ai-guard integrity reported a finding without ruleId, file, and message");
	}
	return {
		ruleId,
		blocking: field(value, "blocking") === true,
		high: field(value, "tier") === "high",
		file,
		...(typeof line === "number" ? { line } : {}),
		message,
	};
}

/** Parse `ai-guard integrity --json` output and split its findings into the kept and the dropped checks. */
export function parseAiGuardReport(stdout: string): AiGuardReport {
	const envelope: unknown = JSON.parse(stdout);
	if (typeof envelope !== "object" || envelope === null) { throw new Error("ai-guard integrity did not print a JSON object"); }
	const error = field(envelope, "error");
	if (error !== undefined && error !== null) { throw new Error(`ai-guard integrity failed: ${typeof error === "string" ? error : JSON.stringify(error)}`); }
	const findings = field(envelope, "findings");
	if (!Array.isArray(findings)) { throw new Error("ai-guard integrity did not report a findings list"); }
	const base = field(envelope, "base");
	const baseRef = typeof base === "object" && base !== null ? field(base, "ref") : undefined;
	const baseCommit = typeof base === "object" && base !== null ? field(base, "commit") : undefined;
	const all = findings.map(parseFinding);
	return {
		baseRef: typeof baseRef === "string" ? baseRef : "HEAD",
		...(typeof baseCommit === "string" ? { baseCommit } : {}),
		findings: all.filter((finding) => !DROPPED_AI_GUARD_CHECKS.has(finding.ruleId)),
		dropped: all.filter((finding) => DROPPED_AI_GUARD_CHECKS.has(finding.ruleId)),
	};
}

/** The lines `integrity` prints for an ai-guard report. */
export function formatAiGuardReport(report: AiGuardReport): ReadonlyArray<string> {
	const commit = report.baseCommit === undefined ? "" : ` (${report.baseCommit.slice(0, 12)})`;
	const lines = [`ai-guard integrity: compared with ${report.baseRef}${commit}`];
	if (report.findings.length === 0) { lines.push("  No weakened checks found."); }
	else { lines.push(`  ${report.findings.length} finding(s):`); }
	for (const finding of report.findings) {
		const location = finding.line === undefined ? finding.file : `${finding.file}:${finding.line}`;
		lines.push(`  ${finding.high ? "HIGH    " : "advisory"} ${location}  ${finding.ruleId}`, `      ${finding.message}`);
	}
	if (report.dropped.length > 0) {
		const checks = [...new Set(report.dropped.map((finding) => finding.ruleId.replace("ai-guard/integrity-", "")))];
		lines.push(`  Not checked: ${report.dropped.length} test-change finding(s) (${checks.join(", ")}).`);
	}
	return lines;
}

/** Whether a kept finding fails the branch; ai-guard marks high-confidence findings as blocking under `--enforce`. */
export const aiGuardFails = (report: AiGuardReport): boolean => report.findings.some((finding) => finding.blocking);
