import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";

// ---------------------------------------------------------------------------
// withRootSpan tests — shared root-span wrapper in index.js
// ---------------------------------------------------------------------------

describe("withRootSpan", () => {
	it("runs fn inside a span and sets OK status and ends on success", async () => {
		const { withRootSpan } = await import("../../src/engine/index.js");
		const calls = [];
		const tracer = {
			startSpan: (name, options) => {
				calls.push(["start", name, options?.kind, options?.attributes]);
				return {
					setStatus: (st) => calls.push(["status", st.code]),
					recordException: () => calls.push(["exception"]),
					end: () => calls.push(["end"]),
				};
			},
		};
		const result = await withRootSpan(
			"agent.turn",
			{ "mz.turn.provider": "openai" },
			async () => "ok",
			tracer,
		);
		assert.equal(result, "ok");
		assert.deepEqual(calls[0], [
			"start",
			"agent.turn",
			SpanKind.INTERNAL,
			{ "mz.turn.provider": "openai" },
		]);
		assert.deepEqual(calls[1], ["status", SpanStatusCode.OK]);
		assert.deepEqual(calls[2], ["end"]);
	});

	it("records the exception, sets ERROR status and rethrows on failure", async () => {
		const { withRootSpan } = await import("../../src/engine/index.js");
		const calls = [];
		const tracer = {
			startSpan: () => ({
				setStatus: (st) => calls.push(["status", st.code]),
				recordException: () => calls.push(["exception"]),
				end: () => calls.push(["end"]),
			}),
		};
		await assert.rejects(
			withRootSpan(
				"agent.index",
				undefined,
				async () => {
					throw new Error("boom");
				},
				tracer,
			),
			/boom/,
		);
		assert.deepEqual(calls[0], ["exception"]);
		assert.deepEqual(calls[1], ["status", SpanStatusCode.ERROR]);
		assert.deepEqual(calls[2], ["end"]);
	});

	it("handles a synchronous throw inside fn", async () => {
		const { withRootSpan } = await import("../../src/engine/index.js");
		const calls = [];
		const tracer = {
			startSpan: () => ({
				setStatus: (st) => calls.push(["status", st.code]),
				recordException: () => calls.push(["exception"]),
				end: () => calls.push(["end"]),
			}),
		};
		await assert.rejects(
			withRootSpan(
				"agent.turn",
				undefined,
				() => {
					throw new Error("sync boom");
				},
				tracer,
			),
			/sync boom/,
		);
		assert.deepEqual(calls[0], ["exception"]);
		assert.deepEqual(calls[1], ["status", SpanStatusCode.ERROR]);
		assert.deepEqual(calls[2], ["end"]);
	});

	it("stays inert on the no-op tracer path (telemetry disabled)", async () => {
		const { withRootSpan } = await import("../../src/engine/index.js");
		// With no tracer injected, getSpanTracer() falls back to the no-op
		// tracer; the wrapper must not throw and must resolve the result.
		const result = await withRootSpan("agent.turn", undefined, async () => "ok");
		assert.equal(result, "ok");
	});
});
