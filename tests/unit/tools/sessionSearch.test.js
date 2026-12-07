import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { searchImpl } from "../../../src/tools/session/search.js";
import { sessionImpl } from "../../../src/tools/session/index.js";

const testDir = join(process.cwd(), "memory", "__test_search__");
const testSubDir = join("memory", "__test_search__", "conv_sub");

function setup() {
	mkdirSync(testDir, { recursive: true });
	mkdirSync(join(testDir, "conv_sub"), { recursive: true });
}

function teardown() {
	rmSync(testDir, { recursive: true, force: true });
}

describe("search", () => {
	before(setup);
	after(teardown);

	it("browse with no conversations directory returns ok:false error", async () => {
		const result = await searchImpl({}, { sessionsDir: "nonexistent_path/" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No conversations directory found"));
	});

	it("browse empty directory lists sessions", async () => {
		const result = await searchImpl({}, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No conversations found"));
	});

	it("searches conversations by query", async () => {
		writeFileSync(
			join(testDir, "conv_sub", "session1.md"),
			"---\nsessionId: abc123\n---\nUser: Hello\nAssistant: Welcome to the session.",
		);
		const result = await searchImpl({ query: "Welcome" }, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, true);
		assert.ok(
			typeof result.snippets === "string" &&
				(result.snippets.includes("Found") || result.snippets.includes("search")),
		);
	});

	it("searches with no matching query", async () => {
		const result = await searchImpl(
			{ query: "xyz_not_in_any_file_123" },
			{ sessionsDir: testSubDir },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(
			result.error.includes("No conversations matched") ||
				result.error.includes("no conversations matched"),
		);
	});

	it("treats a query starting with a dash as a literal term", async () => {
		// A query beginning with '-' must not be parsed as a grep flag.
		writeFileSync(
			join(testDir, "conv_sub", "dash-query.md"),
			"---\nsessionId: dash-query\n---\nUser: -r flag-like text\nAssistant: response",
		);
		const result = await searchImpl({ query: "-r" }, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, true);
		assert.ok(result.snippets.includes("-r"), `Got: ${result.snippets}`);
	});

	it("gets full conversation by matching ID", async () => {
		writeFileSync(
			join(testDir, "conv_sub", "abc123.md"),
			"---\nsessionId: abc123\n---\nUser: Test\nAssistant: Response",
		);
		const result = await searchImpl({ conversationId: "abc123" }, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, true);
		assert.ok(
			typeof result.conversation === "string" &&
				(result.conversation.includes("Conversation") || result.conversation.includes("abc123")),
		);
	});

	it("returns not found when conversation id does not match", async () => {
		const result = await searchImpl(
			{ conversationId: "does_not_match_anything_123_xyz" },
			{ sessionsDir: testSubDir },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("not found"));
	});

	it("browse returns structured conversations with file, date, sessionId, preview", async () => {
		writeFileSync(
			join(testDir, "conv_sub", "browse-test.md"),
			"---\nsessionId: browse-123\n---\ntest content browse",
		);
		const result = await searchImpl({}, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, true);
		assert.ok(Array.isArray(result.conversations));
		assert.ok(result.conversations.length > 0);
		const conv = result.conversations.find((c) => c.file === "browse-test.md");
		assert.ok(conv);
		assert.strictEqual(conv.sessionId, "browse-123");
		assert.ok(typeof conv.preview === "string");
	});

	it("browse parses body as JSON array for preview", async () => {
		writeFileSync(
			join(testDir, "conv_sub", "json-body.md"),
			'---\nsessionId: json-sess\n---\n[{"role": "user", "content": "Hello world"}]',
		);
		const result = await searchImpl({}, { sessionsDir: testSubDir });
		assert.strictEqual(result.ok, true);
		const jsonEntry = result.conversations.find((c) => c.file === "json-body.md");
		assert.ok(jsonEntry);
		// The preview should come from parsed[0].content
		assert.ok(jsonEntry.preview.includes("Hello world"));
	});
});

describe("sessionImpl dispatch", () => {
	it("rejects an invalid action with a structured error", async () => {
		const result = await sessionImpl({ action: "bogus" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Invalid action: bogus"));
	});

	it("rejects a missing action with a structured error", async () => {
		const result = await sessionImpl({});
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Invalid action: undefined"));
	});

	it("routes the search action to searchImpl with the full input", async () => {
		// A nonexistent sessions dir reaches searchImpl's own validation,
		// proving the action routed correctly and the input passed through.
		const result = await sessionImpl({ action: "search" }, { sessionsDir: "nonexistent_path/" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No conversations directory found"));
	});

	it("routes the reflection action to reflectionImpl with the full input", async () => {
		// A nonexistent sessions dir reaches reflectionImpl's own validation,
		// proving the action routed correctly and the input passed through.
		const result = await sessionImpl(
			{ action: "reflection" },
			{ sessionsDir: "nonexistent_path/" },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Failed to discover session files"));
	});
});
