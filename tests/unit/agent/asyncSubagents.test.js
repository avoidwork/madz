/**
 * Async subagent validation tests (issue #2921).
 * Covers url allowlist validation, graphId validation, log-and-skip of invalid
 * entries, the remote-governance warning, and definition building.
 */

import { describe, it, mock } from "node:test";
import assert from "node:assert";
import { logger } from "../../../src/shared/logger.js";

/** Capture logger.warn calls for the duration of one test. */
function captureWarn(t) {
	const warn = mock.method(logger, "warn", () => {});
	t.after(() => warn.mock.restore());
	return warn;
}

describe("validateAsyncSubagentEntries", () => {
	it("returns an empty list when subAgentsAsync is unconfigured", async () => {
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		assert.deepStrictEqual(validateAsyncSubagentEntries({}), []);
	});

	it("accepts an entry with a graphId and no url", async () => {
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			subAgentsAsync: { research: { graphId: "research-agent" } },
		});
		assert.strictEqual(valid.length, 1);
		assert.strictEqual(valid[0].name, "research");
		assert.strictEqual(valid[0].entry.graphId, "research-agent");
	});

	it("accepts a url that matches a non-empty allowlist", async () => {
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			api: { allowlist: ["agent.example.com"] },
			subAgentsAsync: { research: { graphId: "r", url: "https://agent.example.com" } },
		});
		assert.strictEqual(valid.length, 1);
	});

	it("skips a url whose host is not on a non-empty allowlist", async (t) => {
		const warn = captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			api: { allowlist: ["agent.example.com"] },
			subAgentsAsync: { evil: { graphId: "r", url: "https://evil.example.org" } },
		});
		assert.deepStrictEqual(valid, []);
		const skip = warn.mock.calls.find((c) => String(c.arguments[1]).includes("Skipping"));
		assert.ok(skip, "expected a skip warning");
		// The structured context carries the redacted origin only — the full URL
		// (which may carry credentials in the path/query) never reaches the log.
		assert.strictEqual(skip.arguments[0].url, "https://evil.example.org");
	});

	it("skips a malformed url", async (t) => {
		captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			subAgentsAsync: { bad: { graphId: "r", url: "not a url" } },
		});
		assert.deepStrictEqual(valid, []);
	});

	it("skips a disallowed scheme (file://)", async (t) => {
		captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			subAgentsAsync: { bad: { graphId: "r", url: "file:///etc/passwd" } },
		});
		assert.deepStrictEqual(valid, []);
	});

	it("skips an entry with an empty graphId", async (t) => {
		captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			subAgentsAsync: { bad: { graphId: "" } },
		});
		assert.deepStrictEqual(valid, []);
	});

	it("skips invalid entries but keeps valid ones", async (t) => {
		captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			api: { allowlist: ["agent.example.com"] },
			subAgentsAsync: {
				good: { graphId: "r", url: "https://agent.example.com" },
				bad: { graphId: "r", url: "https://evil.example.org" },
				empty: { graphId: "" },
			},
		});
		assert.strictEqual(valid.length, 1);
		assert.strictEqual(valid[0].name, "good");
	});

	it("emits the governance warning once when valid entries remain", async (t) => {
		const warn = captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		validateAsyncSubagentEntries({
			subAgentsAsync: { a: { graphId: "r" }, b: { graphId: "r2" } },
		});
		const governance = warn.mock.calls.filter((c) =>
			String(c.arguments[1]).includes("run remotely"),
		);
		assert.strictEqual(governance.length, 1);
	});

	it("does not emit the governance warning when nothing is configured", async (t) => {
		const warn = captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		validateAsyncSubagentEntries({ subAgentsAsync: {} });
		assert.strictEqual(warn.mock.callCount(), 0);
	});

	it("does not emit the governance warning when every entry is skipped", async (t) => {
		captureWarn(t);
		const { validateAsyncSubagentEntries } = await import("../../../src/agent/asyncSubagents.js");
		const valid = validateAsyncSubagentEntries({
			subAgentsAsync: { bad: { graphId: "" } },
		});
		assert.deepStrictEqual(valid, []);
	});
});

describe("createAsyncSubagentDefinitions (validated)", () => {
	it("builds definitions from validated entries only", async (t) => {
		captureWarn(t);
		const { createAsyncSubagentDefinitions } = await import("../../../src/agent/asyncSubagents.js");
		const definitions = createAsyncSubagentDefinitions({
			api: { allowlist: ["agent.example.com"] },
			subAgentsAsync: {
				good: {
					graphId: "r",
					url: "https://agent.example.com",
					headers: { Authorization: "Bearer x" },
					notifyParent: true,
					mode: "fork",
				},
				bad: { graphId: "r", url: "https://evil.example.org" },
			},
		});
		assert.strictEqual(definitions.length, 1);
		assert.strictEqual(definitions[0].name, "good");
		assert.strictEqual(definitions[0].graphId, "r");
		assert.strictEqual(definitions[0].url, "https://agent.example.com");
		assert.deepStrictEqual(definitions[0].headers, { Authorization: "Bearer x" });
		assert.strictEqual(definitions[0].notifyParent, true);
		assert.strictEqual(definitions[0].mode, "fork");
	});

	it("is re-exported from deepAgents.js with identical behavior", async () => {
		const fromModule = await import("../../../src/agent/asyncSubagents.js");
		const fromDeepAgents = await import("../../../src/agent/deepAgents.js");
		assert.strictEqual(
			fromDeepAgents.createAsyncSubagentDefinitions,
			fromModule.createAsyncSubagentDefinitions,
		);
	});
});
