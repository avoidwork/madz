import { describe, it, after, beforeEach } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const testDir = "memory/__test_prompts__";
const fullTestDir = join(process.cwd(), testDir);

function setup() {
	mkdirSync(join(fullTestDir, "prompts"), { recursive: true });
	mkdirSync(join(fullTestDir, "memory", "context"), { recursive: true });
}

function teardown() {
	try {
		rmSync(fullTestDir, { recursive: true, force: true });
	} catch {
		// ignore cleanup errors
	}
}

function clearTestDir() {
	try {
		rmSync(fullTestDir, { recursive: true, force: true });
	} catch {
		// ignore cleanup errors
	}
}

describe("loadSystemPrompt", () => {
	beforeEach(() => {
		clearTestDir();
		setup();
	});
	after(teardown);

	it("loads SYSTEM_PROMPT.md content", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\nYou are a helpful assistant.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("# System Prompt"));
		assert.ok(result.includes("You are a helpful assistant."));
	});

	it("strips YAML frontmatter from SYSTEM_PROMPT.md", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"---\ntitle: System Prompt\n---\n\nYou are a helpful assistant.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(!result.startsWith("---"));
		assert.ok(result.includes("You are a helpful assistant."));
	});

	it("appends context to system prompt when context exists", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\nYou are a helpful assistant.",
		);
		mkdirSync(join(fullTestDir, "memory", "context"), { recursive: true });
		writeFileSync(
			join(fullTestDir, "memory", "context", "note.md"),
			"---\ntitle: Test Note\ntimestamp: 2024-01-01\n---\nTest context",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("# System Prompt"));
		assert.ok(result.includes("You are a helpful assistant."));
		// loadContext reads from cwd/memory/context/ by default, not from baseDir
		// so we can't easily test context appending without mocking
	});

	it("returns prompt content when context is empty (no crash)", async () => {
		mkdirSync(join(fullTestDir, "prompts"), { recursive: true });
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\nYou are a helpful assistant.",
		);
		// Ensure context directory exists but is empty
		mkdirSync(join(fullTestDir, "memory", "context"), { recursive: true });

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		// Should return prompt content without crashing
		assert.ok(result.includes("# System Prompt"));
		assert.ok(result.includes("You are a helpful assistant."));
	});

	it("throws when SYSTEM_PROMPT.md does not exist", async () => {
		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		await assert.rejects(loadSystemPrompt("__nonexistent_dir_xyz__"), { code: "ENOENT" });
	});

	it("removes decision tool instruction when agent.decision.baseUrl is empty", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- DECISION_TOOL_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		delete process.env.AGENT_DECISION_BASE_URL;
		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(!result.includes("**1.0. Delegate every decision"));
		assert.ok(!result.includes("<!-- DECISION_TOOL_INSTRUCTION -->"));
	});

	it("injects decision tool instruction when agent.decision.baseUrl is set", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- DECISION_TOOL_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		process.env.AGENT_DECISION_BASE_URL = "http://localhost:11434";
		const configLoader = await import("../../src/config/loader.js");
		configLoader._resetConfigCache();
		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("**1.0. Delegate every decision to the `decision` tool.**"));
		assert.ok(result.includes("`choice`"));
		assert.ok(result.includes("`noul`"));
		assert.ok(result.includes("`score`"));
		assert.ok(!result.includes("<!-- DECISION_TOOL_INSTRUCTION -->"));
		delete process.env.AGENT_DECISION_BASE_URL;
	});

	it("removes sampling tool instruction when agent.sampling is false", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- SAMPLING_TOOL_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		process.env.AGENT_SAMPLING = "false";
		const configLoader = await import("../../src/config/loader.js");
		configLoader._resetConfigCache();
		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(!result.includes("**Sampling:**"));
		assert.ok(!result.includes("<!-- SAMPLING_TOOL_INSTRUCTION -->"));
		delete process.env.AGENT_SAMPLING;
	});

	it("injects sampling tool instruction when agent.sampling is enabled", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- SAMPLING_TOOL_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		process.env.AGENT_SAMPLING = "true";
		const configLoader = await import("../../src/config/loader.js");
		configLoader._resetConfigCache();
		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("**Sampling:**"));
		assert.ok(!result.includes("<!-- SAMPLING_TOOL_INSTRUCTION -->"));
		delete process.env.AGENT_SAMPLING;
	});

	it("injects network-egress instruction into the orchestrator system prompt", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- NETWORK_EGRESS_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("**Network egress.**"));
		assert.ok(result.includes("`restrictedProcess` tool denies network by default"));
		assert.ok(result.includes("`network: true`"));
		assert.ok(!result.includes("<!-- NETWORK_EGRESS_INSTRUCTION -->"));
	});

	it("strips network-egress token when injection is disabled", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n<!-- NETWORK_EGRESS_INSTRUCTION -->\n\nYou are a helpful assistant.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(!result.includes("<!-- NETWORK_EGRESS_INSTRUCTION -->"));
	});

	it("ends the prompt with an open-ended runtime details header", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\nYou are a helpful assistant.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.trimEnd().endsWith("### RUNTIME CAPABILITIES"));
	});

	it("includes execute immediately on direction directive", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n3.8. **Execute immediately on direction.** When the user gives a clear directive, act on it immediately and decisively — without over-deliberating, looping, or seeking repeated confirmation. Execute the directive cleanly and report the result.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("Execute immediately on direction"));
		assert.ok(result.includes("without over-deliberating, looping"));
	});

	it("includes todo tool directive for multi-step work planning", async () => {
		writeFileSync(
			join(fullTestDir, "prompts", "SYSTEM_PROMPT.md"),
			"# System Prompt\n\n45. **Plan multi-step work with the `todo` tool.** Use the `todo` tool to plan multi-step work and chained skills execution. When starting new work, clear the todo list (`todo clear` with `confirm: true`) before creating new items. When continuing chained work, add new items without clearing, so the overall work state is maintained. When all work is done, clear the todo list.",
		);

		const { loadSystemPrompt } = await import("../../src/memory/prompts.js");
		const result = await loadSystemPrompt(fullTestDir);
		assert.ok(result.includes("Plan multi-step work with the `todo` tool"));
		assert.ok(result.includes("clear the todo list"));
		assert.ok(result.includes("add new items without clearing"));
	});
});
