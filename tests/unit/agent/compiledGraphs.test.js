/**
 * Compiled-graph subagent tests (#2869).
 * Covers path validation, graph loading/compilation, and definition building.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { resolve } from "node:path";

const PROJECT_ROOT = resolve(import.meta.dirname, "../../..");

describe("validateGraphPath", () => {
	it("accepts a project-local relative path", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath(
			"./tests/fixtures/compiled-graphs/stateGraph.js",
			PROJECT_ROOT,
		);
		assert.strictEqual(result.ok, true);
		assert.ok(result.url.startsWith("file://"));
	});

	it("rejects path traversal outside the project root", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("../../../etc/passwd.js", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
		assert.match(result.reason, /outside the project root|does not exist/);
	});

	it("rejects an absolute path outside the project root", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("/etc/passwd.js", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
	});

	it("rejects bare package specifiers", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("lodash", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
		assert.match(result.reason, /bare package specifiers/);
	});

	it("rejects node: built-in specifiers", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("node:fs", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
		assert.match(result.reason, /built-in module/);
	});

	it("rejects disallowed extensions", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("./tests/fixtures/webhooks.json", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
		assert.match(result.reason, /must end in/);
	});

	it("rejects a nonexistent path", async () => {
		const { validateGraphPath } = await import("../../../src/agent/compiledGraphs.js");
		const result = validateGraphPath("./tests/fixtures/compiled-graphs/nope.js", PROJECT_ROOT);
		assert.strictEqual(result.ok, false);
		assert.match(result.reason, /does not exist/);
	});
});

describe("loadCompiledGraphs", () => {
	it("returns no graphs when compiledGraphs is unconfigured", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({ appPath: PROJECT_ROOT });
		assert.deepStrictEqual(loaded, []);
	});

	it("compiles a state graph export", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({
			appPath: PROJECT_ROOT,
			compiledGraphs: {
				echo: { path: "./tests/fixtures/compiled-graphs/stateGraph.js", name: "echoStateGraph" },
			},
		});
		assert.strictEqual(loaded.length, 1);
		assert.strictEqual(loaded[0].name, "echo");
		assert.strictEqual(typeof loaded[0].runnable.invoke, "function");
	});

	it("accepts an already-compiled runnable as-is", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({
			appPath: PROJECT_ROOT,
			compiledGraphs: {
				echo: {
					path: "./tests/fixtures/compiled-graphs/compiledRunnable.js",
					name: "echoRunnable",
				},
			},
		});
		assert.strictEqual(loaded.length, 1);
		assert.strictEqual(typeof loaded[0].runnable.invoke, "function");
	});

	it("skips a module missing the named export", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({
			appPath: PROJECT_ROOT,
			compiledGraphs: {
				echo: { path: "./tests/fixtures/compiled-graphs/missingExport.js", name: "echoGraph" },
			},
		});
		assert.deepStrictEqual(loaded, []);
	});

	it("skips an entry with an invalid path without importing", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({
			appPath: PROJECT_ROOT,
			compiledGraphs: {
				evil: { path: "lodash", name: "x" },
			},
		});
		assert.deepStrictEqual(loaded, []);
	});

	it("skips an export that is neither a graph nor a runnable", async () => {
		const { loadCompiledGraphs } = await import("../../../src/agent/compiledGraphs.js");
		const loaded = await loadCompiledGraphs({
			appPath: PROJECT_ROOT,
			compiledGraphs: {
				bad: { path: "./tests/fixtures/compiled-graphs/notRunnable.js", name: "plainObject" },
			},
		});
		assert.deepStrictEqual(loaded, []);
	});
});

describe("createCompiledSubagentDefinitions", () => {
	const runnable = { invoke: async () => ({}) };

	it("returns no definitions for an empty load list", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		assert.deepStrictEqual(createCompiledSubagentDefinitions([]), []);
	});

	it("builds a definition with the CompiledSubAgent shape", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		const definitions = createCompiledSubagentDefinitions([
			{ name: "echo", entry: { path: "./g.js", name: "g" }, runnable },
		]);
		assert.strictEqual(definitions.length, 1);
		assert.strictEqual(definitions[0].name, "echo");
		assert.strictEqual(definitions[0].description, "Compiled graph subagent echo");
		assert.strictEqual(definitions[0].runnable, runnable);
		assert.strictEqual(definitions[0].mode, undefined);
	});

	it("carries a configured description and mode", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		const definitions = createCompiledSubagentDefinitions([
			{
				name: "echo",
				entry: { path: "./g.js", name: "g", description: "Echo pipeline", mode: "fork" },
				runnable,
			},
		]);
		assert.strictEqual(definitions[0].description, "Echo pipeline");
		assert.strictEqual(definitions[0].mode, "fork");
	});

	it("surfaces a valid tool allowlist in the description", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		const allTools = [{ name: "web" }, { name: "api" }];
		const definitions = createCompiledSubagentDefinitions(
			[{ name: "echo", entry: { path: "./g.js", name: "g", tools: ["web", "api"] }, runnable }],
			allTools,
		);
		assert.strictEqual(definitions[0].description, "Compiled graph subagent echo Tools: web, api");
	});

	it("omits unknown tool names from the allowlist", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		const allTools = [{ name: "web" }];
		const definitions = createCompiledSubagentDefinitions(
			[{ name: "echo", entry: { path: "./g.js", name: "g", tools: ["web", "ghost"] }, runnable }],
			allTools,
		);
		assert.strictEqual(definitions[0].description, "Compiled graph subagent echo Tools: web");
	});

	it("carries no tool metadata when no allowlist is configured", async () => {
		const { createCompiledSubagentDefinitions } =
			await import("../../../src/agent/compiledGraphs.js");
		const definitions = createCompiledSubagentDefinitions([
			{ name: "echo", entry: { path: "./g.js", name: "g" }, runnable },
		]);
		assert.ok(!definitions[0].description.includes("Tools:"));
	});
});
