import { INTERRUPT } from "@langchain/langgraph";
import { normalizeAllowedDecisions, recordPendingDecisions } from "./decisions.js";

/**
 * Detect a human-in-the-loop interrupt (e.g. the `clarify` tool calling
 * `interrupt()`) in a `values` stream chunk and surface it to the TUI as a
 * `clarify` event. The interrupt arrives as an `__interrupt__` array on the
 * chunk. Clarify is asked one question at a time, so only the first interrupt
 * is surfaced.
 *
 * When the interrupt value declares `allowedDecisions`, the declared set is
 * validated (an empty or invalid list is a bug and is refused here, at
 * construction), recorded for the resume path keyed by interrupt id, and
 * forwarded on the emitted event so the resuming client renders exactly those
 * options. Interrupts that declare nothing are surfaced unchanged, keeping the
 * generic approve/deny behaviour.
 * @param {string} mode - The stream mode of the chunk
 * @param {Object} payload - The stream chunk payload
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @returns {boolean} True if the chunk was an interrupt (the agent is paused)
 * @throws {DecisionError} When the interrupt declares an invalid or empty
 *   `allowedDecisions` list
 */
export function surfaceInterrupt(mode, payload, streamingCallback) {
	if (mode !== "values" || !payload || !Array.isArray(payload[INTERRUPT])) return false;
	const first = payload[INTERRUPT][0];
	const value = first?.value;
	if (value && streamingCallback) {
		const event = {
			type: "clarify",
			question: value.question,
			choices: value.choices,
			...(value.allowedDecisions ? { allowedDecisions: value.allowedDecisions } : {}),
			interruptId: first?.id,
		};
		if (value.allowedDecisions !== undefined) {
			const allowed = normalizeAllowedDecisions(value.allowedDecisions);
			if (first?.id != null) recordPendingDecisions(first.id, allowed);
			event.allowedDecisions = allowed;
		}
		streamingCallback(event);
	}
	return true;
}
