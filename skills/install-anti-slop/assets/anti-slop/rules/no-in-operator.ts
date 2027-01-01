import { defineRule } from "@oxlint/plugins";

/** Disallow `in` checks that probe unparsed values for keys instead of decoding them. */
export const noInOperatorRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Disallow `key in value` checks, including private brand checks and type guards; external values must be decoded into meaningful types at their I/O boundary.",
		},
		messages: {
			inOperator:
				"An `in` check probes a representation for a key without establishing its contract. Parse input at its I/O boundary, then read the typed value; for a union of your own types, branch on a discriminant field.",
		},
		schema: [],
	},
	createOnce(context) {
		return {
			BinaryExpression(node) {
				if (node.operator === "in") {
					context.report({ node, messageId: "inOperator" });
				}
			},
		};
	},
});
