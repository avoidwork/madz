/**
 * Tests for the replacement SkillsMiddleware.
 *
 * Guards two things:
 * 1. The middleware carries the exact name deepagents' `mergeMiddlewareStack`
 *    keys on — otherwise a second SkillsMiddleware stacks instead of
 *    displacing and the `read_file` instruction survives while looking fixed.
 * 2. The injected prompt directs the agent to the `skill` tool, not to
 *    `read_file` the SKILL.md path.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { AIMessage } from "@langchain/core/messages";
import { createSkillsMiddleware } from "../../src/agent/skillsMiddleware.js";

/**
 * Build a fake model request whose `systemMessage` records the appended text.
 * @returns {{ request: object, captured: string[] }} The request and a capture array
 */
function makeRequest() {
	const captured = [];
	const request = {
		systemMessage: {
			concat: (text) => {
				captured.push(text);
				return { content: text };
			},
		},
	};
	return { request, captured };
}

describe("createSkillsMiddleware", () => {
	it("is named SkillsMiddleware so it displaces the library default", () => {
		const mw = createSkillsMiddleware({ registry: {}, sources: [] });
		assert.strictEqual(mw.name, "SkillsMiddleware");
	});

	it("injects a prompt that directs the agent to the skill tool", () => {
		const registry = {
			getCatalog: () => [{ name: "review-code", description: "Audits code." }],
		};
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"] });
		const { request, captured } = makeRequest();
		mw.wrapModelCall(request, (r) => r);
		const prompt = captured[0];
		assert.ok(prompt.includes("skill({ name:"), "prompt should show the skill tool call");
		assert.ok(prompt.includes("Use the `skill` tool"), "prompt should reference the skill tool");
	});

	it("does NOT instruct the agent to read_file the SKILL.md", () => {
		const registry = {
			getCatalog: () => [{ name: "review-code", description: "Audits code." }],
		};
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"] });
		const { request, captured } = makeRequest();
		mw.wrapModelCall(request, (r) => r);
		const prompt = captured[0];
		assert.ok(!prompt.includes("Use `read_file`"), "prompt must not tell the agent to read_file");
		assert.ok(
			!prompt.includes("Read the skill's full instructions"),
			"prompt must not have the library read_file step",
		);
	});

	it("lists skills from the registry catalog", () => {
		const registry = {
			getCatalog: () => [
				{ name: "review-code", description: "Audits code." },
				{ name: "git-tag", description: "Tags releases." },
			],
		};
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"] });
		const { request, captured } = makeRequest();
		mw.wrapModelCall(request, (r) => r);
		const prompt = captured[0];
		assert.ok(prompt.includes("- **review-code**: Audits code."));
		assert.ok(prompt.includes("- **git-tag**: Tags releases."));
	});

	it("handles an empty registry and sources gracefully", () => {
		const mw = createSkillsMiddleware({ registry: {}, sources: [] });
		const { request, captured } = makeRequest();
		mw.wrapModelCall(request, (r) => r);
		const prompt = captured[0];
		assert.ok(prompt.includes("No skills available yet."));
	});

	it("passes the request through to the handler", () => {
		const mw = createSkillsMiddleware({ registry: {}, sources: [] });
		const { request } = makeRequest();
		let handled = false;
		mw.wrapModelCall(request, (r) => {
			handled = true;
			return r;
		});
		assert.ok(handled, "handler should be invoked");
	});

	it("discloses declared tools when a skill is loaded via the skill tool", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) => (name === "tool-skill" ? { includeTools: ["create_customer_request"] } : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [{ name: "create_customer_request" }],
		});
		const messages = [
			new AIMessage({
				content: "",
				tool_calls: [{ name: "skill", args: { action: "load", name: "tool-skill" }, id: "call_1" }],
			}),
		];
		const { request } = makeRequest();
		request.messages = messages;
		request.tools = [];
		request.state = {};
		let disclosedTools;
		await mw.wrapModelCall(request, (r) => {
			disclosedTools = r.tools;
			return { content: "ok" };
		});
		assert.ok(
			disclosedTools.some((t) => t.name === "create_customer_request"),
			"declared tool should be disclosed to the model call",
		);
	});

	it("does not disclose tools when no skill declares include_tools", async () => {
		const registry = {
			getCatalog: () => [],
			get: () => null,
		};
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"], tools: [] });
		const { request } = makeRequest();
		request.messages = [];
		request.tools = [];
		request.state = {};
		let disclosedTools;
		await mw.wrapModelCall(request, (r) => {
			disclosedTools = r.tools;
			return { content: "ok" };
		});
		assert.deepStrictEqual(disclosedTools, []);
	});

	it("gates a disclosed tool at call time via wrapToolCall", async () => {
		const registry = {
			getCatalog: () => [],
			get: () => null,
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [{ name: "create_customer_request" }],
		});
		const request = {
			toolCall: { name: "create_customer_request" },
			state: { _skillToolsDisclosed: { create_customer_request: "create_customer_request" } },
			runtime: {},
		};
		let gatedTool;
		await mw.wrapToolCall(request, (r) => {
			gatedTool = r.tool;
			return r;
		});
		assert.strictEqual(gatedTool.name, "create_customer_request");
	});

	it("passes through a tool call that was not disclosed", async () => {
		const registry = {
			getCatalog: () => [],
			get: () => null,
		};
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"], tools: [] });
		const request = {
			toolCall: { name: "unrelated_tool" },
			state: { _skillToolsDisclosed: {} },
			runtime: {},
		};
		let handled = false;
		await mw.wrapToolCall(request, (r) => {
			handled = true;
			return r;
		});
		assert.ok(handled, "undisclosed tool should pass through");
	});

	it("supports pinnedSkills via beforeModel", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill"
					? { path: "/app/projects/madz/skills/pinned-skill/SKILL.md" }
					: null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.ok(Array.isArray(result.messages), "pinned skill should produce messages");
		assert.strictEqual(result.messages.length, 1);
	});

	it("pins a skill whose SKILL.md is under a configured source", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill"
					? { path: "/app/projects/madz/skills/pinned-skill/SKILL.md" }
					: null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.strictEqual(result.messages.length, 1);
	});

	it("does not pin a skill whose SKILL.md is outside the configured sources", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill" ? { path: "/app/projects/madz/other/pinned-skill/SKILL.md" } : null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.strictEqual(result.messages, undefined, "skill outside sources should not be pinned");
	});

	it("does not pin a skill with no resolvable path", async () => {
		const registry = {
			getCatalog: () => [],
			get: () => ({ path: "" }),
			getSkillBody: async () => "Pinned body",
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.strictEqual(result.messages, undefined, "skill without a path should not be pinned");
	});

	it("pins a skill whose path is allowed by the permission rules", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill"
					? { path: "/app/projects/madz/skills/pinned-skill/SKILL.md" }
					: null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const permissions = [
			{ operations: ["read"], paths: ["/app/projects/madz/skills/**"], mode: "allow" },
		];
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			permissions,
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.ok(Array.isArray(result.messages), "allowed skill should be pinned");
		assert.strictEqual(result.messages.length, 1);
	});

	it("skips a pinned skill whose path is denied by the permission rules", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill"
					? { path: "/app/projects/madz/skills/pinned-skill/SKILL.md" }
					: null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const permissions = [
			{ operations: ["read"], paths: ["/app/projects/madz/skills/**"], mode: "deny" },
		];
		const mw = createSkillsMiddleware({ registry, sources: ["skills/"], tools: [], permissions });
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.strictEqual(result.messages, undefined, "denied skill should not be pinned");
	});

	it("pins a skill when no permission rules are configured (permissive default)", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) =>
				name === "pinned-skill"
					? { path: "/app/projects/madz/skills/pinned-skill/SKILL.md" }
					: null,
			getSkillBody: async (name) => (name === "pinned-skill" ? "Pinned body" : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [],
			cwd: "/app/projects/madz",
		});
		const result = await mw.beforeModel({ pinnedSkills: ["pinned-skill"] });
		assert.strictEqual(result.messages.length, 1);
	});
});
