/**
 * Detection of synthetic "cancelled" ToolMessages injected by deepagents'
 * patch-dangling-tool-calls when a new user message arrives before a tool call
 * completes. These stay in provider history but must not render as tool calls.
 *
 * One predicate serves both rendering paths: the restored-history path calls it
 * to set the `cancelled` flag on an exchange, and the live-stream path calls it
 * on the tool event. Both read the same signal, so a dependency rewording has
 * one place to fail rather than two.
 */

/**
 * Single source of truth for the cancelled-tool-call text.
 *
 * deepagents reworded this message once already, so the match is structural —
 * it keys on the stable `Tool call <name> with id <id> did not complete` form
 * rather than the trailing sentence.
 */
export const CANCELLED_TOOL_REGEX = /^Tool call .+ with id .+ did not complete/;

/**
 * Flatten message content (string or content blocks) to text.
 * @param {*} content - Message content
 * @returns {string} Text
 */
function contentToText(content) {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content.map((b) => (typeof b === "string" ? b : (b?.text ?? ""))).join("");
	}
	return "";
}

/**
 * Whether a tool message or streamed tool event is the synthetic "cancelled"
 * message. A LangChain ToolMessage carries its text in `content`; a stream
 * event carries it in `text`. When a status is present it must be "error" —
 * an absent status is acceptable (stream events carry none), but any other
 * status means a genuine tool result and the message renders as usual.
 * @param {{ status?: string, content?: *, text?: string, data?: Object }} source - Tool message or stream event
 * @returns {boolean} True when the source is the synthetic cancelled tool call
 */
export function isCancelledTool(source) {
	if (!source) return false;
	const status = source.data?.status ?? source.status;
	if (status !== undefined && status !== "error") return false;
	const text = source.content ?? source.data?.text ?? source.text;
	return CANCELLED_TOOL_REGEX.test(contentToText(text));
}
