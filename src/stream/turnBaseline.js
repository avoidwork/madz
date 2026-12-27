import { RemoveMessage } from "@langchain/core/messages";

/**
 * Turn-baseline bookkeeping for mid-turn interrupts.
 *
 * When the user interrupts a streaming turn (ESC, or by sending a new message
 * mid-turn), the aborted turn leaves a partial assistant message — and possibly
 * a dangling `tool_calls` — checkpointed on the thread. The next `HumanMessage`
 * would then be appended after that stale state, so the conversation resumes
 * from the wrong point and a duplicate/echoed message appears.
 *
 * The fix is a baseline: the thread state captured at the *start* of the turn.
 * On interrupt the thread is restored to it, dropping only the aborted turn's
 * messages while preserving all prior history.
 *
 * The baseline includes the incoming `HumanMessage`. The stream adds it to the
 * thread, and the session state preserves it on interrupt (it is not popped),
 * so the thread and the displayed conversation stay consistent — the incoming
 * message is retained, and only the aborted turn's partial assistant output is
 * dropped. See issue #2811.
 *
 * The baseline also captures the `_summarizationEvent` channel. The model's
 * context window is rebuilt on every call as
 * `[summaryMessage, ...messages.slice(cutoffIndex)]` from that event plus the
 * `messages` channel (see `src/agent/effectiveMessages.js`). If summarization
 * fired during the aborted turn, restoring only `messages` would leave a stale
 * event whose `cutoffIndex` could exceed the restored baseline, collapsing the
 * model's window to just the summary — every prior message removed. Capturing
 * and restoring the event alongside the messages keeps the two in sync. See
 * issue #2757.
 */

/**
 * Capture the turn baseline from a graph state snapshot.
 *
 * The baseline is the thread state at the start of the turn: prior history for
 * a normal dispatch, or the paused state for a `clarify` resume, plus the
 * incoming messages. The incoming `HumanMessage` is included so an interrupt
 * restores it to the thread — the session state preserves it (it is not
 * popped), so the thread and the displayed conversation stay consistent. Only
 * the aborted turn's partial assistant output is dropped. See issue #2811.
 * @param {Object} [state] - Graph state from `agent.getState(...)`, or undefined
 * @param {Array} [incomingMessages] - The messages being dispatched this turn
 *   (e.g. the incoming `HumanMessage`), to retain on interrupt
 * @returns {{messages: Array, summarizationEvent: Object|null}} The baseline to
 *   restore on interrupt (empty messages and null event when the state is
 *   missing or has no messages)
 */
export function captureTurnBaseline(state, incomingMessages = []) {
	return {
		messages: [...(state?.values?.messages ?? []), ...incomingMessages],
		summarizationEvent: state?.values?._summarizationEvent ?? null,
	};
}

/**
 * Build the state update that restores the thread to a captured baseline.
 *
 * `RemoveMessage({ id: "__remove_all__" })` clears the checkpointed `messages`
 * channel, and the baseline is re-applied after it, so the thread holds exactly
 * the pre-turn history. Unlike a `__remove_all__`-only reset this preserves the
 * conversation instead of wiping the whole thread. The `_summarizationEvent` is
 * restored (or cleared) so the model's effective context window matches the
 * restored thread.
 * @param {{messages: Array, summarizationEvent: Object|null}} baseline - The
 *   baseline captured by `captureTurnBaseline`
 * @returns {{messages: Array, _summarizationEvent: Object|null}} The
 *   `updateState` values payload
 */
export function buildBaselineRestore(baseline) {
	return {
		messages: [new RemoveMessage({ id: "__remove_all__" }), ...(baseline?.messages ?? [])],
		_summarizationEvent: baseline?.summarizationEvent ?? undefined,
	};
}

/**
 * Restore the thread to the captured turn baseline.
 *
 * Best effort: a failure is reported through `onError` and returns false rather
 * than throwing, so an interrupt always proceeds even when the checkpointer is
 * unavailable.
 * @param {Object} agent - The compiled agent (needs `updateState`)
 * @param {Object} config - LangGraph runnable config carrying `thread_id`
 * @param {{messages: Array, summarizationEvent: Object|null}} baseline - The
 *   baseline captured by `captureTurnBaseline`
 * @param {Function} [onError] - Called with the error when the reset fails
 * @returns {Promise<boolean>} True when the thread was restored
 */
export async function restoreTurnBaseline(agent, config, baseline, onError) {
	try {
		await agent.updateState(config, buildBaselineRestore(baseline), "model_request");
		return true;
	} catch (err) {
		onError?.(err);
		return false;
	}
}
