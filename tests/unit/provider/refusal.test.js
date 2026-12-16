/**
 * Tests for model refusal detection and the ModelRefusalError type.
 * @see {@link src/provider/refusal.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { detectRefusal, ModelRefusalError } from "../../../src/provider/refusal.js";

describe("ModelRefusalError", () => {
	it("is an Error subclass", () => {
		const err = new ModelRefusalError("content_filter");
		assert.ok(err instanceof Error);
		assert.ok(err instanceof ModelRefusalError);
	});

	it("carries the reason and name", () => {
		const err = new ModelRefusalError("refusal");
		assert.strictEqual(err.name, "ModelRefusalError");
		assert.strictEqual(err.reason, "refusal");
		assert.match(err.message, /refusal/);
	});

	it("carries provider and model context", () => {
		const err = new ModelRefusalError("content_filter", { provider: "openai", model: "gpt-4o" });
		assert.strictEqual(err.provider, "openai");
		assert.strictEqual(err.model, "gpt-4o");
	});
});

describe("detectRefusal", () => {
	it("detects a content_filter finish_reason", () => {
		assert.strictEqual(
			detectRefusal({ response_metadata: { finish_reason: "content_filter" } }),
			"content_filter",
		);
	});

	it("detects a refusal finish_reason", () => {
		assert.strictEqual(
			detectRefusal({ response_metadata: { finish_reason: "refusal" } }),
			"refusal",
		);
	});

	it("detects a stop_reason of content_filter", () => {
		assert.strictEqual(detectRefusal({ stop_reason: "content_filter" }), "content_filter");
	});

	it("detects a refusal payload", () => {
		assert.strictEqual(detectRefusal({ refusal: "The model refused" }), "refusal");
	});

	it("detects a refusal content block", () => {
		assert.strictEqual(
			detectRefusal({ content: [{ type: "refusal", refusal: "blocked" }] }),
			"refusal",
		);
	});

	it("does not detect a non-refusal finish reason", () => {
		assert.strictEqual(detectRefusal({ response_metadata: { finish_reason: "stop" } }), undefined);
	});

	it("does not detect a refusal on a message without metadata", () => {
		assert.strictEqual(detectRefusal({}), undefined);
	});

	it("does not throw on malformed input", () => {
		assert.strictEqual(detectRefusal(null), undefined);
		assert.strictEqual(detectRefusal(undefined), undefined);
		assert.strictEqual(detectRefusal("string"), undefined);
	});
});
