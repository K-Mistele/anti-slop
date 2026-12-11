import type { ESTree, SourceCode } from "@oxlint/plugins";

import { resolveVariable } from "./scope.ts";

/** Canonical name of a value imported from Effect, including aliases and namespace imports. */
export function effectImport(source: SourceCode, node: ESTree.Node): string | null {
	if (node.type !== "Identifier") { return null; }
	const def = resolveVariable(source, node)?.defs[0];
	if (def?.type !== "ImportBinding" || def.parent?.type !== "ImportDeclaration" || def.parent.importKind === "type") {
		return null;
	}
	const path = def.parent.source.value;
	const specifier = def.node;
	if (path !== "effect" && !path.startsWith("effect/")) { return null; }
	if (specifier.type === "ImportNamespaceSpecifier") { return path.slice("effect/".length); }
	if (specifier.type !== "ImportSpecifier" || specifier.importKind === "type") { return null; }
	const name = specifier.imported.type === "Identifier" ? specifier.imported.name : specifier.imported.value;
	return path === "effect" ? name : `${path.slice("effect/".length)}.${name}`;
}
