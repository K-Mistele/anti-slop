import { RuleTester } from "oxlint/plugins-dev";

import { preferOptionCombinatorRule } from "./prefer-option-combinator.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "tsx" } } });

tester.run("prefer-option-combinator", preferOptionCombinatorRule, {
	valid: [
		'import { Option } from "effect"; function f(undefined) { return Option.match(x, { onNone: () => undefined, onSome: x => x.name }); }',
		'import { Option } from "effect"; Option.match(x, { onNone: () => null, onSome: x => audit(x) });',
		'import { match } from "other/Option"; match(x, { onNone: () => null, onSome: x => x });',
		'import { Option } from "effect"; function f(Option) { return Option.match(x, { onNone: () => null, onSome: x => x }); }',
		'import { Option } from "effect"; const identity = x => x + 1; Option.match(x, { onNone: () => null, onSome: identity });',
		'import { Option } from "effect"; Option.match(x, { onNone: () => null, onSome: (x = log()) => x });',
		'import { Option } from "effect"; Option.match(x, { onNone: () => void log(), onSome: x => x.id });',
		'import { Option } from "effect"; Option.match(x, { onNone: () => null, onSome: async x => x });',
		'import { Option } from "effect"; Option.match(x, { onNone: () => null, onSome: x => x, ...custom });',
		'import { Option } from "effect"; Option.match(x, { get onNone() { return null; }, onSome: x => x });',
		'import { Option } from "effect"; Option.getOrNull(maybeUser);',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => "guest", onSome: (u) => u.name });',
		'import { Effect, Option } from "effect"; Option.match(maybeUser, { onNone: () => Effect.fail(new NotFound()), onSome: Effect.succeed });',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => [], onSome: (u) => u.roles });',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => null, onSome: (u) => u.active ? u.name : null });',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => null, onSome: (u) => <Badge user={u} /> });',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => { logMissing(); return null; }, onSome: (u) => u.name });',
		'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => null, onSome: (u) => { track(u); return u.name; } });',
		'Option.match(maybeUser, { onNone: () => null, onSome: (u) => u });',
	],
	invalid: [
		{
			code: 'import { match as fold } from "effect/Option"; fold(x, { onNone: () => null, onSome: x => x });',
			errors: [{ messageId: "getOrNull" }],
		},
		{
			code: 'import { Option as O } from "effect"; O.match({ onSome: function(x) { return x; }, onNone: () => null });',
			errors: [{ messageId: "getOrNull" }],
		},
		{
			code: 'import { Option, identity as id } from "effect"; Option.match(x, { onSome: id, onNone: () => undefined });',
			errors: [{ messageId: "getOrUndefined" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeFlag, { onNone: () => false, onSome: (b) => b });',
			errors: [{ messageId: "getOrElse" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => null, onSome: (u) => u });',
			errors: [{ messageId: "getOrNull" }],
		},
		{
			code: 'import * as Option from "effect/Option"; import { Function } from "effect"; Option.match({ onNone: () => null, onSome: Function.identity });',
			errors: [{ messageId: "getOrNull" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(upload.quota, { onNone: () => null, onSome: (quota) => quota.name });',
			errors: [{ messageId: "mapGetOrNull" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => undefined, onSome: (u) => u });',
			errors: [{ messageId: "getOrUndefined" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => undefined, onSome: (u) => u.id });',
			errors: [{ messageId: "mapGetOrUndefined" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeChange, { onNone: () => [], onSome: (change) => [change] });',
			errors: [{ messageId: "toArray" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeChange, { onNone: () => [], onSome: (change) => [change.id] });',
			errors: [{ messageId: "mapToArray" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => false, onSome: () => true });',
			errors: [{ messageId: "isSome" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => true, onSome: () => false });',
			errors: [{ messageId: "isNone" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeUser, { onNone: () => Option.none(), onSome: (u) => Option.some(u.name) });',
			errors: [{ messageId: "map" }],
		},
		{
			code: 'import { Option } from "effect"; Option.match(maybeName, { onNone: () => "anonymous", onSome: (name) => name });',
			errors: [{ messageId: "getOrElse" }],
		},
	],
});
