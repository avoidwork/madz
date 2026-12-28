import { describe, it, after } from "node:test";
import assert from "node:assert";
import { createSegmentLoopDetector, destroyPool } from "../../../src/stream/loopDetector.js";
import { checkLoop } from "../../../src/stream/loopCheck.js";

after(async () => {
	await destroyPool();
});

/** Runner that executes the check inline, so unit tests need no thread. */
const inline = { run: async (task) => checkLoop(task) };

const detector = (extra = {}) => createSegmentLoopDetector({ runner: inline, ...extra });

describe("loop context propagation (issue 2814)", () => {
	it("settle returns the flagged context for a text loop", async () => {
		const d = detector();
		for (let i = 0; i < 5; i++) d.push("reasoning", "let me reconsider the plan ");
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, true);
		assert.strictEqual(verdict.context.kind, "chain");
		assert.strictEqual(typeof verdict.context.detail, "string");
	});

	it("settle returns the flagged context for a tool loop", async () => {
		const d = detector();
		for (let i = 0; i < 4; i++) d.pushTool("read", "file.txt");
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, true);
		assert.strictEqual(verdict.context.kind, "tool");
		assert.strictEqual(verdict.context.detail, "read");
	});

	it("settle returns no context when not looping", async () => {
		const d = detector();
		d.push("reasoning", "The quick brown fox jumps over the lazy dog. ");
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, false);
		assert.strictEqual(verdict.context, null);
	});

	it("end returns the verdict with context before releasing", async () => {
		const d = detector();
		for (let i = 0; i < 5; i++) d.push("message", "let me reconsider the plan ");
		const verdict = await d.end();
		assert.strictEqual(verdict.flagged, true);
		assert.strictEqual(verdict.context.kind, "chain");
	});

	it("reset clears the context", async () => {
		const d = detector();
		for (let i = 0; i < 5; i++) d.push("reasoning", "let me reconsider the plan ");
		await d.settle();
		d.reset();
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, false);
		assert.strictEqual(verdict.context, null);
	});

	it("a late verdict carries context (slow runner)", async () => {
		let resolveCheck;
		const gate = new Promise((r) => {
			resolveCheck = r;
		});
		const slow = {
			run: async (task) => {
				await gate;
				return checkLoop(task);
			},
		};
		const d = detector({ runner: slow });
		for (let i = 0; i < 5; i++) d.push("reasoning", "let me reconsider the plan ");
		resolveCheck();
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, true);
		assert.strictEqual(verdict.context.kind, "chain");
	});

	it("a bare-boolean runner still flags (backward compatibility)", async () => {
		const boolRunner = { run: async () => true };
		const d = detector({ runner: boolRunner });
		d.push("reasoning", "anything ");
		const verdict = await d.settle();
		assert.strictEqual(verdict.flagged, true);
		assert.strictEqual(verdict.context, null);
	});
});
