import assert from "node:assert";
import { describe, it } from "node:test";
import { INTERRUPT } from "@langchain/langgraph";
import { surfaceInterrupt } from "../../../src/stream/interrupt.js";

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

	it("does not crash on a HITL tool-approval payload without question/choices", () => {
		// HumanInTheLoopMiddleware interrupts carry action requests, not a
		// clarify question. The consumer must not throw on such payloads.
		const events = [];
		const payload = {
			[INTERRUPT]: [
				{
					id: "i-hitl",
					value: {
						action_requests: [
							{ name: "write_file", args: { path: "/tmp/x" }, description: "Write file" },
						],
						review_configs: [{ action_name: "write_file" }],
					},
				},
			],
		};
		assert.doesNotThrow(() => {
			const paused = surfaceInterrupt("values", payload, (e) => events.push(e));
			assert.strictEqual(paused, true);
		});
		// The pause is reported; a clarify event is emitted only when the
		// payload carries a question (HITL action requests do not).
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].type, "clarify");
		assert.strictEqual(events[0].interruptId, "i-hitl");
		assert.strictEqual(events[0].question, undefined);
	});
});
