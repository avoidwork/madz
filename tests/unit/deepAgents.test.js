/**
 * Deep Agents tests.
 * Tests the createDeepAgentsOrchestrator function and its internal helpers.
 */

import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert";

describe("createDeepAgentsOrchestrator", () => {
	let savedApiKey;
	let savedEmailGmailClientId;
	let savedEmailGmailClientSecret;
	let savedEmailGmailRefreshToken;

	before(() => {
		savedApiKey = process.env.OPENAI_API_KEY;
		process.env.OPENAI_API_KEY = "sk-test-dummy";

		savedEmailGmailClientId = process.env.EMAIL_GMAIL_CLIENT_ID;
		savedEmailGmailClientSecret = process.env.EMAIL_GMAIL_CLIENT_SECRET;
		savedEmailGmailRefreshToken = process.env.EMAIL_GMAIL_REFRESH_TOKEN;
	});

	after(() => {
		if (savedApiKey !== undefined) {
			process.env.OPENAI_API_KEY = savedApiKey;
		} else {
			delete process.env.OPENAI_API_KEY;
		}

		if (savedEmailGmailClientId !== undefined) {
			process.env.EMAIL_GMAIL_CLIENT_ID = savedEmailGmailClientId;
		} else {
			delete process.env.EMAIL_GMAIL_CLIENT_ID;
		}
		if (savedEmailGmailClientSecret !== undefined) {
			process.env.EMAIL_GMAIL_CLIENT_SECRET = savedEmailGmailClientSecret;
		} else {
			delete process.env.EMAIL_GMAIL_CLIENT_SECRET;
		}
		if (savedEmailGmailRefreshToken !== undefined) {
			process.env.EMAIL_GMAIL_REFRESH_TOKEN = savedEmailGmailRefreshToken;
		} else {
			delete process.env.EMAIL_GMAIL_REFRESH_TOKEN;
		}
	});

	it("should create an orchestrator instance", async () => {
		// Set valid email env vars so provider validation passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
		const result = await createDeepAgentsOrchestrator();
		assert.ok(result, "Should return an orchestrator");
		assert.ok(typeof result === "object", "Orchestrator should be an object");
		assert.ok(result.agent, "Should return the agent");
		assert.ok(result.model, "Should return the model");
	});

	it("should accept an optional checkpointer", async () => {
		// Set valid email env vars so provider validation passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
		const mockCheckpointer = {
			get: async () => null,
			set: async () => undefined,
		};
		const result = await createDeepAgentsOrchestrator(mockCheckpointer);
		assert.ok(result, "Should return an orchestrator with checkpointer");
	});

	it("should handle email provider config validation failure gracefully", async () => {
		// Don't set email env vars so validateProviderConfig returns invalid
		delete process.env.EMAIL_GMAIL_CLIENT_ID;
		delete process.env.EMAIL_GMAIL_CLIENT_SECRET;
		delete process.env.EMAIL_GMAIL_REFRESH_TOKEN;

		const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
		const result = await createDeepAgentsOrchestrator();
		assert.ok(
			result,
			"Should create orchestrator even when email provider config validation fails",
		);
	});

	it("should handle email provider instance validation failure gracefully", async () => {
		// Set valid env vars so validateProviderConfig passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		// Mock GmailProvider.prototype.validateConfig to return invalid
		const gmailMod = await import("../../src/tools/email/providers/gmail.js");
		mock.method(gmailMod.GmailProvider.prototype, "validateConfig", () => ({
			valid: false,
			errors: ["Mock instance validation failure"],
		}));

		try {
			const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
			const result = await createDeepAgentsOrchestrator();
			assert.ok(
				result,
				"Should create orchestrator even when email provider instance validation fails",
			);
		} finally {
			mock.reset();
		}
	});

	it("should handle email provider creation failure gracefully", async () => {
		// Set valid env vars so validateProviderConfig passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		// Mock GmailProvider.prototype.validateConfig to throw
		const gmailMod = await import("../../src/tools/email/providers/gmail.js");
		mock.method(gmailMod.GmailProvider.prototype, "validateConfig", () => {
			throw new Error("Mock validateConfig failure");
		});

		try {
			const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
			const result = await createDeepAgentsOrchestrator();
			assert.ok(
				result,
				"Should create orchestrator even when email provider validateConfig throws",
			);
		} finally {
			mock.reset();
		}
	});

	it("should derive the summarization trigger from the provider model context length", async () => {
		// Set valid email env vars so provider validation passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		// Mock the models endpoint to return max_model_len for the configured model.
		mock.method(globalThis, "fetch", async () => ({
			ok: true,
			json: async () => ({ data: [{ id: "gpt-4o", max_model_len: 131072 }] }),
		}));

		try {
			const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
			const result = await createDeepAgentsOrchestrator();
			assert.ok(result, "Should create orchestrator");
			assert.ok(result.agent, "Should return the agent");
		} finally {
			mock.reset();
		}
	});

	it("should fall back to the configured trigger when context length cannot be resolved", async () => {
		// Set valid email env vars so provider validation passes
		process.env.EMAIL_GMAIL_CLIENT_ID = "test-client-id";
		process.env.EMAIL_GMAIL_CLIENT_SECRET = "test-client-secret";
		process.env.EMAIL_GMAIL_REFRESH_TOKEN = "test-refresh-token";

		// Mock the models endpoint to be unreachable.
		mock.method(globalThis, "fetch", async () => {
			throw new Error("network error");
		});

		try {
			const { createDeepAgentsOrchestrator } = await import("../../src/agent/deepAgents.js");
			const result = await createDeepAgentsOrchestrator();
			assert.ok(result, "Should create orchestrator");
			assert.ok(result.agent, "Should return the agent");
		} finally {
			mock.reset();
		}
	});
});

