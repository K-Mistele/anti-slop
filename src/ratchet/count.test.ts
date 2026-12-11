// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console, no-console, effecttsgo/prefer-schema-over-json -- tests a standalone CLI with Node built-ins, real oxlint runs, and its JSON report
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const countScript = fileURLToPath(new URL("./count.ts", import.meta.url));
const plugin = fileURLToPath(new URL("../index.ts", import.meta.url));
const oxlint = fileURLToPath(new URL("../../node_modules/oxlint/bin/oxlint", import.meta.url));

const count = (report: string, ...args: string[]) => {
	const result = spawnSync(process.execPath, [countScript, ...args], { input: report, encoding: "utf8" });
	return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
};

const project = mkdtempSync(join(tmpdir(), "anti-slop-ratchet-"));
const write = (path: string, text: string): void => {
	mkdirSync(join(project, path, ".."), { recursive: true });
	writeFileSync(join(project, path), text);
};
const lint = (...args: string[]) =>
	spawnSync(process.execPath, [oxlint, ...args], { cwd: project, encoding: "utf8", env: { ...process.env, ANTI_SLOP_MODE: "all" } });

try {
	const offender = "export const isDate = (value: object): boolean => value instanceof Date;\n";
	write("src/billing/a.ts", offender);
	write("src/billing/b.ts", offender);
	write("src/users/a.ts", offender);
	write("src/legacy/a.ts", `${offender}export const isMap = (value: object): boolean => value instanceof Map;\n`);
	write("main.ts", offender);
	// The committed config: the rule is on for src/billing only.
	write(
		"oxlint.config.ts",
		`export default {
  jsPlugins: [{ name: "anti-slop", specifier: ${JSON.stringify(plugin)} }],
  rules: { "anti-slop/no-reflect-get": "error" },
  overrides: [{ files: ["src/billing/**"], rules: { "anti-slop/no-instanceof": "error" } }],
};
`,
	);
	// The temporary config the gardening loop uses: the committed config with the rule on everywhere.
	// Plain objects stand in for `defineConfig`, which returns its argument, because this scratch
	// project cannot resolve the `oxlint` package.
	write(
		"oxlint.ratchet.config.ts",
		`import base from "./oxlint.config.ts";

export default {
  ...base,
  rules: { ...base.rules, "anti-slop/no-instanceof": "error" },
};
`,
	);

	const committed = lint("--format", "json");
	assert.equal(committed.status, 1, committed.stderr);
	assert.equal(count(committed.stdout, "--rule", "anti-slop/no-instanceof").stdout, "anti-slop(no-instanceof): 2 finding(s) in 1 area(s)\n     2  src/billing");

	const everywhere = lint("-c", "oxlint.ratchet.config.ts", "--format", "json");
	assert.equal(everywhere.status, 1, everywhere.stderr);
	const report = everywhere.stdout;

	assert.deepEqual(count(report, "--rule", "anti-slop/no-instanceof"), {
		status: 0,
		stdout: [
			"anti-slop(no-instanceof): 6 finding(s) in 4 area(s)",
			"     2  src/billing",
			"     2  src/legacy",
			"     1  main.ts",
			"     1  src/users",
		].join("\n"),
		stderr: "",
	});
	assert.equal(
		count(report, "--rule", "anti-slop(no-instanceof)", "--json").stdout,
		JSON.stringify({ total: 6, rules: { "anti-slop(no-instanceof)": { total: 6, areas: { "src/billing": 2, "src/legacy": 2, "main.ts": 1, "src/users": 1 } } } }),
	);
	assert.equal(count(report, "--depth", "1", "--json").stdout, JSON.stringify({ total: 6, rules: { "anti-slop(no-instanceof)": { total: 6, areas: { src: 5, "main.ts": 1 } } } }));
	assert.equal(count(report, "--area", "src/legacy", "--list", "1").stdout, "src/legacy/a.ts:1:51 anti-slop(no-instanceof)");
	assert.equal(count(report, "--area", "./src/legacy/", "--list", "5").stdout.split("\n").length, 2);
	assert.equal(count(report, "--area", "src/leg", "--list", "5").stdout, "");
	assert.equal(count(report, "--rule", "anti-slop/no-reflect-get").stdout, "0 findings for anti-slop(no-reflect-get).");

	const notJson = count("not json");
	assert.equal(notJson.status, 2);
	assert.match(notJson.stderr, /pipe in `oxlint --format json`/);
	const badFlag = count(report, "--depth", "0");
	assert.equal(badFlag.status, 2);
	assert.match(badFlag.stderr, /--depth needs a positive integer\nusage:/);
	console.log("ok - count.ts counts and lists real oxlint findings by area and rule");
} finally {
	rmSync(project, { recursive: true, force: true });
}
