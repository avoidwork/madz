/**
 * LangGraph Platform deployment tests (#2881).
 * Covers the graph factory module export and the langgraph.json descriptor
 * schema, including the secret guard and graph-path resolution.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT_ROOT = resolve(import.meta.dirname, "../../..");
const DESCRIPTOR_PATH = resolve(PROJECT_ROOT, "langgraph.json");

describe("langgraphFactory module", () => {
	it("exports makeGraph as an async function", async () => {
		const mod = await import("../../../src/agent/langgraphFactory.js");
		assert.strictEqual(typeof mod.makeGraph, "function");
		assert.strictEqual(mod.makeGraph.constructor.name, "AsyncFunction");
	});
});

describe("langgraph.json descriptor", () => {
	const descriptor = JSON.parse(readFileSync(DESCRIPTOR_PATH, "utf8"));

	it("declares dependencies including the madz package", () => {
		assert.ok(Array.isArray(descriptor.dependencies));
		assert.ok(descriptor.dependencies.includes("."));
	});

	it("declares an agent graph pointing at the factory module", () => {
		assert.ok(descriptor.graphs, "graphs key is present");
		assert.strictEqual(descriptor.graphs.agent, "./src/agent/langgraphFactory.js:makeGraph");
	});

	it("declares OPENAI_API_KEY in env", () => {
		assert.ok(descriptor.env, "env key is present");
		assert.ok(descriptor.env.includes("OPENAI_API_KEY"), "env declares OPENAI_API_KEY");
	});

	it("keeps every env value empty (secret guard)", () => {
		// env may be a list of names or a map of name -> value. Either way,
		// no secret value may be committed.
		if (Array.isArray(descriptor.env)) {
			for (const name of descriptor.env) {
				assert.strictEqual(typeof name, "string", "env entries are variable names");
			}
		} else {
			for (const [name, value] of Object.entries(descriptor.env)) {
				assert.strictEqual(value, "", `env value for ${name} must be an empty string`);
			}
		}
	});

	it("resolves the declared graph path to a module exporting the factory", async () => {
		const [relPath, exportName] = descriptor.graphs.agent.split(":");
		assert.ok(relPath, "graph path has a module segment");
		assert.ok(exportName, "graph path has an export segment");

		const modulePath = resolve(PROJECT_ROOT, relPath);
		assert.ok(existsSync(modulePath), `graph module exists: ${relPath}`);

		const mod = await import(pathToFileURL(modulePath).href);
		assert.strictEqual(
			typeof mod[exportName],
			"function",
			`graph module exports ${exportName} as a function`,
		);
	});
});
