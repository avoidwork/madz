import { logger } from "../shared/logger.js";

/**
 * Domain error for invalid HITL decision declarations or resumes. Raised when a
 * tool declares an invalid `allowedDecisions` list, or when a resume carries a
 * decision outside the declared set. Never falls back to approve.
 */
export class DecisionError extends Error {
	/**
	 * @param {string} message - What went wrong and what was permitted
	 */
	constructor(message) {
		super(message);
		this.name = "DecisionError";
	}
}

/** Pending interrupts that declared a decision set, keyed by interrupt id. */
const pendingDecisions = new Map();

/**
 * Validate and normalize a declared `allowedDecisions` list. The list must be a
 * non-empty array of non-empty unique strings — an interrupt with no valid
 * answers is a bug and is refused at construction.
 * @param {unknown} list - The declared decision list
 * @returns {string[]} The normalized (frozen) decision list
 * @throws {DecisionError} When the list is empty, not an array, or holds
 *   non-string, empty, or duplicate entries
 */
export function normalizeAllowedDecisions(list) {
	if (!Array.isArray(list) || list.length === 0) {
		throw new DecisionError("allowedDecisions must be a non-empty array of decisions");
	}
	const seen = new Set();
	for (const decision of list) {
		if (typeof decision !== "string" || decision.length === 0) {
			throw new DecisionError("allowedDecisions entries must be non-empty strings");
		}
		if (seen.has(decision)) {
			throw new DecisionError(`allowedDecisions contains a duplicate: "${decision}"`);
		}
		seen.add(decision);
	}
	return Object.freeze([...list]);
}

/**
 * Validate an incoming resume decision against the declared set. Fails closed:
 * anything that is not a string in the set is refused with a clear error naming
 * the permitted decisions. The set must come from the tool definition, never
 * from the client's request.
 * @param {unknown} decision - The decision arriving on resume
 * @param {readonly string[]} allowedDecisions - The declared decision set
 * @returns {string} The validated decision
 * @throws {DecisionError} When the decision is not a string in the set
 */
export function validateDecision(decision, allowedDecisions) {
	if (typeof decision !== "string" || !allowedDecisions.includes(decision)) {
		throw new DecisionError(
			`Refused decision ${JSON.stringify(decision)}; permitted decisions: ${allowedDecisions.join(", ")}`,
		);
	}
	return decision;
}

/**
 * Record the declared decision set for a pending interrupt, keyed by its id.
 * Called when an interrupt carrying `allowedDecisions` is surfaced, so the
 * resume path can validate against the set the tool declared.
 * @param {string} interruptId - The interrupt's id
 * @param {readonly string[]} allowedDecisions - The declared decision set
 * @returns {void}
 */
export function recordPendingDecisions(interruptId, allowedDecisions) {
	pendingDecisions.set(interruptId, allowedDecisions);
	logger.debug({ interruptId }, "[decisions] recorded pending decision set");
}

/**
 * Consume the recorded decision set for an interrupt. Taking (rather than
 * peeking) makes a second resume for the same interrupt find nothing, which is
 * the expiry/consumption guard: a resume after the interrupt was consumed is
 * refused rather than silently resuming the wrong pause point.
 * @param {string} interruptId - The interrupt's id
 * @returns {readonly string[] | undefined} The declared set, or undefined when
 *   no set was recorded or the entry was already consumed
 */
export function takePendingDecisions(interruptId) {
	const allowed = pendingDecisions.get(interruptId);
	if (allowed !== undefined) pendingDecisions.delete(interruptId);
	return allowed;
}

/**
 * Validate a resume answer against the decision set recorded for its interrupt.
 * When no set was recorded the interrupt declared nothing and the answer
 * proceeds unchanged (legacy approve/deny behaviour). When a set was expected
 * but is missing (the interrupt expired or was already resumed), the resume is
 * refused.
 * @param {unknown} answer - The answer arriving on resume
 * @param {string | undefined} interruptId - The interrupt being resumed
 * @param {boolean} [expected=true] - Whether a declared set was expected for
 *   this interrupt (the caller knows from the surfaced event)
 * @returns {unknown} The validated answer
 * @throws {DecisionError} When the answer is outside the declared set, or a
 *   declared set was expected but none is pending
 */
export function validateResume(answer, interruptId, expected = true) {
	const allowed = interruptId != null ? takePendingDecisions(interruptId) : undefined;
	if (allowed === undefined) {
		if (expected) {
			throw new DecisionError(
				"Refused resume: the interrupt's decision set is no longer pending (expired or already resumed)",
			);
		}
		return answer;
	}
	return validateDecision(answer, allowed);
}
