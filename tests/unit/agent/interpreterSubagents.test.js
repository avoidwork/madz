import { describe, it } from "node:test";
import assert from "node:assert";

const SUBAGENT_NAMES = ["coding", "search", "debug", "research"];

describe("buildInterpreterSubagentOptions", () => {
	it("returns bridge options with the default concurrency when unconfigured", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		const options = buildInterpreterSubagentOptions({ agent: {} }, SUBAGENT_NAMES);
		assert.strictEqual(options.subagents, true);
		assert.strictEqual(options.maxSubagentConcurrency, 8);
	});

	it("honors a configured concurrency", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		const options = buildInterpreterSubagentOptions(
			{ agent: { interpreterSubagentConcurrency: 3 } },
			SUBAGENT_NAMES,
		);
		assert.strictEqual(options.maxSubagentConcurrency, 3);
	});

	it("rejects non-positive-integer concurrency", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		for (const bad of [0, -1, 1.5, "8", NaN]) {
			assert.throws(
				() =>
					buildInterpreterSubagentOptions(
						{ agent: { interpreterSubagentConcurrency: bad } },
						SUBAGENT_NAMES,
					),
				/positive integer/,
				`Expected throw for concurrency=${String(bad)}`,
			);
		}
	});

	it("accepts an allowlist of configured subagent names", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		const options = buildInterpreterSubagentOptions(
			{ agent: { interpreterSubagents: ["coding", "research"] } },
			SUBAGENT_NAMES,
		);
		assert.strictEqual(options.subagents, true);
	});

	it("rejects an allowlist naming an unknown subagent", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		assert.throws(
			() =>
				buildInterpreterSubagentOptions(
					{ agent: { interpreterSubagents: ["coding", "nope"] } },
					SUBAGENT_NAMES,
				),
			/unknown subagent/,
		);
	});

	it("rejects an allowlist with empty strings, duplicates, or non-strings", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		assert.throws(
			() =>
				buildInterpreterSubagentOptions({ agent: { interpreterSubagents: [""] } }, SUBAGENT_NAMES),
			/non-empty strings/,
		);
		assert.throws(
			() =>
				buildInterpreterSubagentOptions(
					{ agent: { interpreterSubagents: ["coding", "coding"] } },
					SUBAGENT_NAMES,
				),
			/duplicate/,
		);
		assert.throws(
			() =>
				buildInterpreterSubagentOptions({ agent: { interpreterSubagents: [42] } }, SUBAGENT_NAMES),
			/non-empty strings/,
		);
		assert.throws(
			() =>
				buildInterpreterSubagentOptions(
					{ agent: { interpreterSubagents: "coding" } },
					SUBAGENT_NAMES,
				),
			/array of strings/,
		);
	});

	it("treats an empty allowlist as allow-all", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");
		const options = buildInterpreterSubagentOptions(
			{ agent: { interpreterSubagents: [] } },
			SUBAGENT_NAMES,
		);
		assert.strictEqual(options.subagents, true);
	});
});

describe("createInterpreterAllowlistMiddleware", () => {
	it("passes task calls through when no allowlist is configured", async () => {
		const { createInterpreterAllowlistMiddleware } =
			await import("../../../src/agent/interpreterSubagents.js");
		const mw = createInterpreterAllowlistMiddleware({ agent: { interpreterSubagents: [] } });
		const request = {
			toolCall: { name: "task", args: { subagent_type: "coding" }, id: "c1" },
		};
		let called = false;
		const result = await mw.wrapToolCall(request, async () => {
			called = true;
			return { passthrough: true };
		});
		assert.strictEqual(called, true);
		assert.deepStrictEqual(result, { passthrough: true });
	});

	it("passes allowlisted task calls through", async () => {
		const { createInterpreterAllowlistMiddleware } =
			await import("../../../src/agent/interpreterSubagents.js");
		const mw = createInterpreterAllowlistMiddleware({
			agent: { interpreterSubagents: ["coding"] },
		});
		const request = {
			toolCall: { name: "task", args: { subagent_type: "coding" }, id: "c1" },
		};
		let called = false;
		const result = await mw.wrapToolCall(request, async () => {
			called = true;
			return { passthrough: true };
		});
		assert.strictEqual(called, true);
		assert.deepStrictEqual(result, { passthrough: true });
	});

	it("rejects task calls outside the allowlist with a structured error", async () => {
		const { createInterpreterAllowlistMiddleware } =
			await import("../../../src/agent/interpreterSubagents.js");
		const mw = createInterpreterAllowlistMiddleware({
			agent: { interpreterSubagents: ["coding"] },
		});
		const request = {
			toolCall: { name: "task", args: { subagent_type: "research" }, id: "c2" },
		};
		let called = false;
		const result = await mw.wrapToolCall(request, async () => {
			called = true;
			return { passthrough: true };
		});
		assert.strictEqual(called, false, "handler must not run for blocked dispatch");
		assert.strictEqual(result.status, "error");
		assert.ok(result.content.includes("not allowed"), `Got: ${result.content}`);
		assert.ok(result.content.includes("coding"), "error lists allowed types");
		assert.strictEqual(result.tool_call_id, "c2");
	});

	it("does not intercept non-task tool calls", async () => {
		const { createInterpreterAllowlistMiddleware } =
			await import("../../../src/agent/interpreterSubagents.js");
		const mw = createInterpreterAllowlistMiddleware({
			agent: { interpreterSubagents: ["coding"] },
		});
		const request = {
			toolCall: { name: "file", args: { path: "/tmp" }, id: "c3" },
		};
		let called = false;
		const result = await mw.wrapToolCall(request, async () => {
			called = true;
			return { passthrough: true };
		});
		assert.strictEqual(called, true);
		assert.deepStrictEqual(result, { passthrough: true });
	});
});
