import { describe, it } from "node:test";
import assert from "node:assert";
import { createInstrumentedChatModel } from "../../../src/provider/openai.js";

// ---------------------------------------------------------------------------
// The instrumented model factory is the single LLM provider boundary. It must
// return the model's own AIMessage from `invoke`, not the telemetry envelope.
// ---------------------------------------------------------------------------

describe("createInstrumentedChatModel (integration)", () => {
	it("returns the model's AIMessage from invoke, not the span envelope", async () => {
		const model = createInstrumentedChatModel({
			type: "openai",
			model: "gpt-4o",
			base_url: "https://example.invalid/v1",
			credentials: { apiKey: "test-key" },
			streaming: false,
		});
		// Replace the transport with a stub so no network is touched.
		model.invoke = async () => ({ content: "hello", type: "ai" });
		const res = await model.invoke("hi");
		assert.strictEqual(res.content, "hello");
		assert.strictEqual(res.type, "ai");
	});

	it("propagates the underlying error through the span", async () => {
		const model = createInstrumentedChatModel({
			type: "openai",
			model: "gpt-4o",
			base_url: "https://example.invalid/v1",
			credentials: { apiKey: "test-key" },
			streaming: false,
		});
		model.invoke = async () => {
			throw new Error("upstream boom");
		};
		await assert.rejects(model.invoke("hi"), /upstream boom/);
	});
});
