import { INTERRUPT } from "@langchain/langgraph";

/**
 * Whether an interrupt value is a tool-approval request (langchain's
 * `HITLRequest` shape: `actionRequests` + `reviewConfigs`). The check is
 * structural so a langchain export rename cannot silently misclassify.
 * @param {*} value - The interrupt payload value
 * @returns {boolean} True when the payload is a tool-approval request
 */
export function isToolApprovalValue(value) {
	return Array.isArray(value?.actionRequests);
}

/**
 * Detect a human-in-the-loop interrupt in a `values` stream chunk and surface
 * it to the TUI. Two interrupt kinds exist:
 *
 * - **Clarify** (the `clarify` tool calling `interrupt()`): the payload carries
 *   `question`/`choices`; emitted as a `clarify` event, unchanged.
 * - **Tool approval** (langchain's `humanInTheLoopMiddleware`): the payload
 *   carries `actionRequests`/`reviewConfigs`; emitted as a `toolApproval` event
 *   with the pending actions, review configs, and interrupt id (issue #2872).
 *
 * The interrupt arrives as an `__interrupt__` array on the chunk. Clarify is
 * asked one question at a time, so only the first interrupt is surfaced.
 * @param {string} mode - The stream mode of the chunk
 * @param {Object} payload - The stream chunk payload
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @returns {boolean} True if the chunk was an interrupt (the agent is paused)
 */
export function surfaceInterrupt(mode, payload, streamingCallback) {
	if (mode !== "values" || !payload || !Array.isArray(payload[INTERRUPT])) return false;
	const first = payload[INTERRUPT][0];
	const value = first?.value;
	if (value && streamingCallback) {
		if (isToolApprovalValue(value)) {
			streamingCallback({
				type: "toolApproval",
				actionRequests: value.actionRequests,
				reviewConfigs: value.reviewConfigs || [],
				interruptId: first?.id,
			});
		} else {
			streamingCallback({
				type: "clarify",
				question: value.question,
				choices: value.choices,
				interruptId: first?.id,
			});
		}
	}
	return true;
}

/**
 * Validate a structured HITL resume payload against the interrupt's review
 * configs (issue #2872). Every decision's `type` must appear in the matching
 * review config's `allowedDecisions`; a disallowed type is refused locally so
 * a crafted resume payload cannot bypass the approval gate (the library
 * validates again on resume — this is defense in depth).
 * @param {Object} resume - The resume payload (`{ decisions: [...] }`)
 * @param {Object[]} reviewConfigs - The interrupt's review configs
 * @returns {{ valid: boolean, error?: string }} Validation result
 */
export function validateDecisions(resume, reviewConfigs) {
	const decisions = resume?.decisions;
	if (!Array.isArray(decisions) || decisions.length === 0) {
		return { valid: false, error: "resume payload carries no decisions" };
	}
	if (!Array.isArray(reviewConfigs) || reviewConfigs.length === 0) {
		return { valid: false, error: "no review configs for the pending interrupt" };
	}
	if (decisions.length !== reviewConfigs.length) {
		return {
			valid: false,
			error: `expected ${reviewConfigs.length} decision(s), got ${decisions.length}`,
		};
	}
	for (let i = 0; i < decisions.length; i++) {
		const decision = decisions[i];
		const config = reviewConfigs[i];
		const allowed = config?.allowedDecisions;
		if (!decision || typeof decision.type !== "string") {
			return { valid: false, error: `decision ${i} has no type` };
		}
		if (!Array.isArray(allowed) || !allowed.includes(decision.type)) {
			return {
				valid: false,
				error: `decision "${decision.type}" is not allowed for "${config?.actionName ?? i}"`,
			};
		}
	}
	return { valid: true };
}
