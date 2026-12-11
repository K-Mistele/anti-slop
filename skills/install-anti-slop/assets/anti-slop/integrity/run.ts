#!/usr/bin/env node
// Fails a branch that weakens its own checks. Runs `ai-guard integrity --enforce` (eslint-plugin-ai-guard: focused
// tests, suppressions, downgraded ESLint, TypeScript, coverage, and CI settings, and bypassed Git hooks), minus its
// checks on deleted, skipped, or shrunken tests and snapshot updates (see ai-guard.ts), and anti-slop's checks for
// what ai-guard does not read: oxlint and eslint disable comments without a reason, and oxlint config
// changes that lower or remove rules, add ignore patterns, or drop JS plugins. Both compare the working tree,
// untracked files included, with the merge base of HEAD and the default branch. Neither uses the network.
//
// Usage: node integrity/run.ts [--base <ref>]   (or ANTI_SLOP_BASE=<ref>)
//
// Exit codes: 0 nothing weakened, 1 a check was weakened, 2 the comparison could not run.

// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console, no-console, effecttsgo/process-env -- a standalone CLI outside any Effect runtime, so Effect's platform services and logger do not apply

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { errorMessage } from "../shared/error-message.ts";
import { aiGuardFails, formatAiGuardReport, parseAiGuardReport } from "./ai-guard.ts";
import { checkIntegrity, type IntegrityFinding } from "./checks.ts";

const USAGE = "usage: node integrity/run.ts [--base <ref>]";

/** The ai-guard CLI from the repository's dependencies, else from the ones next to this script. */
function aiGuardCli(root: string): string {
	for (const from of [join(root, "package.json"), import.meta.filename]) {
		try {
			return join(dirname(createRequire(from).resolve("eslint-plugin-ai-guard")), "cli", "index.js");
		} catch {
			continue;
		}
	}
	throw new Error("eslint-plugin-ai-guard is not installed; add it as a development dependency.");
}

function format(finding: IntegrityFinding): string {
	const location = finding.line === undefined ? finding.file : `${finding.file}:${finding.line}`;
	return `  ${location}  ${finding.check}\n      ${finding.message}`;
}

function parseBase(args: ReadonlyArray<string>): string | undefined {
	if (args.length === 0) { return process.env.ANTI_SLOP_BASE || undefined; }
	if (args.length === 2 && args[0] === "--base" && args[1] !== undefined) { return args[1]; }
	throw new Error(USAGE);
}

function run(args: ReadonlyArray<string>): number {
	const base = parseBase(args);
	const result = checkIntegrity({ cwd: process.cwd(), ...(base === undefined ? {} : { base }) });
	const root = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout.trim();

	// Without a base branch, ai-guard's own default (HEAD) matches what the anti-slop checks compare against.
	const baseArgs = result.baseCommit === undefined || result.baseLabel === "HEAD" ? [] : ["--base", result.baseCommit];
	// Under GitHub Actions ai-guard also writes annotations and a step summary for every finding, the dropped ones
	// included, so it runs without GITHUB_ACTIONS and this script prints what is kept.
	const { GITHUB_ACTIONS: _githubActions, ...env } = process.env;
	const aiGuard = spawnSync(process.execPath, [aiGuardCli(root), "integrity", "--enforce", "--json", ...baseArgs], {
		cwd: root,
		encoding: "utf8",
		env,
		maxBuffer: 64 * 1024 * 1024,
		stdio: ["ignore", "pipe", "inherit"],
	});
	if (aiGuard.error !== undefined) { throw aiGuard.error; }
	if ((aiGuard.status ?? 2) >= 2) { throw new Error(`ai-guard integrity exited with ${aiGuard.status ?? aiGuard.signal}`); }
	const aiGuardReport = parseAiGuardReport(aiGuard.stdout);
	console.log(formatAiGuardReport({ ...aiGuardReport, baseRef: result.baseLabel }).join("\n"));

	const commit = result.baseCommit === undefined ? "" : ` (${result.baseCommit.slice(0, 12)})`;
	console.log(`anti-slop integrity: compared with ${result.baseLabel}${commit}`);
	if (result.findings.length === 0) { console.log("  No weakened lint settings found."); }
	else { console.log([`  ${result.findings.length} finding(s):`, ...result.findings.map(format)].join("\n")); }

	return aiGuardFails(aiGuardReport) || result.findings.length > 0 ? 1 : 0;
}

try {
	process.exit(run(process.argv.slice(2)));
} catch (error) {
	console.error(`anti-slop integrity: ${errorMessage(error)}`);
	process.exit(2);
}
