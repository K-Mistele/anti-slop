import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import {
	arrayMethodTarget,
	isKnownArrayExpression,
	resolveArrayBinding,
	unwrapArrayExpression,
} from "../shared/array-method.ts";
import { effectImport } from "../shared/effect-import.ts";

const predicates = new Set([
	"dropWhile", "every", "filter", "find", "findFirst", "findFirstIndex", "findIndex",
	"findLast", "findLastIndex", "partition", "some", "takeWhile",
]);
const arrayWrites = new Set([
	"copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift",
]);
const collectionWrites = new Set(["add", "clear", "delete", "set"]);

const collections = new Set(["Array", "Chunk", "Iterable", "Record", "HashMap", "HashSet"]);

// Native methods take a predicate first and an optional thisArg second. Effect collections
// also accept data first. Other modules use the same names for unrelated APIs (Option.some).
function isPredicate(source: SourceCode, fn: ESTree.Node, call: ESTree.CallExpression): boolean {
	const target = arrayMethodTarget(call.callee);
	if (target === null || !predicates.has(target.name)) { return false; }
	const module = effectImport(source, target.object);
	if (module === null) { return call.arguments[0] === fn; }
	if (!collections.has(module) && !(module === "Option" && target.name === "filter")) { return false; }
	return call.arguments.at(-1) === fn;
}

function enclosingPredicate(source: SourceCode, node: ESTree.Node): ESTree.Node | null {
	let parent: ESTree.Node | null = node.parent;
	while (parent !== null) {
		if (parent.type === "FunctionDeclaration" || parent.type === "ClassBody") { return null; }
		if (parent.type === "ArrowFunctionExpression" || parent.type === "FunctionExpression") {
			const call = parent.parent;
			if (call.type !== "CallExpression") { return null; }
			return isPredicate(source, parent, call) ? parent : null;
		}
		parent = parent.parent;
	}
	return null;
}

// A parameter binding is local, but its properties belong to the caller.
function writesOutside(source: SourceCode, target: ESTree.Node, callback: ESTree.Node, method: boolean): boolean {
	let root = unwrapArrayExpression(target);
	const member = method || root.type === "MemberExpression";
	while (root.type === "MemberExpression") { root = unwrapArrayExpression(root.object); }
	if (root.type === "ThisExpression") { return true; }
	if (root.type !== "Identifier") { return false; }
	const binding = resolveArrayBinding(source, root);
	if (binding === null) { return true; }
	return !binding.defs.some((def) =>
		(!member || def.type !== "Parameter") &&
		def.node.range[0] >= callback.range[0] && def.node.range[1] <= callback.range[1],
	);
}

// Names alone are ambiguous: e.g. HashSet.add and Array.reverse in Effect are pure.
function isMutableCollection(source: SourceCode, object: ESTree.Node): boolean {
	const binding = resolveArrayBinding(source, object);
	if (binding === null || binding.references.some((ref) => ref.isWrite() && !ref.init)) { return false; }
	const def = binding.defs[0];
	if (def?.type !== "Variable" || def.node.type !== "VariableDeclarator" || def.node.id.type !== "Identifier") { return false; }
	const init = def.node.init;
	return init?.type === "NewExpression" && init.callee.type === "Identifier" &&
		/^(?:Weak)?(?:Map|Set)$/u.test(init.callee.name) &&
		(resolveArrayBinding(source, init.callee)?.defs.length ?? 0) === 0;
}

export const noMutatingPredicateRule = defineRule({
	meta: {
		type: "problem",
		docs: { description: "Disallow writes to captured state and input objects in inline predicates." },
		messages: {
			mutation: "Predicate evaluation can stop early. Compute collections or counts before testing them.",
		},
	},
	createOnce(context) {
		function check(node: ESTree.Node, target: ESTree.Node, method = false): void {
			const callback = enclosingPredicate(context.sourceCode, node);
			if (callback !== null && writesOutside(context.sourceCode, target, callback, method)) {
				context.report({ node, messageId: "mutation" });
			}
		}

		return {
			AssignmentExpression(node) { check(node, node.left); },
			UpdateExpression(node) { check(node, node.argument); },
			UnaryExpression(node) {
				if (node.operator === "delete") { check(node, node.argument); }
			},
			CallExpression(node) {
				const target = arrayMethodTarget(node.callee);
				if (target === null) { return; }
				const { name, object } = target;
				if (
					(arrayWrites.has(name) && isKnownArrayExpression(context.sourceCode, object)) ||
					(collectionWrites.has(name) && isMutableCollection(context.sourceCode, object))
				) { check(node, object, true); }
			},
		};
	},
});
