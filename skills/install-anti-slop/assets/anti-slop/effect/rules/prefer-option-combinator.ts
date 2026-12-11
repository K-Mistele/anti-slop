import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import { effectImport } from "../../shared/effect-import.ts";
import { isFunction, keyName, resolveIdentifier, unwrapExpression } from "../shared/effect-modules.ts";

function effectMember(source: SourceCode, node: ESTree.Expression, module: string, name: string): boolean {
	const expr = unwrapExpression(node);
	if (expr.type === "Identifier") {
		const imported = effectImport(source, expr);
		return imported === `${module}.${name}` || (module === "Function" && imported === name);
	}
	return expr.type === "MemberExpression" && !expr.computed && keyName(expr.property) === name &&
		effectImport(source, expr.object) === module;
}

interface Branch {
	readonly param: string | null;
	readonly value: ESTree.Expression;
}

function branch(handler: ESTree.Expression): Branch | null {
	const fn = unwrapExpression(handler);
	if (!isFunction(fn) || fn.async || fn.generator || fn.body === null) { return null; }
	const [param] = fn.params;
	if (fn.params.length > 1 || (param !== undefined && param.type !== "Identifier")) { return null; }
	let value: ESTree.Expression;
	if (fn.body.type === "BlockStatement") {
		const [statement] = fn.body.body;
		if (fn.body.body.length !== 1 || statement?.type !== "ReturnStatement" || statement.argument === null) { return null; }
		value = statement.argument;
	} else {
		value = fn.body;
	}
	return { param: param?.name ?? null, value: unwrapExpression(value) };
}

function handlers(call: ESTree.CallExpression) {
	if (call.arguments.length !== 1 && call.arguments.length !== 2) { return null; }
	const last = call.arguments.at(-1);
	if (last === undefined || last.type === "SpreadElement") { return null; }
	const object = unwrapExpression(last);
	if (object.type !== "ObjectExpression" || object.properties.length !== 2) { return null; }
	let onNone: ESTree.Expression | null = null;
	let onSome: ESTree.Expression | null = null;
	for (const prop of object.properties) {
		if (prop.type !== "Property" || prop.computed || prop.kind !== "init") { return null; }
		const key = keyName(prop.key);
		if (key === "onNone") { onNone = prop.value; }
		if (key === "onSome") { onSome = prop.value; }
	}
	return onNone !== null && onSome !== null ? { onNone, onSome } : null;
}

function projection(value: ESTree.Expression, param: string | null): boolean {
	let current = value;
	while (current.type === "MemberExpression" && !current.computed) {
		current = unwrapExpression(current.object);
	}
	return current.type === "Identifier" && current.name === param;
}

function isUndefined(source: SourceCode, node: ESTree.Expression): boolean {
	return node.type === "Identifier" && node.name === "undefined" &&
		(resolveIdentifier(source, node)?.defs.length ?? 0) === 0;
}

function isIdentity(source: SourceCode, handler: ESTree.Expression, some: Branch | null): boolean {
	return effectMember(source, handler, "Function", "identity") ||
		(some?.value.type === "Identifier" && some.value.name === some.param);
}

function classify(source: SourceCode, onNone: ESTree.Expression, onSome: ESTree.Expression) {
	const none = branch(onNone)?.value;
	if (none === undefined) { return null; }
	const some = branch(onSome);
	const identity = isIdentity(source, onSome, some);
	const projected = some !== null && projection(some.value, some.param);
	if (none.type === "Literal" && none.value === null) {
		if (identity) { return "getOrNull"; }
		return projected ? "mapGetOrNull" : null;
	}
	if (isUndefined(source, none)) {
		if (identity) { return "getOrUndefined"; }
		return projected ? "mapGetOrUndefined" : null;
	}
	if (identity) { return "getOrElse"; }
	if (some === null) { return null; }
	return classifyPair(source, none, some);
}

function classifyPair(source: SourceCode, none: ESTree.Expression, some: Branch) {
	const { value, param } = some;
	if (none.type === "Literal" && value.type === "Literal") {
		if (none.value === false && value.value === true) { return "isSome"; }
		if (none.value === true && value.value === false) { return "isNone"; }
	}
	if (none.type === "ArrayExpression" && none.elements.length === 0) {
		return classifyArray(value, param);
	}
	if (
		none.type === "CallExpression" && effectMember(source, none.callee, "Option", "none") &&
		value.type === "CallExpression" && effectMember(source, value.callee, "Option", "some")
	) { return "map"; }
	return null;
}

function classifyArray(value: ESTree.Expression, param: string | null) {
	if (value.type !== "ArrayExpression" || value.elements.length !== 1) { return null; }
	const [item] = value.elements;
	if (item === null || item === undefined || item.type === "SpreadElement") { return null; }
	const element = unwrapExpression(item);
	if (element.type === "Identifier" && element.name === param) { return "toArray"; }
	return projection(element, param) ? "mapToArray" : null;
}

/** Reject `Option.match` calls that hand-roll a built-in Effect `Option` combinator. */
export const preferOptionCombinatorRule = defineRule({
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Use built-in Effect Option combinators (getOrNull, getOrUndefined, getOrElse, toArray, isSome, isNone, map) instead of hand-rolling them with Option.match.",
		},
		messages: {
			getOrNull: "Use `Option.getOrNull` instead of `Option.match` returning `null` on `None`.",
			mapGetOrNull:
				"Use `Option.map` followed by `Option.getOrNull` instead of `Option.match` returning `null` on `None`.",
			getOrUndefined:
				"Use `Option.getOrUndefined` instead of `Option.match` returning `undefined` on `None`.",
			mapGetOrUndefined:
				"Use `Option.map` followed by `Option.getOrUndefined` instead of `Option.match` returning `undefined` on `None`.",
			toArray:
				"Use `Option.toArray` (or `Array.getSomes` when flattening an array) instead of `Option.match` returning `[]` and `[value]`.",
			mapToArray:
				"Use `Option.map` followed by `Option.toArray` instead of `Option.match` returning `[]` and `[transformed]`.",
			isSome:
				"Use `Option.isSome` instead of `Option.match` returning `false` on `None` and `true` on `Some`.",
			isNone:
				"Use `Option.isNone` instead of `Option.match` returning `true` on `None` and `false` on `Some`.",
			map: "Use `Option.map` instead of `Option.match` re-wrapping `Option.none()` and `Option.some(...)`.",
			getOrElse:
				"Use `Option.getOrElse` instead of `Option.match` whose `onSome` branch returns the value unchanged.",
		},
	},
	createOnce(context) {
		return {
			CallExpression(node) {
				if (!effectMember(context.sourceCode, node.callee, "Option", "match")) { return; }
				const pair = handlers(node);
				if (pair === null) { return; }
				const messageId = classify(context.sourceCode, pair.onNone, pair.onSome);
				if (messageId !== null) { context.report({ node, messageId }); }
			},
		};
	},
});
