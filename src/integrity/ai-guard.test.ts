// oxlint-disable effecttsgo/global-console, no-console -- a test script for a standalone CLI outside any Effect runtime
import assert from "node:assert/strict";

import { aiGuardFails, DROPPED_AI_GUARD_CHECKS, formatAiGuardReport, parseAiGuardReport } from "./ai-guard.ts";

const finding = (ruleId: string, tier: "high" | "advisory", line?: number) => ({
	ruleId: `ai-guard/integrity-${ruleId}`,
	tier,
	blocking: tier === "high",
	category: "tests",
	file: "src/a.test.ts",
	...(line === undefined ? {} : { line }),
	message: `${ruleId} message`,
	fingerprint: "55f710fe9b106fd03c0083a252689187",
});

const envelope = (findings: ReadonlyArray<object>, extra: object = {}): string =>
	JSON.stringify({ mode: "enforce", base: { ref: "main", commit: "ca6373607866db313ad0ed31f418ddeee7f60c42", head: "working-tree" }, findings, errors: [], ...extra });

// Every test-change check is dropped, high-confidence ones included, and nothing else is.
const dropped = ["test-file-deleted", "test-skipped", "test-count-reduced", "assertions-reduced", "assertion-loosened", "snapshot-update"];
const kept = ["test-focused", "ci-check-weakened", "coverage-weakened", "verification-script-weakened", "test-config-weakened", "unsafe-type-escape", "acceptance-added", "eslint-config-weakened", "tsconfig-weakened", "git-hook-bypass", "lint-suppression", "ts-suppression"];
assert.deepEqual([...DROPPED_AI_GUARD_CHECKS].sort(), dropped.map((id) => `ai-guard/integrity-${id}`).sort());

const all = parseAiGuardReport(envelope([...dropped, ...kept].map((id) => finding(id, "high", 3))));
assert.deepEqual(all.dropped.map((f) => f.ruleId), dropped.map((id) => `ai-guard/integrity-${id}`));
assert.deepEqual(all.findings.map((f) => f.ruleId), kept.map((id) => `ai-guard/integrity-${id}`));
assert.equal(all.baseRef, "main");
assert.equal(all.baseCommit, "ca6373607866db313ad0ed31f418ddeee7f60c42");

// Dropped high-confidence findings do not fail the branch; advisory findings that remain do not either.
const onlyTests = parseAiGuardReport(envelope([finding("test-file-deleted", "high"), finding("test-skipped", "high", 2), finding("lint-suppression", "advisory", 1)]));
assert.equal(aiGuardFails(onlyTests), false);
assert.deepEqual(formatAiGuardReport(onlyTests), [
	"ai-guard integrity: compared with main (ca6373607866)",
	"  1 finding(s):",
	"  advisory src/a.test.ts:1  ai-guard/integrity-lint-suppression",
	"      lint-suppression message",
	"  Not checked: 2 test-change finding(s) (test-file-deleted, test-skipped).",
]);

const focused = parseAiGuardReport(envelope([finding("test-focused", "high", 2)]));
assert.equal(aiGuardFails(focused), true);
assert.deepEqual(formatAiGuardReport(focused).slice(1, 3), ["  1 finding(s):", "  HIGH     src/a.test.ts:2  ai-guard/integrity-test-focused"]);

assert.deepEqual(formatAiGuardReport(parseAiGuardReport(envelope([]))), ["ai-guard integrity: compared with main (ca6373607866)", "  No weakened checks found."]);

// A failed comparison or unexpected output is an error, never a pass.
assert.throws(() => parseAiGuardReport(envelope([], { error: "not a git repository" })), /ai-guard integrity failed: not a git repository/);
assert.throws(() => parseAiGuardReport("No weakened checks found."), SyntaxError);
assert.throws(() => parseAiGuardReport(JSON.stringify({ base: {} })), /findings list/);
assert.throws(() => parseAiGuardReport(envelope([{ ruleId: "ai-guard/integrity-test-focused" }])), /without ruleId, file, and message/);

console.log("ok - ai-guard integrity report filtering");
