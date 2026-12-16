/**
 * Model refusal detection and error type.
 *
 * A model refusal (content filter, refusal stop reason) currently ends an agent
 * run as if it completed successfully. This module centralizes provider-agnostic
 * refusal detection so the stream consumer and orchestrator can distinguish a
 * genuine completion from a refusal and raise a dedicated error (or surface a
 * subagent refusal as a task result).
 */

/** Finish/stop reasons that signal a model refusal. */
const REFUSAL_REASONS = Object.freeze(["content_filter", "refusal"]);

/**
 * Domain-specific error raised when a model refuses to respond.
 * Extends `Error` per AGENTS.md §3.3 so callers can distinguish a refusal from
 * a transport/API error.
 */
export class ModelRefusalError extends Error {
	/**
	 * @param {string} reason - The refusal reason (e.g. "content_filter", "refusal")
	 * @param {Object} [context] - Optional provider/model context
	 * @param {string} [context.provider] - The provider name
	 * @param {string} [context.model] - The model name
	 */
	constructor(reason, context = {}) {
		super(`Model refusal: ${reason}`);
		this.name = "ModelRefusalError";
		this.reason = reason;
		this.provider = context.provider;
		this.model = context.model;
	}
}

/**
 * Detect whether a message carries a model refusal signal.
 *
 * Recognizes a `finish_reason`/`stop_reason` of `content_filter` or `refusal`,
 * or a refusal payload (`msg.refusal` or a content block with `type: "refusal"`).
 * Returns the reason string when a refusal is detected, else `undefined`.
 * Never throws on malformed messages.
 * @param {Object} msg - A LangChain message (or message-like object)
 * @returns {string | undefined} The refusal reason, or undefined when not a refusal
 */
export function detectRefusal(msg) {
	if (!msg || typeof msg !== "object") return undefined;

	// finish_reason / stop_reason (OpenAI-compatible providers).
	const finishReason = msg.response_metadata?.finish_reason ?? msg.stop_reason;
	if (typeof finishReason === "string" && REFUSAL_REASONS.includes(finishReason)) {
		return finishReason;
	}

	// A refusal payload on the message (e.g. `msg.refusal`).
	if (typeof msg.refusal === "string" && msg.refusal.length > 0) {
		return "refusal";
	}

	// A refusal content block (Responses API).
	if (Array.isArray(msg.content)) {
		const refusalBlock = msg.content.find((block) => block?.type === "refusal");
		if (refusalBlock) return "refusal";
	}

	return undefined;
}
