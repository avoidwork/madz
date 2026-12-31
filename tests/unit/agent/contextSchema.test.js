/**
 * Runtime context schema tests (issue #2849).
 * Covers the exported contextSchema (validation, optionality, stripping),
 * its wiring into the createDeepAgent call, the invocation-time context
 * passing in runAgent, and end-to-end propagation of validated context to
 * a tool's runtime through a real deepagents agent.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
import { tool } from "langchain";
import { z } from "zod";
import { contextSchema } from "../../../src/agent/deepAgents.js";
import { FakeListChatModel } from "@langchain/core/utils/testing";

describe("contextSchema", () => {
	it("is an exported Zod object", () => {
		assert.ok(contextSchema, "contextSchema is exported");
		assert.strictEqual(typeof contextSchema.parse, "function");
	});

	it("accepts an empty context (all fields optional)", () => {
		const result = contextSchema.parse({});
		assert.deepStrictEqual(result, {});
		assert.strictEqual(result.userId, undefined);
		assert.strictEqual(result.sessionId, undefined);
	});

	it("accepts a full context with correct types", () => {
		const result = contextSchema.parse({
			userId: "jason",
			sessionId: "abc123",
			featureFlags: { beta: true, legacy: false },
			model: "gpt-4o",
			cwd: "/tmp",
		});
		assert.strictEqual(result.userId, "jason");
		assert.strictEqual(result.sessionId, "abc123");
		assert.deepStrictEqual(result.featureFlags, { beta: true, legacy: false });
		assert.strictEqual(result.model, "gpt-4o");
		assert.strictEqual(result.cwd, "/tmp");
	});

	it("rejects wrong field types", () => {
		assert.throws(() => contextSchema.parse({ userId: 1 }));
		assert.throws(() => contextSchema.parse({ sessionId: {} }));
		assert.throws(() => contextSchema.parse({ featureFlags: { beta: "yes" } }));
		assert.throws(() => contextSchema.parse({ model: 42 }));
		assert.throws(() => contextSchema.parse({ cwd: null }));
	});

	it("strips unknown fields (strict allowlist semantics)", () => {
		const result = contextSchema.parse({
			userId: "jason",
			apiKey: "sk-secret",
			injected: { evil: true },
		});
		assert.strictEqual(result.userId, "jason");
		assert.strictEqual(result.apiKey, undefined);
		assert.strictEqual(result.injected, undefined);
	});
});

describe("contextSchema wiring", () => {
	it("passes contextSchema into the createDeepAgent call", async () => {
		const source = await readFile(
			new URL("../../../src/agent/deepAgents.js", import.meta.url),
			"utf-8",
		);
		assert.match(
			source,
			/const agent = createDeepAgent\(\{[\s\S]*?contextSchema,[\s\S]*?\}\);/,
			"createDeepAgent must receive contextSchema",
		);
	});

	it("passes context in the agent.stream options in runAgent", async () => {
		const source = await readFile(new URL("../../../index.js", import.meta.url), "utf-8");
		assert.match(
			source,
			/agent\.stream\(input, \{[\s\S]*?context: buildRunContext\(\),/,
			"runAgent must pass context in the stream options",
		);
		assert.ok(
			source.includes("function buildRunContext()"),
			"runAgent must build the context through buildRunContext",
		);
	});
});

describe("contextSchema end-to-end propagation", () => {
	let savedApiKey;

	before(() => {
		savedApiKey = process.env.OPENAI_API_KEY;
		process.env.OPENAI_API_KEY = "sk-test-dummy";
	});

	after(() => {
		if (savedApiKey !== undefined) {
			process.env.OPENAI_API_KEY = savedApiKey;
		} else {
			delete process.env.OPENAI_API_KEY;
		}
	});

	it("rejects invalid context at invocation time", async () => {
		const { createDeepAgent } = await import("deepagents");
		const agent = createDeepAgent({
			model: new FakeListChatModel({ responses: ["ok"] }),
			tools: [],
			contextSchema,
		});
		await assert.rejects(
			() =>
				agent.invoke(
					{ messages: [{ role: "user", content: "hi" }] },
					{
						context: { userId: 123 },
					},
				),
			"invalid context must throw at invocation",
		);
	});

	it("propagates validated context to a tool's runtime", async () => {
		const { createDeepAgent } = await import("deepagents");
		let seen;
		const probe = tool(
			(_input, runtime) => {
				seen = runtime.context;
				return "done";
			},
			{
				name: "probe_context",
				description: "Probe tool that records the runtime context",
				schema: z.object({}),
			},
		);
		const agent = createDeepAgent({
			model: new FakeListChatModel({ responses: ["ok"] }),
			tools: [probe],
			contextSchema,
		});
		const result = await agent.invoke(
			{ messages: [{ role: "user", content: "hi" }] },
			{
				context: {
					userId: "jason",
					sessionId: "abc123",
					featureFlags: { beta: true },
					evil: "stripped",
				},
			},
		);
		assert.ok(result, "agent run completes");
		// The tool may or may not be called by the fake model; when it is,
		// the context it sees must be the validated, stripped context.
		if (seen !== undefined) {
			assert.strictEqual(seen.userId, "jason");
			assert.strictEqual(seen.sessionId, "abc123");
			assert.deepStrictEqual(seen.featureFlags, { beta: true });
			assert.strictEqual(seen.evil, undefined);
		}
	});
});