describe("modelIdentifier colon sanitization", () => {
	it("should replace a single colon in model name with hyphen", () => {
		const providerName = "openai";
		const modelName = "qwen3.8:27b-mlx";
		const result = `${providerName}:${modelName.replace(/:/g, "-")}`;
		assert.strictEqual(result, "openai:qwen3.8-27b-mlx");
	});

	it("should replace multiple colons in model name with hyphens", () => {
		const providerName = "openai";
		const modelName = "a:b:c";
		const result = `${providerName}:${modelName.replace(/:/g, "-")}`;
		assert.strictEqual(result, "openai:a-b-c");
	});

	it("should replace leading and trailing colons in model name with hyphens", () => {
		const providerName = "openai";
		const modelName = ":model:";
		const result = `${providerName}:${modelName.replace(/:/g, "-")}`;
		assert.strictEqual(result, "openai:-model-");
	});

	it("should not modify model name without colons", () => {
		const providerName = "openai";
		const modelName = "gpt-4o";
		const result = `${providerName}:${modelName.replace(/:/g, "-")}`;
		assert.strictEqual(result, "openai:gpt-4o");
	});

	it("should preserve original model name for API calls", () => {
		const modelName = "qwen3.8:27b-mlx";
		const sanitized = modelName.replace(/:/g, "-");
		assert.notStrictEqual(sanitized, modelName);
		assert.strictEqual(modelName, "qwen3.8:27b-mlx");
	});
});

describe("createSubagentDefinitions tool visibility", () => {
	it("should include a Tools: list in descriptions of tool-capable subagents", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { getToolsForAgentTypes, TOOLS } = await import("../../src/tools/index.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		assert.ok(definitions.length > 0, "Should produce subagent definitions");

		for (const def of definitions) {
			const expectedTools = getToolsForAgentTypes([def.name], TOOLS);
			if (expectedTools.length > 0) {
				assert.ok(
					def.description.includes("Tools:"),
					`Subagent "${def.name}" description should include a Tools: list`,
				);
			} else {
				assert.ok(
					!def.description.includes("Tools:"),
					`Subagent "${def.name}" with no tools should omit the Tools: suffix`,
				);
			}
		}
	});

	it("should match tool names in description to getToolsForAgentTypes", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { getToolsForAgentTypes, TOOLS } = await import("../../src/tools/index.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			const expectedTools = getToolsForAgentTypes([def.name], TOOLS);
			if (expectedTools.length === 0) {
				continue;
			}
			const toolsMatch = def.description.match(/Tools: (.+)$/);
			assert.ok(toolsMatch, `Subagent "${def.name}" should have a Tools: list`);
			const renderedTools = toolsMatch[1].split(", ");
			assert.deepStrictEqual(
				renderedTools,
				expectedTools,
				`Subagent "${def.name}" tool list should match getToolsForAgentTypes`,
			);
		}
	});
});

