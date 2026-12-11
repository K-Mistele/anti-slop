import { RuleTester } from "oxlint/plugins-dev";

import { noMutatingPredicateRule } from "./no-mutating-predicate.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

tester.run("no-mutating-predicate", noMutatingPredicateRule, {
	valid: [
		"function test(Set) { const cache = new Set(); return xs.filter(x => cache.add(x)); }",
		"const values = []; items.filter(x => { const values = []; values.push(x); return values.length === 1; });",
		'import * as O from "effect/Option"; O.some(() => { cancelled = true; });',
		'import { Option as O } from "effect"; O.some(() => count++);',
		'import { Effect } from "effect"; Effect.partition(tasks, task => { count++; return task; });',
		'import { Array as A, HashSet } from "effect"; items.filter(x => HashSet.has(HashSet.add(seen, x), x) && A.reverse(xs).length > 0);',
		"items.filter(x => { const later = () => count++; return x.ok; });",
		"items.filter(check, () => count++);",
		"items.filter(x => { x = normalize(x); return x.ok; });",
		"items.filter(x => { const seen = new Set(); seen.add(x); return true; });",
		"items.filter((item) => item.active);",
		"items.some((item) => seen.has(item.id));",
		"Array.filter(items, (item) => allowed.get(item.id) === true);",
		"Option.filter(maybeUser, (user) => user.age >= 18);",
		"items.filter((item) => { const local = new Set<string>(); local.add(item.id); return local.has(item.id); });",
		"items.filter((item) => { let score = 0; score += item.weight; return score > 10; });",
		"items.filter((item) => [...item.tags].sort()[0] === 'a');",
		"items.forEach((item) => { seen.add(item.id); });",
		"items.map((item) => { count += 1; return item.id; });",
		"db.users.find({ where: { id } });",
	],
	invalid: [
		{
			code: 'import * as Arr from "effect/Array"; let n = 0; Arr.findFirst(items, x => { n++; return x.ok; });',
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "const seen = new Set<string>(); items.filter((item) => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "let count = 0; items.some((item) => { count++; return item.ready; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "let total = 0; items.every((item) => { total += item.size; return total <= 100; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: 'import { Array } from "effect"; const rejected: string[] = []; Array.filter(items, (item) => { if (!item.ok) { rejected.push(item.id); return false; } return true; });',
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "const seen = new Map<string, number>(); pipe(items, Array.filter((item) => { seen.set(item.id, 1); return true; }));",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "const state = { checked: false }; items.find((item) => { state.checked = true; return item.active; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "items.find((item) => { item.visited = true; return item.active; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "const cache: Record<string, number> = {}; items.filter((key) => { delete cache[key]; return true; });",
			errors: [{ messageId: "mutation" }],
		},
		{
			code: 'import * as O from "effect/Option"; const seen = new Set(); O.filter(maybeItem, (item) => { seen.add(item.id); return item.ok; });',
			errors: [{ messageId: "mutation" }],
		},
		{
			code: "items.filter(function (item) { this.count += 1; return item.ok; });",
			errors: [{ messageId: "mutation" }],
		},
	],
});
