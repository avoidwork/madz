import { describe, it } from "node:test";
import assert from "node:assert";
import { validateAsyncSubagents } from "../../../src/agent/validateAsyncSubagents.js";

describe("validateAsyncSubagents", () => {
	it("returns all entries as valid when none have URLs", () => {
		const entries = {
			agent1: { graphId: "g1" },
			agent2: { graphId: "g2", mode: "fork" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 2);
		assert.strictEqual(result.skipped.length, 0);
	});

	it("accepts a valid https URL", () => {
		const entries = {
			remote: { graphId: "g1", url: "https://agent.example.com/run" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 1);
		assert.strictEqual(result.skipped.length, 0);
	});

	it("accepts a valid http URL", () => {
		const entries = {
			remote: { graphId: "g1", url: "http://localhost:8080/run" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 1);
		assert.strictEqual(result.skipped.length, 0);
	});

	it("rejects a file:// URL", () => {
		const entries = {
			bad: { graphId: "g1", url: "file:///etc/passwd" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
		assert.strictEqual(result.skipped[0].name, "bad");
		assert.match(result.skipped[0].reason, /scheme/i);
	});

	it("rejects a gopher:// URL", () => {
		const entries = {
			bad: { graphId: "g1", url: "gopher://evil.com/x" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
	});

	it("rejects a dict:// URL", () => {
		const entries = {
			bad: { graphId: "g1", url: "dict://internal:25/" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
	});

	it("rejects a malformed URL", () => {
		const entries = {
			bad: { graphId: "g1", url: "not a url at all" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
		assert.match(result.skipped[0].reason, /url/i);
	});

	it("rejects an entry with missing graphId", () => {
		const entries = {
			bad: { url: "https://ok.com" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
		assert.match(result.skipped[0].reason, /graphId/i);
	});

	it("rejects an entry with empty graphId", () => {
		const entries = {
			bad: { graphId: "" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
	});

	it("rejects an invalid mode", () => {
		const entries = {
			bad: { graphId: "g1", mode: "turbo" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
		assert.match(result.skipped[0].reason, /mode/i);
	});

	it("accepts mode isolated and fork", () => {
		const entries = {
			a: { graphId: "g1", mode: "isolated" },
			b: { graphId: "g2", mode: "fork" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 2);
		assert.strictEqual(result.skipped.length, 0);
	});

	it("skips invalid entries but keeps valid ones", () => {
		const entries = {
			good: { graphId: "g1", url: "https://ok.com/run" },
			bad: { graphId: "g2", url: "file:///secret" },
			also_good: { graphId: "g3" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 2);
		assert.strictEqual(result.skipped.length, 1);
		assert.strictEqual(result.skipped[0].name, "bad");
		const validNames = result.valid.map(([n]) => n);
		assert.ok(validNames.includes("good"));
		assert.ok(validNames.includes("also_good"));
	});

	it("returns empty results for an empty config", () => {
		const result = validateAsyncSubagents({});
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 0);
	});

	it("rejects an empty url string", () => {
		const entries = {
			bad: { graphId: "g1", url: "" },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 0);
		assert.strictEqual(result.skipped.length, 1);
		assert.match(result.skipped[0].reason, /empty/i);
	});

	it("does not reject an entry with no url field", () => {
		const entries = {
			local: { graphId: "g1", notifyParent: true },
		};
		const result = validateAsyncSubagents(entries);
		assert.strictEqual(result.valid.length, 1);
		assert.strictEqual(result.skipped.length, 0);
	});
});
