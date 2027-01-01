/**
 * Validate a decision against the tool's declared allowed set.
 *
 * Returns the decision if it is a non-empty string found exactly
 * (case-sensitive) in the `allowedDecisions` array. Throws an Error
 * with a descriptive message otherwise. Never defaults to approve —
 * fails closed.
 *
 * @param {unknown} decision - The incoming decision to validate
 * @param {string[]} allowedDecisions - The declared allowed decisions
 * @returns {string} The validated decision
 * @throws {Error} If the decision is not in the allowed set
 */
export function validateDecision(decision, allowedDecisions) {
	if (!Array.isArray(allowedDecisions) || allowedDecisions.length === 0) {
		throw new Error("allowedDecisions must be a non-empty array");
	}

	if (typeof decision !== "string" || decision.length === 0) {
		throw new Error(`Decision must be a non-empty string, got ${JSON.stringify(decision)}`);
	}

	if (!allowedDecisions.includes(decision)) {
		throw new Error(
			`Decision "${decision}" is not in the allowed set [${allowedDecisions.join(", ")}]`,
		);
	}

	return decision;
}

/**
 * Guard that rejects an empty `allowedDecisions` array at interrupt
 * construction time. An interrupt with no valid answers is a programming
 * error and must not be silently accepted.
 *
 * @param {string[]|undefined} allowedDecisions - The declared allowed decisions
 * @throws {Error} If the array is present but empty
 */
export function assertNonEmptyDecisions(allowedDecisions) {
	if (allowedDecisions !== undefined && allowedDecisions.length === 0) {
		throw new Error(
			"allowedDecisions must not be empty — an interrupt with no valid answers is a bug",
		);
	}
}
