import { describe, it } from "node:test";
import assert from "node:assert";
import {
	checkLoop,
	hasRepeatedChain,
	hasRepeatedRun,
	hasRepeatedToolCall,
} from "../../../src/stream/loopCheck.js";

describe("loop context (issue 2814)", () => {
	it("hasRepeatedChain returns the matched chain", () => {
		const words = "let me reconsider the plan ".repeat(3).split(" ");
		const ctx = hasRepeatedChain(words, 2);
		assert.strictEqual(ctx.kind, "chain");
		assert.strictEqual(typeof ctx.detail, "string");
		assert.ok(ctx.detail.length > 0);
	});

	it("hasRepeatedChain returns null when not looping", () => {
		assert.strictEqual(hasRepeatedChain("the quick brown fox jumps".split(" "), 2), null);
	});

	it("hasRepeatedRun returns the matched run unit", () => {
		const ctx = hasRepeatedRun("Ottawa Ottawa Ottawa Ottawa".split(" "), 2);
		assert.strictEqual(ctx.kind, "run");
		assert.strictEqual(ctx.detail, "ottawa");
	});

	it("hasRepeatedRun returns null when not looping", () => {
		assert.strictEqual(hasRepeatedRun("a b c x a b c y a b c".split(" "), 2), null);
	});

	it("hasRepeatedToolCall returns the repeated tool name", () => {
		const calls = Array.from({ length: 4 }, () => ({ name: "read", target: "file.txt" }));
		const ctx = hasRepeatedToolCall(calls, 3);
		assert.strictEqual(ctx.kind, "tool");
		assert.strictEqual(ctx.detail, "read");
	});

	it("hasRepeatedToolCall returns null when not looping", () => {
		assert.strictEqual(hasRepeatedToolCall([{ name: "read", target: "a.txt" }], 3), null);
	});

	it("checkLoop reports looping with context for a chain", () => {
		const words = "let me reconsider the plan ".repeat(3).split(" ");
		const verdict = checkLoop({ words, threshold: 2 });
		assert.strictEqual(verdict.looping, true);
		assert.strictEqual(verdict.context.kind, "chain");
	});

	it("checkLoop reports looping with context for a tool call", () => {
		const toolCalls = Array.from({ length: 4 }, () => ({ name: "read", target: "file.txt" }));
		const verdict = checkLoop({ words: [], threshold: 3, toolCalls });
		assert.strictEqual(verdict.looping, true);
		assert.strictEqual(verdict.context.kind, "tool");
		assert.strictEqual(verdict.context.detail, "read");
	});

	it("checkLoop reports no loop with null context", () => {
		const verdict = checkLoop({ words: "the quick brown fox".split(" "), threshold: 2 });
		assert.strictEqual(verdict.looping, false);
		assert.strictEqual(verdict.context, null);
	});
});
