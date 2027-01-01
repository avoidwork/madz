import assert from "node:assert";
import { describe, it } from "node:test";
import { INTERRUPT } from "@langchain/langgraph";
import {
	surfaceInterrupt,
	validateDecisions,
	isToolApprovalValue,
} from "../../../src/stream/interrupt.js";

describe("surfaceInterrupt", () => {
	it("emits a clarify event for an interrupt chunk and reports it", () => {
		const events = [];
		const payload = {
			[INTERRUPT]: [{ id: "i1", value: { question: "Which?", choices: ["A", "B"] } }],
		};
		const paused = surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual(paused, true);
		assert.deepStrictEqual(events, [
			{ type: "clarify", question: "Which?", choices: ["A", "B"], interruptId: "i1" },
		]);
	});

	it("emits only the first interrupt", () => {
		const events = [];
		const payload = {
			[INTERRUPT]: [
				{ id: "i1", value: { question: "First?" } },
				{ id: "i2", value: { question: "Second?" } },
			],
		};
		surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].question, "First?");
	});

	it("reports the pause even without a callback", () => {
		const payload = { [INTERRUPT]: [{ id: "i1", value: { question: "Q?" } }] };
		assert.strictEqual(surfaceInterrupt("values", payload), true);
	});

	it("does not emit when the interrupt has no value", () => {
		const events = [];
		const payload = { [INTERRUPT]: [{ id: "i1" }] };
		assert.strictEqual(
			surfaceInterrupt("values", payload, (e) => events.push(e)),
			true,
		);
		assert.strictEqual(events.length, 0);
	});

	it("ignores non-values modes and ordinary chunks", () => {
		const cb = () => assert.fail("should not emit");
		assert.strictEqual(surfaceInterrupt("messages", { [INTERRUPT]: [{}] }, cb), false);
		assert.strictEqual(surfaceInterrupt("values", { messages: [] }, cb), false);
		assert.strictEqual(surfaceInterrupt("values", null, cb), false);
	});

	it("detects an interrupt regardless of the originating subagent namespace (#2873)", () => {
		// Subagent-originated interrupts arrive on the parent stream with the
		// same __interrupt__ shape; detection must be namespace-agnostic.
		const events = [];
		const payload = {
			[INTERRUPT]: [{ id: "i-sub", value: { question: "Approve write?" } }],
		};
		const paused = surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual(paused, true);
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].interruptId, "i-sub");
	});

	it("emits a toolApproval event for a HITL interrupt payload", () => {
		const events = [];
		const payload = {
			[INTERRUPT]: [
				{
					id: "i2",
					value: {
						actionRequests: [{ name: "file", args: { path: "/tmp/x" }, description: "write" }],
						reviewConfigs: [{ actionName: "file", allowedDecisions: ["approve", "reject"] }],
					},
				},
			],
		};
		const paused = surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual(paused, true);
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].type, "toolApproval");
		assert.deepStrictEqual(events[0].actionRequests, [
			{ name: "file", args: { path: "/tmp/x" }, description: "write" },
		]);
		assert.deepStrictEqual(events[0].reviewConfigs, [
			{ actionName: "file", allowedDecisions: ["approve", "reject"] },
		]);
		assert.strictEqual(events[0].interruptId, "i2");
	});

	it("surfaces all action requests in a batched HITL interrupt", () => {
		const events = [];
		const payload = {
			[INTERRUPT]: [
				{
					id: "i3",
					value: {
						actionRequests: [
							{ name: "file", args: { path: "/a" } },
							{ name: "execute", args: { command: "ls" } },
						],
						reviewConfigs: [
							{ actionName: "file", allowedDecisions: ["approve"] },
							{ actionName: "execute", allowedDecisions: ["approve", "reject"] },
						],
					},
				},
			],
		};
		surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.strictEqual(events[0].actionRequests.length, 2);
		assert.strictEqual(events[0].reviewConfigs.length, 2);
	});

	it("keeps the clarify event unchanged for question payloads", () => {
		const events = [];
		const payload = {
			[INTERRUPT]: [{ id: "i4", value: { question: "Which?", choices: ["A"] } }],
		};
		surfaceInterrupt("values", payload, (e) => events.push(e));
		assert.deepStrictEqual(events, [
			{ type: "clarify", question: "Which?", choices: ["A"], interruptId: "i4" },
		]);
	});
});

describe("isToolApprovalValue", () => {
	it("detects HITL payloads structurally", () => {
		assert.strictEqual(isToolApprovalValue({ actionRequests: [], reviewConfigs: [] }), true);
		assert.strictEqual(isToolApprovalValue({ question: "Q?" }), false);
		assert.strictEqual(isToolApprovalValue(null), false);
		assert.strictEqual(isToolApprovalValue({ actionRequests: "nope" }), false);
	});
});

describe("validateDecisions", () => {
	const configs = [{ actionName: "file", allowedDecisions: ["approve", "reject"] }];

	it("accepts a decision within the allowed set", () => {
		const result = validateDecisions({ decisions: [{ type: "approve" }] }, configs);
		assert.strictEqual(result.valid, true);
	});

	it("refuses a decision outside the allowed set", () => {
		const result = validateDecisions({ decisions: [{ type: "respond", message: "hi" }] }, configs);
		assert.strictEqual(result.valid, false);
		assert.match(result.error, /not allowed/);
	});

	it("refuses an empty or missing decisions array", () => {
		assert.strictEqual(validateDecisions({}, configs).valid, false);
		assert.strictEqual(validateDecisions({ decisions: [] }, configs).valid, false);
	});

	it("refuses a decision count mismatch", () => {
		const result = validateDecisions(
			{ decisions: [{ type: "approve" }, { type: "approve" }] },
			configs,
		);
		assert.strictEqual(result.valid, false);
	});

	it("refuses when review configs are missing", () => {
		assert.strictEqual(validateDecisions({ decisions: [{ type: "approve" }] }, []).valid, false);
	});

	it("refuses a decision with no type", () => {
		assert.strictEqual(validateDecisions({ decisions: [{}] }, configs).valid, false);
	});
});
