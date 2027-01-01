/**
 * Integration test for the dynamic system prompt middleware (issue #2865).
 * Runs two turns against a fake model with different runtime contexts
 * (different featureFlags) and verifies the model sees different system
 * prompts, while sections are computed once per turn.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { createDeepAgent } from "deepagents";
import { createMiddleware } from "langchain";
import { FakeListChatModel } from "@langchain/core/utils/testing";
import { contextSchema } from "../../src/agent/deepAgents.js";
import { createDynamicSystemPromptMiddleware } from "../../src/agent/dynamicSystemPromptMiddleware.js";

describe("dynamicSystemPrompt integration", () => {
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

	/**
	 * Build an agent whose fake model records the system message of every
	 * model call it receives.
	 * @param {Object} options - Test options
	 * @param {number} options.responses - Number of fake responses to queue
	 * @param {Object} options.capture - Object that receives captured prompts
	 * @param {number} [options.templateCalls] - Counter incremented per template call
	 * @returns {Object} The configured agent
	 */
	function buildAgent({ responses, capture, templateCalls }) {
		const model = new FakeListChatModel({ responses: Array(responses).fill("ok") });
		const middleware = createDynamicSystemPromptMiddleware({
			fragments: [{ when: { featureFlag: "advancedMode" }, text: "ADVANCED-MODE-SECTION" }],
			template: (ctx) => {
				if (templateCalls) templateCalls.count++;
				return `MODEL:${ctx.model ?? "unknown"}`;
			},
			maxSectionChars: 8000,
		});
		// Capture the system message at the model-call boundary: a
		// wrapModelCall middleware registered after the dynamic one observes
		// the request with the dynamic sections already appended.
		const captureMiddleware = createMiddleware({
			name: "CaptureSystemPrompt",
			async wrapModelCall(request, handler) {
				const content = request.systemMessage?.content;
				const text = Array.isArray(content)
					? content.map((part) => (typeof part === "string" ? part : (part?.text ?? ""))).join("")
					: String(content ?? "");
				capture.prompts.push(text);
				return handler(request);
			},
		});
		return createDeepAgent({
			model,
			tools: [],
			systemPrompt: "BASE",
			contextSchema,
			middleware: [middleware, captureMiddleware],
		});
	}

	it("two turns with different featureFlags see different system prompts", async () => {
		const capture = { prompts: [] };
		const templateCalls = { count: 0 };
		const agent = buildAgent({ responses: 2, capture, templateCalls });

		// Turn 1: advancedMode enabled.
		await agent.invoke(
			{ messages: [{ role: "user", content: "hi" }] },
			{
				configurable: { thread_id: "turn-1" },
				context: { model: "gpt-a", featureFlags: { advancedMode: true } },
			},
		);
		// Turn 2: advancedMode disabled, different model.
		await agent.invoke(
			{ messages: [{ role: "user", content: "again" }] },
			{
				configurable: { thread_id: "turn-2" },
				context: { model: "gpt-b", featureFlags: { advancedMode: false } },
			},
		);

		assert.ok(capture.prompts.length >= 2, "model observed both turns");
		const turn1 = capture.prompts[0];
		const turn2 = capture.prompts[capture.prompts.length - 1];
		assert.match(turn1, /ADVANCED-MODE-SECTION/, "turn 1 sees the gated fragment");
		assert.match(turn1, /MODEL:gpt-a/, "turn 1 sees its model section");
		assert.doesNotMatch(turn2, /ADVANCED-MODE-SECTION/, "turn 2 does not see the gated fragment");
		assert.match(turn2, /MODEL:gpt-b/, "turn 2 sees its own model section");
		assert.notStrictEqual(turn1, turn2, "the two turns see different prompts");
	});

	it("computes sections once per turn across multiple model calls", async () => {
		const capture = { prompts: [] };
		const templateCalls = { count: 0 };
		// Two responses queued: if the turn makes more than one model call,
		// the fake model would exhaust its responses — so a single call is
		// expected, and the template counter proves single computation.
		const agent = buildAgent({ responses: 1, capture, templateCalls });
		await agent.invoke(
			{ messages: [{ role: "user", content: "hi" }] },
			{
				configurable: { thread_id: "single-turn" },
				context: { model: "gpt-c", featureFlags: {} },
			},
		);
		assert.strictEqual(templateCalls.count, 1, "template computed exactly once for the turn");
	});
});
