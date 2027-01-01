import { describe, it } from "node:test";
import assert from "node:assert";
import { CompiledGraphsSchema } from "../../../../src/config/schemas/compiledGraphs.js";

describe("CompiledGraphsSchema", () => {
	it("defaults to an empty object", () => {
		const result = CompiledGraphsSchema.parse(undefined);
		assert.deepStrictEqual(result, {});
	});

	it("accepts a valid entry with required fields", () => {
		const result = CompiledGraphsSchema.parse({
			research: { path: "./graphs/research.js", name: "researchGraph" },
		});
		assert.strictEqual(result.research.path, "./graphs/research.js");
		assert.strictEqual(result.research.name, "researchGraph");
	});

	it("accepts optional description, tools, and mode", () => {
		const result = CompiledGraphsSchema.parse({
			research: {
				path: "./graphs/research.js",
				name: "researchGraph",
				description: "Research pipeline",
				tools: ["web", "api"],
				mode: "fork",
			},
		});
		assert.strictEqual(result.research.description, "Research pipeline");
		assert.deepStrictEqual(result.research.tools, ["web", "api"]);
		assert.strictEqual(result.research.mode, "fork");
	});

	it("rejects an entry missing path", () => {
		assert.throws(() => CompiledGraphsSchema.parse({ research: { name: "g" } }));
	});

	it("rejects an entry missing name", () => {
		assert.throws(() => CompiledGraphsSchema.parse({ research: { path: "./g.js" } }));
	});

	it("rejects empty path or name", () => {
		assert.throws(() => CompiledGraphsSchema.parse({ research: { path: "", name: "g" } }));
		assert.throws(() => CompiledGraphsSchema.parse({ research: { path: "./g.js", name: "" } }));
	});

	it("rejects an invalid mode", () => {
		assert.throws(() =>
			CompiledGraphsSchema.parse({
				research: { path: "./g.js", name: "g", mode: "hybrid" },
			}),
		);
	});

	it("accepts isolated mode", () => {
		const result = CompiledGraphsSchema.parse({
			research: { path: "./g.js", name: "g", mode: "isolated" },
		});
		assert.strictEqual(result.research.mode, "isolated");
	});
});
