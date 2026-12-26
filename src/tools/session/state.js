/**
 * Session state action — reads the current thread's persisted message history
 * and effective context window from the checkpointer, so the agent can recall
 * its own prior actions as a lookup instead of re-deriving them from present
 * state.
 * @module tools/session/state
 */

import { getEffectiveMessages } from "../../agent/effectiveMessages.js";

/**
 * Read the persisted state for a thread from the checkpointer.
 *
 * The full, uncompacted history is `values.messages`; the effective context
 * window (what the model actually sees) is `getEffectiveMessages(values)`.
 * When no persisted state exists for the thread, an empty result is returned
 * so the agent can distinguish "no history" from a tool failure.
 * @param {object} input - Tool input
 * @param {string} [input.threadId] - Thread ID to read (defaults to current thread)
 * @param {object} [options] - Runtime options
 * @param {object} [options.checkpointer] - LangGraph checkpointer instance
 * @param {string} [options.threadId] - Current thread ID from the runnable config
 * @returns {Promise<{ ok: boolean, threadId?: string, messages?: Array, effectiveMessages?: Array, error?: string }>}
 *   Structured result with the full history and effective window
 */
export async function stateImpl(input = {}, options = {}) {
	const threadId = input.threadId || options.threadId;
	const checkpointer = options.checkpointer;

	if (!checkpointer) {
		return { ok: false, error: "No checkpointer available to read session state." };
	}

	if (!threadId) {
		return { ok: false, error: "No thread_id available to read session state." };
	}

	let tuple;
	try {
		tuple = await checkpointer.getTuple({ configurable: { thread_id: threadId } });
	} catch (err) {
		return { ok: false, error: `Failed to read session state: ${err.message}` };
	}

	if (!tuple) {
		return { ok: true, threadId, messages: [], effectiveMessages: [] };
	}

	const values = tuple?.checkpoint?.channel_values ?? {};
	const messages = values.messages ?? [];
	const effectiveMessages = getEffectiveMessages(values);

	return {
		ok: true,
		threadId,
		messages,
		effectiveMessages,
	};
}
