/**
 * Integration test for skill-tool permission enforcement.
 *
 * Loads a skill whose tool requires `network:outbound` with that permission
 * denied, and verifies the refusal reaches the agent as a tool error rather
 * than a crash — the permission-bypass path closed by #2934.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { ToolMessage } from "@langchain/core/messages";
import { createSkillsMiddleware } from "../../src/agent/skillsMiddleware.js";

describe("integration - skill tool permission refusal", () => {
	it("surfaces a denied skill tool as a tool error, not a crash", async () => {
		// A skill declaring a tool that requires network:outbound.
		const registry = {
			getCatalog: () => [{ name: "fetcher", description: "Fetches pages." }],
			get: (name) =>
				name === "fetcher" ? { metadata: { permissions: ["network:outbound"] } } : null,
		};
		// The orchestrator denies network:outbound. The skill declares the tool
		// under its own include name ("web"), matching the disclosed tool name.
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [{ name: "web" }],
			sandboxPermissions: ["filesystem:read", "filesystem:write"],
		});

		// The model asked for the disclosed skill tool.
		const request = {
			toolCall: { name: "web", id: "call_fetch_1" },
			state: { _skillToolsDisclosed: { web: "web" } },
			runtime: {},
		};

		// Simulate the agent's tool node: invoke the gate and collect the result.
		// A crash would throw here; the contract is a returned ToolMessage error.
		let result;
		result = await mw.wrapToolCall(request, async () => {
			throw new Error("handler must not run for a denied skill tool");
		});

		assert.ok(ToolMessage.isInstance(result), "refusal should be a ToolMessage");
		assert.strictEqual(result.status, "error", "refusal should carry error status");
		assert.ok(result.content.includes("web"), "error should name the tool");
		assert.ok(
			result.content.includes("network:outbound"),
			"error should name the missing permission",
		);
		assert.ok(
			!result.content.includes("filesystem:read"),
			"error must not disclose permissions the caller holds",
		);
	});

	it("runs the same tool when the permission is enabled", async () => {
		const registry = {
			getCatalog: () => [],
			get: (name) => (name === "web" ? { metadata: { permissions: ["network:outbound"] } } : null),
		};
		const mw = createSkillsMiddleware({
			registry,
			sources: ["skills/"],
			tools: [{ name: "web" }],
			sandboxPermissions: ["network:outbound"],
		});
		const request = {
			toolCall: { name: "web", id: "call_fetch_2" },
			state: { _skillToolsDisclosed: { web: "web" } },
			runtime: {},
		};
		let ran = false;
		const result = await mw.wrapToolCall(request, (r) => {
			ran = true;
			return r;
		});
		assert.ok(ran, "granted tool should reach the handler");
		assert.strictEqual(result.status, undefined);
	});
});
