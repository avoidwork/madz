/**
 * Tests for model refusal handling in the stream consumer.
 * @see {@link src/stream/consume.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { AIMessageChunk } from "@langchain/core/messages";
import { consumeStream } from "../../../src/stream/consume.js";
import { ModelRefusalError } from "../../../src/provider/refusal.js";

/**
 * Build an async iterable of `[namespace, mode, payload]` tuples.
 * @param {Array<Array<unknown>>} chunks
 * @returns {AsyncIterable<Array<unknown>>}
 */
function makeStream(chunks) {
	return (async function* () {
		for (const chunk of chunks) {
			yield chunk;
		}
	})();
}

const ev = (msg) => [[], "messages", [msg, {}]];
const say = (id, text, extra = {}) => new AIMessageChunk({ id, content: text, ...extra });

describe("consumeStream model refusal", () => {
	it("rejects with ModelRefusalError on an orchestrator content_filter refusal", async () => {
		const stream = makeStream([
			ev(say("A", "partial", { response_metadata: { finish_reason: "content_filter" } })),
		]);
		await assert.rejects(consumeStream(stream), ModelRefusalError);
	});

	it("rejects with ModelRefusalError on an orchestrator refusal finish reason", async () => {
		const stream = makeStream([
			ev(say("A", "partial", { response_metadata: { finish_reason: "refusal" } })),
		]);
		await assert.rejects(consumeStream(stream), ModelRefusalError);
	});

	it("does not reject on a non-refusal finish reason", async () => {
		const stream = makeStream([
			ev(say("A", "done", { response_metadata: { finish_reason: "stop" } })),
		]);
		const result = await consumeStream(stream);
		assert.strictEqual(result.content, "done");
	});

	it("does not reject on a subagent refusal (surfaced as task result)", async () => {
		const stream = makeStream([
			[
				["tools:abc"],
				"messages",
				[say("S", "sub", { response_metadata: { finish_reason: "content_filter" } }), {}],
			],
		]);
		const result = await consumeStream(stream);
		assert.strictEqual(result.content, "");
	});

	it("does not reject on a subagent refusal when subagent detection is enabled", async () => {
		const stream = makeStream([
			[
				["tools:abc"],
				"messages",
				[say("S", "sub", { response_metadata: { finish_reason: "refusal" } }), {}],
			],
		]);
		const result = await consumeStream(stream, undefined, { subagent: true });
		assert.strictEqual(result.content, "");
	});
});
