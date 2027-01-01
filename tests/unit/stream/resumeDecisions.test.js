import assert from "node:assert";
import { describe, it } from "node:test";
import { INTERRUPT } from "@langchain/langgraph";
import { surfaceInterrupt } from "../../../src/stream/interrupt.js";
import { DecisionError, validateResume } from "../../../src/stream/decisions.js";

/**
 * Integration-style coverage for the resume path: pause on a tool that
 * declares three decisions (via `surfaceInterrupt`, the same path the stream
 * consumer uses), then resume with each declared decision, an undeclared
 * decision, a non-string decision, and a resume after the interrupt was
 * consumed. The resume validation mirrors what `resumeProvider` does before
 * issuing `Command({ resume })`.
 */
describe("HITL resume validation", () => {
	const DECISIONS = ["approve", "approve-with-modification", "deny"];

	/** Surface a three-decision interrupt and return its event. */
	function pauseWithDecisions(interruptId) {
		const events = [];
		const payload = {
			[INTERRUPT]: [
				{ id: interruptId, value: { question: "Approve the edit?", allowedDecisions: DECISIONS } },
			],
		};
		surfaceInterrupt("values", payload, (e) => events.push(e));
		return events[0];
	}

	it("accepts a resume with each declared decision", () => {
		for (const decision of DECISIONS) {
			const event = pauseWithDecisions(`i-int-${decision}`);
			assert.deepStrictEqual([...event.allowedDecisions], DECISIONS);
			assert.strictEqual(validateResume(decision, event.interruptId, true), decision);
		}
	});

	it("refuses a resume with an undeclared decision", () => {
		const event = pauseWithDecisions("i-int-undeclared");
		assert.throws(
			() => validateResume("skip", event.interruptId, true),
			(err) => err instanceof DecisionError && err.message.includes("permitted decisions"),
		);
	});

	it("refuses a resume with a non-string decision", () => {
		const event = pauseWithDecisions("i-int-nonstring");
		assert.throws(() => validateResume(42, event.interruptId, true), DecisionError);
	});

	it("refuses a resume arriving after the interrupt was consumed", () => {
		const event = pauseWithDecisions("i-int-expired");
		validateResume("deny", event.interruptId, true);
		assert.throws(
			() => validateResume("deny", event.interruptId, true),
			(err) => err instanceof DecisionError && err.message.includes("no longer pending"),
		);
	});

	it("keeps approve/deny behaviour for a tool that declares nothing", () => {
		const events = [];
		const payload = { [INTERRUPT]: [{ id: "i-int-legacy", value: { question: "Continue?" } }] };
		surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual("allowedDecisions" in events[0], false);
		assert.strictEqual(
			validateResume("yes, continue", events[0].interruptId, false),
			"yes, continue",
		);
	});
});
