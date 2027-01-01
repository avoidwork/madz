/**
 * Tests for validateSubAgentsAsync — startup validation of async subagent config.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { validateSubAgentsAsync } from "../../src/agent/validateSubAgentsAsync.js";

describe("validateSubAgentsAsync", () => {
	it("returns config unchanged when subAgentsAsync is empty", () => {
		const config = { subAgentsAsync: {}, api: { allowlist: [] } };
		const result = validateSubAgentsAsync(config);
		assert.deepStrictEqual(result.subAgentsAsync, {});
	});

	it("returns config unchanged when subAgentsAsync is undefined", () => {
		const config = { api: { allowlist: [] } };
		const result = validateSubAgentsAsync(config);
		// When subAgentsAsync is undefined, the function returns config as-is
		assert.strictEqual(result.subAgentsAsync, undefined);
		assert.strictEqual(result.api.allowlist.length, 0);
	});

	it("accepts a valid entry with graphId and valid https URL", () => {
		const config = {
			subAgentsAsync: {
				researcher: {
					graphId: "research-agent",
					url: "https://allowed-host.example.com/agent",
				},
			},
			api: { allowlist: ["allowed-host.example.com"] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.researcher);
		assert.strictEqual(result.subAgentsAsync.researcher.graphId, "research-agent");
	});

	it("accepts an entry with no URL (url is optional)", () => {
		const config = {
			subAgentsAsync: {
				local: { graphId: "local-agent" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.local);
	});

	it("rejects an entry with a file:// scheme URL", () => {
		const config = {
			subAgentsAsync: {
				bad: { graphId: "bad-agent", url: "file:///etc/passwd" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.bad, undefined);
	});

	it("rejects an entry with a gopher:// scheme URL", () => {
		const config = {
			subAgentsAsync: {
				gopher: { graphId: "gopher-agent", url: "gopher://evil.com/x" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.gopher, undefined);
	});

	it("rejects an entry with a URL outside the allowlist", () => {
		const config = {
			subAgentsAsync: {
				outside: { graphId: "outside-agent", url: "https://not-allowed.com/agent" },
			},
			api: { allowlist: ["allowed.com"] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.outside, undefined);
	});

	it("accepts an entry with a URL inside the allowlist", () => {
		const config = {
			subAgentsAsync: {
				inside: { graphId: "inside-agent", url: "https://allowed.com/agent" },
			},
			api: { allowlist: ["allowed.com"] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.inside);
	});

	it("rejects an entry with an invalid mode", () => {
		const config = {
			subAgentsAsync: {
				badmode: { graphId: "badmode-agent", mode: "invalid" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.badmode, undefined);
	});

	it("accepts an entry with mode 'isolated'", () => {
		const config = {
			subAgentsAsync: {
				iso: { graphId: "iso-agent", mode: "isolated" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.iso);
	});

	it("accepts an entry with mode 'fork'", () => {
		const config = {
			subAgentsAsync: {
				fork: { graphId: "fork-agent", mode: "fork" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.fork);
	});

	it("rejects an entry with empty graphId", () => {
		const config = {
			subAgentsAsync: {
				empty: { graphId: "" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.empty, undefined);
	});

	it("rejects an entry with missing graphId", () => {
		const config = {
			subAgentsAsync: {
				missing: { url: "https://allowed.com" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.subAgentsAsync.missing, undefined);
	});

	it("handles mixed valid and invalid entries correctly", () => {
		const config = {
			subAgentsAsync: {
				good: { graphId: "good-agent", url: "https://ok.com/x" },
				bad: { graphId: "bad-agent", url: "file:///secret" },
				alsoGood: { graphId: "also-good-agent" },
			},
			api: { allowlist: ["ok.com"] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.good);
		assert.strictEqual(result.subAgentsAsync.bad, undefined);
		assert.ok(result.subAgentsAsync.alsoGood);
	});

	it("handles all entries invalid — returns empty subAgentsAsync", () => {
		const config = {
			subAgentsAsync: {
				bad1: { graphId: "", url: "file:///x" },
				bad2: { graphId: "b2", url: "gopher://x" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.deepStrictEqual(result.subAgentsAsync, {});
	});

	it("preserves other config properties", () => {
		const config = {
			subAgentsAsync: {
				test: { graphId: "test-agent" },
			},
			api: { allowlist: [] },
			customProp: "preserved",
		};
		const result = validateSubAgentsAsync(config);
		assert.strictEqual(result.customProp, "preserved");
	});

	it("warns about credential-shaped headers but does not reject", () => {
		const config = {
			subAgentsAsync: {
				auth: {
					graphId: "auth-agent",
					headers: { Authorization: "Bearer sk-abc123" },
				},
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		// Entry should still be included (warn-only)
		assert.ok(result.subAgentsAsync.auth);
	});

	it("handles empty allowlist (all public hosts allowed)", () => {
		const config = {
			subAgentsAsync: {
				any: { graphId: "any-agent", url: "https://any-host.com/agent" },
			},
			api: { allowlist: [] },
		};
		const result = validateSubAgentsAsync(config);
		assert.ok(result.subAgentsAsync.any);
	});
});
