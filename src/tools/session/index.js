/**
 * Session domain tool — dispatches on an `action` enum.
 * `search` retrieves or searches past conversations; `reflection` extracts
 * user messages from recent sessions.
 * @module tools/session
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { searchImpl } from "./search.js";
import { reflectionImpl } from "./reflection.js";

export { searchImpl } from "./search.js";
export { reflectionImpl } from "./reflection.js";

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the session domain tool.
 * @type {string[]}
 */
export const SESSION_ACTIONS = ["search", "reflection"];

/**
 * Dispatch the `session` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: search or reflection
 * @param {object} [options] - Runtime options
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function sessionImpl(input, options = {}) {
	const { action, ...actionInput } = input;

	if (!action || !SESSION_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${SESSION_ACTIONS.join(", ")}`,
		};
	}

	switch (action) {
		case "search":
			return searchImpl(actionInput, options);
		case "reflection":
			return reflectionImpl(actionInput, {
				sessionsDir: options.sessionsDir || "memory/sessions/",
			});
		default:
			return { ok: false, error: `Invalid action: ${action}` };
	}
}

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

/**
 * Schema for the session domain tool.
 *
 * A single flat object with an `action` enum so the serialized JSON schema is
 * a plain object rather than a top-level `oneOf`. Per-action field validity is
 * enforced in `superRefine` against the action's own requirements.
 */
export const sessionSchema = z
	.object({
		action: z.enum(SESSION_ACTIONS).describe("The session operation to perform"),
		query: z.string().optional().describe("Search query (search action)"),
		conversationId: z.string().optional().describe("Conversation ID (search action)"),
		limit: z.number().optional().describe("Maximum search results (search action)"),
		ignorePatterns: z.array(z.string()).optional().describe("Exclusion patterns (reflection)"),
		windowDays: z.number().optional().describe("Days to look back (reflection action)"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		// Reject fields that only apply to a different action.
		const rejectField = (field, allowedActions) => {
			if (data[field] !== undefined && !allowedActions.includes(action)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [field],
					message: `'${field}' is only valid for the '${allowedActions.join("' or '")}' action`,
				});
			}
		};
		rejectField("query", ["search"]);
		rejectField("conversationId", ["search"]);
		rejectField("limit", ["search"]);
		rejectField("ignorePatterns", ["reflection"]);
		rejectField("windowDays", ["reflection"]);
	});

// ---------------------------------------------------------------------------
// LangChain Tool instance
// ---------------------------------------------------------------------------

/**
 * LangChain Tool instance for the session domain.
 */
export const session = tool(sessionImpl, {
	name: "session",
	description:
		"Session domain tool. Dispatches on an `action` enum: `search` (retrieve, keyword-search, or browse past conversations) and `reflection` (read session files, filter by date window and ignore patterns, and extract user messages as structured data).",
	schema: sessionSchema,
});