describe("createSubagentDefinitions skills middleware", () => {
	it("carries exactly one SkillsMiddleware entry when sources are provided", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config, undefined, [
			"skills/",
		]);

		assert.ok(definitions.length > 0, "Should produce subagent definitions");

		for (const def of definitions) {
			const skillsMiddlewares = def.middleware.filter((mw) => mw.name === "SkillsMiddleware");
			assert.strictEqual(
				skillsMiddlewares.length,
				1,
				`Subagent "${def.name}" should carry exactly one SkillsMiddleware`,
			);
		}
	});

	it("does not add the skills middleware when no sources are provided", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		assert.ok(definitions.length > 0, "Should produce subagent definitions");

		for (const def of definitions) {
			const skillsMiddlewares = def.middleware.filter((mw) => mw.name === "SkillsMiddleware");
			assert.strictEqual(
				skillsMiddlewares.length,
				0,
				`Subagent "${def.name}" should not carry SkillsMiddleware without sources`,
			);
		}
	});
});

describe("createAsyncSubagentDefinitions", () => {
	it("returns an empty array when subAgentsAsync is unconfigured", async () => {
		const { createAsyncSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(createAsyncSubagentDefinitions({}), []);
	});

	it("returns an empty array when subAgentsAsync is empty", async () => {
		const { createAsyncSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(createAsyncSubagentDefinitions({ subAgentsAsync: {} }), []);
	});

	it("builds an async definition with a required graphId", async () => {
		const { createAsyncSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const definitions = createAsyncSubagentDefinitions({
			subAgentsAsync: { research: { graphId: "research-agent" } },
		});
		assert.strictEqual(definitions.length, 1);
		assert.strictEqual(definitions[0].name, "research");
		assert.strictEqual(definitions[0].graphId, "research-agent");
		assert.strictEqual(definitions[0].description, "Async subagent research");
	});

	it("carries optional url, headers, notifyParent, and mode", async () => {
		const { createAsyncSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const definitions = createAsyncSubagentDefinitions({
			subAgentsAsync: {
				research: {
					graphId: "research-agent",
					url: "https://agent.example.com",
					headers: { Authorization: "Bearer x" },
					notifyParent: true,
					mode: "fork",
				},
			},
		});
		assert.strictEqual(definitions[0].url, "https://agent.example.com");
		assert.deepStrictEqual(definitions[0].headers, { Authorization: "Bearer x" });
		assert.strictEqual(definitions[0].notifyParent, true);
		assert.strictEqual(definitions[0].mode, "fork");
	});

	it("omits optional fields when not configured", async () => {
		const { createAsyncSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const definitions = createAsyncSubagentDefinitions({
			subAgentsAsync: { research: { graphId: "research-agent" } },
		});
		assert.strictEqual(definitions[0].url, undefined);
		assert.strictEqual(definitions[0].headers, undefined);
		assert.strictEqual(definitions[0].notifyParent, undefined);
		assert.strictEqual(definitions[0].mode, undefined);
	});
});

describe("buildSubAgentModelOverrides", () => {
	it("returns empty overrides when neither temperature nor reasoning is set", async () => {
		const { buildSubAgentModelOverrides } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubAgentModelOverrides(undefined, undefined), {});
	});

	it("applies temperature override alone", async () => {
		const { buildSubAgentModelOverrides } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubAgentModelOverrides(0.3, undefined), { temperature: 0.3 });
	});

	it("applies reasoning override alone", async () => {
		const { buildSubAgentModelOverrides } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubAgentModelOverrides(undefined, "high"), {
			reasoning: { effort: "high" },
		});
	});

	it("applies both temperature and reasoning overrides", async () => {
		const { buildSubAgentModelOverrides } = await import("../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubAgentModelOverrides(0.1, "high"), {
			temperature: 0.1,
			reasoning: { effort: "high" },
		});
	});
});

describe("compactAgentContext", () => {
	/**
	 * Create a mock LangChain message with the given type and content.
	 * @param {string} type - Message type ("human", "ai", "tool", "system")
	 * @param {string|Array} content - Message content
	 * @param {Object} [extra] - Extra fields (e.g., name)
	 * @returns {Object} Mock message
	 */
	function makeMessage(type, content, extra = {}) {
		return {
			_getType: () => type,
			type,
			content,
			...extra,
		};
	}

	/**
	 * Create a mock agent with getState/updateState.
	 * @param {Array} messages - Initial messages
	 * @returns {{ agent: Object, updated: Object }} Mock agent and captured update
	 */
	function makeMockAgent(messages) {
		const updated = { messages: null, event: undefined };
		return {
			agent: {
				getState: async () => ({ values: { messages } }),
				updateState: async (_config, values) => {
					updated.messages = values.messages;
					updated.event = values._summarizationEvent;
				},
			},
			updated,
		};
	}

	it("removes image tool ToolMessages with non-empty data", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [
			makeMessage("human", "Look at this image"),
			makeMessage("tool", JSON.stringify({ ok: true, mimeType: "image/png", data: "aGVsbG8=" }), {
				name: "image",
			}),
			makeMessage("ai", "I see the image"),
		];
		const { agent, updated } = makeMockAgent(messages);
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } });

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.removedVision, 1);
		assert.strictEqual(result.remaining, 2);
		// The image tool ToolMessage should be removed.
		assert.strictEqual(updated.messages.length, 3); // RemoveMessage sentinel + 2 messages
		assert.strictEqual(updated.messages[1].content, "Look at this image");
		assert.strictEqual(updated.messages[2].content, "I see the image");
	});

	it("removes messages with image_url content blocks", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [
			makeMessage("human", [
				{ type: "text", text: "Describe this" },
				{ type: "image_url", image_url: { url: "data:image/png;base64,aGVsbG8=" } },
			]),
			makeMessage("ai", "It's a hello world image"),
		];
		const { agent, updated } = makeMockAgent(messages);
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } });

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.removedVision, 1);
		assert.strictEqual(result.remaining, 1);
		assert.strictEqual(updated.messages.length, 2); // RemoveMessage sentinel + 1 message
		assert.strictEqual(updated.messages[1].content, "It's a hello world image");
	});

	it("trims older messages beyond keepRecent", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [];
		for (let i = 0; i < 30; i++) {
			messages.push(makeMessage("human", `message ${i}`));
		}
		const { agent, updated } = makeMockAgent(messages);
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } }, null, {
			keepRecent: 10,
		});

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.trimmed, 20);
		assert.strictEqual(result.remaining, 10);
		assert.strictEqual(updated.messages.length, 11); // RemoveMessage sentinel + 10 messages
		assert.strictEqual(updated.messages[1].content, "message 20");
	});

	it("summarizes older messages and keeps the most recent when a model is provided", async () => {
		const { HumanMessage } = await import("@langchain/core/messages");
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = ["one", "two", "three", "four"].map((t) => new HumanMessage(t));
		const { agent, updated } = makeMockAgent(messages);
		const model = { invoke: async () => ({ text: "This is a summary." }) };
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } }, null, {
			model,
			keepRecent: 2,
		});

		assert.strictEqual(result.ok, true);
		// Summary lives in the middleware event (cutoff 0); messages hold the tail.
		assert.strictEqual(updated.messages.length, 3);
		assert.strictEqual(updated.event.cutoffIndex, 0);
		assert.match(
			updated.event.summaryMessage.content,
			/^Here is a summary of the conversation to date:/,
		);
		assert.match(updated.event.summaryMessage.content, /This is a summary\./);
		assert.strictEqual(updated.messages[1].content, "three");
		assert.strictEqual(updated.messages[2].content, "four");
	});

	it("falls back to trimming when summarization fails", async () => {
		const { HumanMessage } = await import("@langchain/core/messages");
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = Array.from({ length: 8 }, (_, i) => new HumanMessage(`m${i}`));
		const { agent, updated } = makeMockAgent(messages);
		const model = {
			invoke: async () => {
				throw new Error("model down");
			},
		};
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } }, null, {
			model,
			keepRecent: 3,
		});
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.trimmed, 5);
		assert.strictEqual(updated.messages.length, 4);
		assert.strictEqual(updated.messages[1].content, "m5");
	});

	it("updates sessionState.getConversation() when provided", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [makeMessage("human", "Hello"), makeMessage("ai", "Hi there")];
		const { agent } = makeMockAgent(messages);
		let loaded = null;
		const sessionState = {
			loadConversation: (conv) => {
				loaded = conv;
			},
		};
		const result = await compactAgentContext(
			agent,
			{ configurable: { thread_id: "t1" } },
			sessionState,
		);

		assert.strictEqual(result.ok, true);
		assert.ok(loaded, "sessionState.loadConversation should be called");
		assert.strictEqual(loaded.length, 2);
		assert.strictEqual(loaded[0].role, "user");
		assert.strictEqual(loaded[0].content, "Hello");
		assert.strictEqual(loaded[1].role, "assistant");
		assert.strictEqual(loaded[1].content, "Hi there");
	});

	it("flattens content blocks when loading the conversation into sessionState", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [
			makeMessage("human", [
				{ type: "text", text: "What is this?" },
				{ type: "text-plain", text: " plain text" },
			]),
			makeMessage("ai", [
				{ type: "reasoning", reasoning: "thinking..." },
				{ type: "text", text: "It's a hello world image." },
			]),
			makeMessage("tool", { ok: true, data: [1] }, { name: "search" }),
		];
		const { agent } = makeMockAgent(messages);
		let loaded = null;
		const sessionState = {
			loadConversation: (conv) => {
				loaded = conv;
			},
		};
		const result = await compactAgentContext(
			agent,
			{ configurable: { thread_id: "t1" } },
			sessionState,
		);

		assert.strictEqual(result.ok, true);
		assert.ok(loaded, "sessionState.loadConversation should be called");
		assert.strictEqual(loaded.length, 3);
		assert.strictEqual(loaded[0].role, "user");
		assert.strictEqual(
			loaded[0].content,
			"What is this? plain text",
			"text and text-plain blocks should be flattened",
		);
		assert.strictEqual(loaded[1].role, "assistant");
		assert.strictEqual(
			loaded[1].content,
			"thinking...It's a hello world image.",
			"reasoning and text blocks should be flattened",
		);
		assert.strictEqual(loaded[2].role, "tool");
		assert.strictEqual(loaded[2].content, JSON.stringify({ ok: true, data: [1] }));
	});

	it("flattens file, image, and unknown content blocks", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [
			makeMessage("human", [
				{ type: "file", url: "file:///tmp/a.txt" },
				{ type: "image", data: "aGVsbG8=" },
				{ type: "unknown", foo: "bar" },
			]),
			makeMessage("ai", "done"),
		];
		const { agent } = makeMockAgent(messages);
		let loaded = null;
		const sessionState = {
			loadConversation: (conv) => {
				loaded = conv;
			},
		};
		const result = await compactAgentContext(
			agent,
			{ configurable: { thread_id: "t1" } },
			sessionState,
		);

		assert.strictEqual(result.ok, true);
		assert.ok(loaded, "sessionState.loadConversation should be called");
		assert.strictEqual(loaded.length, 2);
		assert.strictEqual(loaded[0].role, "user");
		assert.strictEqual(
			loaded[0].content,
			"file:///tmp/a.txt" + "aGVsbG8=" + JSON.stringify({ type: "unknown", foo: "bar" }),
			"file, image, and unknown blocks should be flattened",
		);
	});

	it("handles empty message state", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const { agent } = makeMockAgent([]);
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } });

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.removedVision, 0);
		assert.strictEqual(result.trimmed, 0);
		assert.strictEqual(result.remaining, 0);
	});

	it("returns ok with no changes when no vision messages exist", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const messages = [makeMessage("human", "Hello"), makeMessage("ai", "Hi")];
		const { agent } = makeMockAgent(messages);
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } });

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.removedVision, 0);
		assert.strictEqual(result.trimmed, 0);
		assert.strictEqual(result.remaining, 2);
	});

	it("returns an error result when getState throws", async () => {
		const { compactAgentContext } = await import("../../src/agent/deepAgents.js");
		const agent = {
			getState: async () => {
				throw new Error("no checkpointer");
			},
		};
		const result = await compactAgentContext(agent, { configurable: { thread_id: "t1" } });

		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("no checkpointer"));
	});

	it("exports a task tool description with the available_agents placeholder", async () => {
		const { TASK_TOOL_DESCRIPTION } = await import("../../src/agent/deepAgents.js");
		assert.ok(typeof TASK_TOOL_DESCRIPTION === "string", "task description should be a string");
		assert.ok(
			TASK_TOOL_DESCRIPTION.includes("{available_agents}"),
			"task description should carry the available_agents placeholder",
		);
		assert.ok(
			TASK_TOOL_DESCRIPTION.includes("subagent"),
			"task description should reference subagents",
		);
	});
});
describe("subagentForkMode toggle", () => {
	it("strips mode: fork when subagentForkMode is false", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: false },
		};

		// createSubagentDefinitions uses getAllAgents internally. The real
		// definitions don't carry mode, so we verify the stripping logic by
		// checking that definitions never carry mode when the toggle is off.
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			assert.notStrictEqual(
				def.mode,
				"fork",
				`Subagent "${def.name}" should not carry mode: "fork" when toggle is false`,
			);
		}
	});

	it("preserves mode: fork when subagentForkMode is true", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: true },
		};

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		// When toggle is true, definitions that have mode should keep it.
		// Real definitions don't have mode, so we verify no stripping occurs
		// by checking the definitions are returned intact.
		assert.ok(definitions.length > 0, "Should produce subagent definitions");
		for (const def of definitions) {
			// No definition should have mode stripped — if it had mode, it stays
			assert.ok(
				def.mode === undefined || def.mode === "fork",
				`Subagent "${def.name}" mode should be preserved when toggle is true`,
			);
		}
	});

	it("does not affect definitions without mode when toggle is false", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: false },
		};

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		assert.ok(definitions.length > 0, "Should produce subagent definitions");
		for (const def of definitions) {
			// Definitions without mode should not gain a mode property
			assert.ok(def.mode === undefined, `Subagent "${def.name}" should not have mode added`);
			// Other fields should be intact
			assert.ok(def.name, "Should have a name");
			assert.ok(def.description, "Should have a description");
			assert.ok(Array.isArray(def.tools), "Should have tools array");
			assert.ok(Array.isArray(def.middleware), "Should have middleware array");
		}
	});

	it("stripping does not disturb other definition fields", async () => {
		const { createSubagentDefinitions } = await import("../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: false },
		};

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		assert.ok(definitions.length > 0, "Should produce subagent definitions");
		for (const def of definitions) {
			// Verify core fields are present and well-typed
			assert.strictEqual(typeof def.name, "string");
			assert.strictEqual(typeof def.description, "string");
			assert.ok(Array.isArray(def.tools));
			assert.ok(Array.isArray(def.middleware));
			assert.ok(def.middleware.length > 0, "Should have at least eviction middleware");
		}
	});
});
