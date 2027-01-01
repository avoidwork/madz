/**
 * Tool-approval prompt formatting and decision parsing for the TUI
 * (issue #2872). Pure functions — no React, no I/O — so the parsing and
 * validation logic is unit-testable in isolation.
 */

/** The decision types a reviewer may give, in prompt order. */
export const DECISION_TYPES = ["approve", "edit", "reject", "respond"];

/**
 * Format a tool-approval request for display: the pending action(s) with their
 * arguments, then the allowed decisions as a hint line.
 * @param {Object[]} actionRequests - The pending actions (`{ name, args, description? }`)
 * @param {Object[]} reviewConfigs - The review configs (`{ actionName, allowedDecisions }`)
 * @returns {string} The prompt text
 */
export function formatToolApprovalPrompt(actionRequests, reviewConfigs) {
	const lines = ["Tool approval required:"];
	for (const request of actionRequests || []) {
		lines.push("", `  ${request.name}(${JSON.stringify(request.args ?? {})})`);
		if (request.description) lines.push(`    ${request.description}`);
	}
	const hints = (reviewConfigs || [])
		.map((config) => `${config.actionName}: ${config.allowedDecisions?.join(" / ")}`)
		.join(", ");
	if (hints)
		lines.push(
			"",
			`Decisions: ${hints}`,
			"Reply: approve | reject [message] | respond <text> | edit <json>",
		);
	return lines.join("\n");
}

/**
 * Parse a user reply into a HITL decision for one pending action.
 *
 * The first whitespace-delimited token selects the decision; the rest is the
 * verbatim payload:
 * - `approve` → `{ type: "approve" }`
 * - `reject [message]` → `{ type: "reject", message? }`
 * - `respond <text>` → `{ type: "respond", message }` (message required)
 * - `edit <json>` → `{ type: "edit", editedAction: { name, args } }` where the
 *   JSON is an object of edited arguments (the tool name is pinned to the
 *   pending action)
 *
 * @param {string} text - The user's reply
 * @param {string} actionName - The pending action's tool name (pins edits)
 * @returns {{ decision?: Object, error?: string }} The parsed decision or an error
 */
export function parseDecision(text, actionName) {
	const trimmed = String(text ?? "").trim();
	const spaceIndex = trimmed.indexOf(" ");
	const keyword = (spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex)).toLowerCase();
	const rest = (spaceIndex === -1 ? "" : trimmed.slice(spaceIndex + 1)).trim();

	switch (keyword) {
		case "approve":
			return { decision: { type: "approve" } };
		case "reject":
			return { decision: rest ? { type: "reject", message: rest } : { type: "reject" } };
		case "respond":
			if (!rest) return { error: "respond requires text" };
			return { decision: { type: "respond", message: rest } };
		case "edit": {
			if (!rest) return { error: "edit requires a JSON object of edited arguments" };
			let parsed;
			try {
				parsed = JSON.parse(rest);
			} catch {
				return { error: "edit requires valid JSON" };
			}
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
				return { error: "edit requires a JSON object of edited arguments" };
			}
			return { decision: { type: "edit", editedAction: { name: actionName, args: parsed } } };
		}
		default:
			return { error: `unknown decision "${keyword}" — use approve, reject, respond, or edit` };
	}
}

/**
 * Apply the configured `rejectionMessage` fallback to a reject decision that
 * carries no user-supplied message. A user-supplied message always wins.
 * @param {Object} decision - The decision to normalize (mutated in place)
 * @param {string|undefined} rejectionMessage - The configured fallback text
 * @returns {Object} The normalized decision
 */
export function applyRejectionMessage(decision, rejectionMessage) {
	if (
		decision &&
		decision.type === "reject" &&
		typeof rejectionMessage === "string" &&
		rejectionMessage.length > 0 &&
		(typeof decision.message !== "string" || decision.message.length === 0)
	) {
		decision.message = rejectionMessage;
	}
	return decision;
}
