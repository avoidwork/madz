/**
 * Session domain tool — dispatches on an `action` enum.
 * `search` retrieves or searches past conversations; `reflection` extracts
 * user messages from recent sessions.
 * @module tools/session
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { rejectFieldForAction } from "../common.js";
import { searchImpl } from "./search.js";
import { reflectionImpl } from "./reflection.js";
import { stateImpl } from "./state.js";

export { searchImpl } from "./search.js";
export { reflectionImpl } from "./reflection.js";
export { stateImpl } from "./state.js";

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the session domain tool.
 * @type {string[]}
 */
export const SESSION_ACTIONS = ["search", "reflection", "state"];

/**
 * Dispatch the `session` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: search, reflection, or state
 * @param {object} [options] - Runtime options
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function sessionImpl(input, options = {}) {
	const { action } = input;

	if (!action || !SESSION_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${SESSION_ACTIONS.join(", ")}`,
		};
	}

	switch (action) {
		case "search":
			return searchImpl(input, options);
		case "reflection":
			return reflectionImpl(input, {
				sessionsDir: options.sessionsDir || "memory/sessions/",
			});
		case "state":
			return stateImpl(input, options);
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
		threadId: z
			.string()
			.optional()
			.describe("Thread ID to read (state action); defaults to the current thread when omitted"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		const rejectField = rejectFieldForAction(data, ctx, action);
		rejectField("query", ["search"]);
		rejectField("conversationId", ["search"]);
		rejectField("limit", ["search"]);
		rejectField("ignorePatterns", ["reflection"]);
		rejectField("windowDays", ["reflection"]);
		rejectField("threadId", ["state"]);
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
		"Session domain tool. Dispatches on an `action` enum: `search` (retrieve, keyword-search, or browse past conversations by session file), `reflection` (read session files, filter by date window and ignore patterns, and extract user messages as structured data), and `state` (read a thread's persisted message history and effective context window from the checkpointer; omitting `threadId` reads the current thread, and the result includes both the `messages` history and the `effectiveMessages` window the model sees, each reduced to compact objects with role, content, tool calls, and id).",
	schema: sessionSchema,
});
