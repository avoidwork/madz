import assert from "node:assert";
import { describe, it } from "node:test";
import {
	validateDecision,
	assertNonEmptyDecisions,
} from "../../../src/shared/decisionValidation.js";

describe("validateDecision", () => {
	it("returns the decision when it is in the allowed set", () => {
		assert.strictEqual(validateDecision("approve", ["approve", "deny"]), "approve");
		assert.strictEqual(validateDecision("deny", ["approve", "deny"]), "deny");
	});

	it("returns a custom decision when in the allowed set", () => {
		const decisions = ["approve", "approve-with-modification", "deny"];
		assert.strictEqual(
			validateDecision("approve-with-modification", decisions),
			"approve-with-modification",
		);
	});

	it("throws when the decision is not in the allowed set", () => {
		assert.throws(() => validateDecision("escalate", ["approve", "deny"]), {
			message: /not in the allowed set/,
		});
	});

	it("throws when the decision is not a string", () => {
		assert.throws(() => validateDecision(42, ["approve", "deny"]), { message: /non-empty string/ });
		assert.throws(() => validateDecision(null, ["approve", "deny"]), {
			message: /non-empty string/,
		});
		assert.throws(() => validateDecision(undefined, ["approve", "deny"]), {
			message: /non-empty string/,
		});
		assert.throws(() => validateDecision({ pick: 1 }, ["approve", "deny"]), {
			message: /non-empty string/,
		});
	});

	it("throws when the decision is an empty string", () => {
		assert.throws(() => validateDecision("", ["approve", "deny"]), { message: /non-empty string/ });
	});

	it("throws when the allowed set is empty", () => {
		assert.throws(() => validateDecision("approve", []), { message: /non-empty array/ });
	});

	it("throws when allowedDecisions is not an array", () => {
		assert.throws(() => validateDecision("approve", null), { message: /non-empty array/ });
		assert.throws(() => validateDecision("approve", "approve"), { message: /non-empty array/ });
	});

	it("is case-sensitive", () => {
		assert.throws(() => validateDecision("Approve", ["approve", "deny"]), {
			message: /not in the allowed set/,
		});
		assert.throws(() => validateDecision("APPROVE", ["approve", "deny"]), {
			message: /not in the allowed set/,
		});
	});
});

describe("assertNonEmptyDecisions", () => {
	it("does not throw when allowedDecisions is undefined", () => {
		assertNonEmptyDecisions(undefined);
	});

	it("does not throw when allowedDecisions is a non-empty array", () => {
		assertNonEmptyDecisions(["approve", "deny"]);
	});

	it("throws when allowedDecisions is an empty array", () => {
		assert.throws(() => assertNonEmptyDecisions([]), { message: /must not be empty/ });
	});
});
