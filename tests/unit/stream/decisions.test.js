import assert from "node:assert";
import { describe, it } from "node:test";
import {
	DecisionError,
	normalizeAllowedDecisions,
	validateDecision,
	recordPendingDecisions,
	takePendingDecisions,
	validateResume,
} from "../../../src/stream/decisions.js";

describe("normalizeAllowedDecisions", () => {
	it("returns a frozen copy of a valid declaration", () => {
		const list = ["approve", "deny"];
		const normalized = normalizeAllowedDecisions(list);
		assert.deepStrictEqual([...normalized], list);
		assert.ok(Object.isFrozen(normalized));
	});

	it("refuses an empty list", () => {
		assert.throws(() => normalizeAllowedDecisions([]), DecisionError);
	});

	it("refuses a non-array", () => {
		assert.throws(() => normalizeAllowedDecisions("approve"), DecisionError);
		assert.throws(() => normalizeAllowedDecisions(undefined), DecisionError);
	});

	it("refuses non-string or empty entries", () => {
		assert.throws(() => normalizeAllowedDecisions(["approve", 42]), DecisionError);
		assert.throws(() => normalizeAllowedDecisions(["approve", ""]), DecisionError);
	});

	it("refuses duplicate entries", () => {
		assert.throws(() => normalizeAllowedDecisions(["approve", "approve"]), DecisionError);
	});
});

describe("validateDecision", () => {
	const allowed = Object.freeze(["approve", "approve-with-modification", "deny"]);

	it("returns a decision in the declared set", () => {
		assert.strictEqual(validateDecision("deny", allowed), "deny");
	});

	it("refuses an undeclared decision and names the permitted set", () => {
		assert.throws(
			() => validateDecision("approve-with-modification", ["approve", "deny"]),
			(err) =>
				err instanceof DecisionError &&
				err.message.includes("approve, deny") &&
				err.message.includes("approve-with-modification"),
		);
	});

	it("refuses a non-string decision", () => {
		assert.throws(() => validateDecision(42, allowed), DecisionError);
		assert.throws(() => validateDecision({ approve: true }, allowed), DecisionError);
		assert.throws(() => validateDecision(undefined, allowed), DecisionError);
	});
});

describe("pending decision registry", () => {
	it("records and takes a decision set", () => {
		const set = Object.freeze(["approve", "deny"]);
		recordPendingDecisions("i-registry-1", set);
		assert.deepStrictEqual([...takePendingDecisions("i-registry-1")], set);
	});

	it("take consumes the entry", () => {
		recordPendingDecisions("i-registry-2", Object.freeze(["approve"]));
		assert.ok(takePendingDecisions("i-registry-2") !== undefined);
		assert.strictEqual(takePendingDecisions("i-registry-2"), undefined);
	});

	it("take of an unknown id returns undefined", () => {
		assert.strictEqual(takePendingDecisions("i-never-recorded"), undefined);
	});
});

describe("validateResume", () => {
	it("accepts a declared decision and consumes the pending set", () => {
		recordPendingDecisions("i-resume-1", Object.freeze(["approve", "deny"]));
		assert.strictEqual(validateResume("deny", "i-resume-1"), "deny");
		assert.strictEqual(takePendingDecisions("i-resume-1"), undefined);
	});

	it("refuses an undeclared decision", () => {
		recordPendingDecisions("i-resume-2", Object.freeze(["approve", "deny"]));
		assert.throws(() => validateResume("approve-with-modification", "i-resume-2"), DecisionError);
	});

	it("refuses a non-string decision", () => {
		recordPendingDecisions("i-resume-3", Object.freeze(["approve"]));
		assert.throws(() => validateResume(7, "i-resume-3"), DecisionError);
	});

	it("refuses a resume after the interrupt was consumed (expired)", () => {
		recordPendingDecisions("i-resume-4", Object.freeze(["approve"]));
		validateResume("approve", "i-resume-4");
		assert.throws(() => validateResume("approve", "i-resume-4"), DecisionError);
	});

	it("passes an undeclared interrupt's answer through unchanged", () => {
		assert.strictEqual(validateResume("any answer", "i-resume-5", false), "any answer");
	});
});
