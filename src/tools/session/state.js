/**
 * Session state action — reads the current thread's persisted message history
 * and effective context window from the checkpointer, so the agent can recall
 * its own prior actions as a lookup instead of re-deriving them from present
 * state.
 * @module tools/session/state
 */

import { getEffectiveMessages } from "../../agent/effectiveMessages.js";

/**
 * Resolve a message's role regardless of whether it is a LangChain instance or
 * a plain `{ role }` / `{ type }` object.
 * @param {object} message - A message
 * @returns {string} The message role ("human", "ai", "tool", "system", ...)
 */
function roleOf(message) {
	const t = message?._getType?.() ?? message?.type ?? message?.role;
	if (t === "user") return "human";
	if (t === "assistant") return "ai";
	return t;
}

/**
 * Flatten message content (string or content blocks) to plain text. Image and
 * other non-text blocks are replaced with a short placeholder.
 * @param {*} content - Message content
 * @returns {string} Plain text
 */
function contentToText(content) {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return content == null ? "" : String(content);
	return content
		.map((block) => {
			if (typeof block === "string") return block;
			if (block?.type === "text") return block.text ?? "";
			if (block?.type === "image_url") return "[image]";
			return `[${block?.type ?? "block"}]`;
		})
		.join("\n");
}

/**
 * Extract the tool calls from a message, whether they live on the message
 * directly (LangChain v0.3+) or in `additional_kwargs` (Chat Completions API).
 * @param {object} message - A message
 * @returns {Array<{ name: string, args: object, id?: string }>} Tool calls
 */
function extractToolCalls(message) {
	const calls = message?.tool_calls ?? message?.additional_kwargs?.tool_calls ?? [];
	if (!Array.isArray(calls)) return [];
	return calls.map((call) => ({
		name: call?.name ?? "",
		args: call?.args ?? {},
		...(call?.id ? { id: call.id } : {}),
	}));
}

/**
 * Reduce a LangChain message object to a compact plain object, dropping the
 * serialization internals (`lc_serializable`, `lc_kwargs`, `additional_kwargs`,
 * `response_metadata`, ...) and keeping only what the agent needs to recall a
 * turn: role, content, tool calls, and identity.
 * @param {object} message - A message
 * @returns {object} Compact message
 */
export function compactMessage(message) {
	if (!message || typeof message !== "object") return message;
	const compact = {
		role: roleOf(message),
		content: contentToText(message?.content),
	};
	const toolCalls = extractToolCalls(message);
	if (toolCalls.length > 0) compact.tool_calls = toolCalls;
	if (typeof message?.tool_call_id === "string") compact.tool_call_id = message.tool_call_id;
	if (typeof message?.name === "string") compact.name = message.name;
	const id = message?.id ?? message?.lc_id;
	if (typeof id === "string") compact.id = id;
	return compact;
}

/**
 * Reduce an array of messages to compact plain objects.
 * @param {Array} messages - Messages to compact
 * @returns {Array} Compact messages
 */
export function compactMessages(messages) {
	if (!Array.isArray(messages)) return [];
	return messages.map(compactMessage);
}

/**
 * Read the persisted state for a thread from the checkpointer.
 *
 * The full, uncompacted history is `values.messages`; the effective context
 * window (what the model actually sees) is `getEffectiveMessages(values)`.
 * Both are reduced to compact plain objects (role, content, tool calls, id)
 * so the result stays small. When no persisted state exists for the thread, an
 * empty result is returned so the agent can distinguish "no history" from a
 * tool failure.
 * @param {object} input - Tool input
 * @param {string} [input.threadId] - Thread ID to read (defaults to current thread)
 * @param {object} [options] - Runtime options
 * @param {object} [options.checkpointer] - LangGraph checkpointer instance
 * @param {string} [options.threadId] - Current thread ID from the runnable config
 * @returns {Promise<{ ok: boolean, threadId?: string, messages?: Array, effectiveMessages?: Array, error?: string }>}
 *   Structured result with the compacted history and effective window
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
	const messages = compactMessages(values.messages ?? []);
	const effectiveMessages = compactMessages(getEffectiveMessages(values));

	return {
		ok: true,
		threadId,
		messages,
		effectiveMessages,
	};
}
