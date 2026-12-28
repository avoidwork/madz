/**
 * consumeStream returns the loop context captured at flag time (issue 2814),
 * so the TUI can compose an informative nudge instead of the generic one.
 */

import { describe, it, after } from "node:test";
import assert from "node:assert";
import { AIMessageChunk } from "@langchain/core/messages";
import { createSegmentLoopDetector, destroyPool } from "../../../src/stream/loopDetector.js";
import { checkLoop } from "../../../src/stream/loopCheck.js";
import { consumeStream } from "../../../src/stream/consume.js";

after(async () => {
	await destroyPool();
});

const inline = { run: async (task) => checkLoop(task) };
const detector = () => createSegmentLoopDetector({ runner: inline });
const ev = (msg) => [[], "messages", [msg, {}]];
const say = (id, text, extra = {}) => new AIMessageChunk({ id, content: text, ...extra });

describe("consumeStream loopContext (issue 2814)", () => {
	it("returns the chain context for a text loop", async () => {
		const d = detector();
		const stream = (async function* () {
			for (let i = 0; i < 5; i++) yield ev(say("A", "let me reconsider the plan "));
		})();
		const result = await consumeStream(stream, undefined, { loopDetector: d });
		assert.strictEqual(result.loopDetected, true);
		assert.strictEqual(result.loopContext.kind, "chain");
		assert.strictEqual(typeof result.loopContext.detail, "string");
	});

	it("returns null context when no loop is flagged", async () => {
		const d = detector();
		const stream = (async function* () {
			yield ev(say("A", "The quick brown fox jumps over the lazy dog. "));
		})();
		const result = await consumeStream(stream, undefined, { loopDetector: d });
		assert.strictEqual(result.loopDetected, false);
		assert.strictEqual(result.loopContext, null);
	});

	it("returns the tool context for a tool-call loop", async () => {
		const d = detector();
		const stream = (async function* () {
			for (let i = 0; i < 4; i++) {
				yield [[], "tools", { event: "on_tool_start", name: "read", input: { path: "file.txt" } }];
			}
		})();
		const result = await consumeStream(stream, undefined, { loopDetector: d });
		assert.strictEqual(result.loopDetected, true);
		assert.strictEqual(result.loopContext.kind, "tool");
		assert.strictEqual(result.loopContext.detail, "read");
	});

	it("context survives stream abandonment (captured at flag time)", async () => {
		const d = detector();
		let iterations = 0;
		const stream = (async function* () {
			while (true) {
				iterations += 1;
				yield ev(say("A", "let me reconsider the plan "));
			}
		})();
		const result = await consumeStream(stream, undefined, { loopDetector: d });
		assert.strictEqual(result.loopDetected, true);
		assert.ok(result.loopContext, "context is present even though the stream was abandoned");
		assert.ok(iterations < 100, "the stream was abandoned, not drained");
	});
});
