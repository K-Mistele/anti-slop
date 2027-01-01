import { RuleTester } from "oxlint/plugins-dev";

import { noInOperatorRule } from "./no-in-operator.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "inOperator" };

tester.run("anti-slop/no-in-operator", noInOperatorRule, {
	valid: [
		"for (const key in record) use(key);",
		"type Keys = { [K in Names]: string };",
		"const value = input.kind;",
	],
	invalid: [
		{ code: 'if ("type" in input) use(input.type);', errors: [error] },
		{ code: "const has = key in record;", errors: [error] },
		{ code: 'const ok = typeof input === "object" && input !== null && "id" in input;', errors: [error] },
		{ code: "class A { #brand = 1; static is(value: object) { return #brand in value; } }", errors: [error] },
		{
			code: 'function isEvent(value: object): value is Event { return "type" in value; }',
			errors: [error],
		},
		{
			code: 'function assertEvent(value: object): asserts value is Event { if (!("type" in value)) throw new Error(); }',
			errors: [error],
		},
		{ code: 'const both = "a" in x && "b" in x;', errors: [error, error] },
	],
});
