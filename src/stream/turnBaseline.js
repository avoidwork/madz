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
 * The baseline deliberately excludes the incoming `HumanMessage`. The stream
 * adds it to the thread and the session state pops it on interrupt, so
 * including it would leave a ghost message on the thread that the displayed
 * conversation no longer has. See issue #2738.
 */

/**
 * Capture the turn baseline from a graph state snapshot.
 *
 * The baseline is the thread state at the start of the turn: prior history for
 * a normal dispatch, or the paused state for a `clarify` resume. The incoming
 * `HumanMessage` is never included — see the module docs.
 * @param {Object} [state] - Graph state from `agent.getState(...)`, or undefined
 * @returns {Array} The message array to restore on interrupt (empty when the
 *   state is missing or has no messages)
 */
export function captureTurnBaseline(state) {
	return state?.values?.messages ?? [];
}

/**
 * Build the state update that restores the thread to a captured baseline.
 *
 * `RemoveMessage({ id: "__remove_all__" })` clears the checkpointed `messages`
 * channel, and the baseline is re-applied after it, so the thread holds exactly
 * the pre-turn history. Unlike a `__remove_all__`-only reset this preserves the
 * conversation instead of wiping the whole thread.
 * @param {Array} baseline - The baseline captured by `captureTurnBaseline`
 * @returns {{ messages: Array }} The `updateState` values payload
 */
export function buildBaselineRestore(baseline) {
	return { messages: [new RemoveMessage({ id: "__remove_all__" }), ...(baseline ?? [])] };
}

/**
 * Restore the thread to the captured turn baseline.
 *
 * Best effort: a failure is reported through `onError` and returns false rather
 * than throwing, so an interrupt always proceeds even when the checkpointer is
 * unavailable.
 * @param {Object} agent - The compiled agent (needs `updateState`)
 * @param {Object} config - LangGraph runnable config carrying `thread_id`
 * @param {Array} baseline - The baseline captured by `captureTurnBaseline`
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
