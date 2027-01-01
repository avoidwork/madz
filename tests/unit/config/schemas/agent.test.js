import { describe, it } from "node:test";
import assert from "node:assert";
import { AgentSchema, AgentMemorySchema } from "../../../../src/config/schemas/agent.js";

describe("AgentSchema", () => {
	it("defaults bundledSkills to true", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.bundledSkills, true);
	});

	it("accepts bundledSkills false", () => {
		const result = AgentSchema.parse({ bundledSkills: false });
		assert.strictEqual(result.bundledSkills, false);
	});

	it("defaults sampling to true", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.sampling, true);
	});

	it("defaults silent to false", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.silent, false);
	});

	it("accepts silent true", () => {
		const result = AgentSchema.parse({ silent: true });
		assert.strictEqual(result.silent, true);
	});

	it("defaults autoContinueLimit to 1000", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.autoContinueLimit, 1000);
	});

	it("accepts a custom autoContinueLimit", () => {
		const result = AgentSchema.parse({ autoContinueLimit: 5 });
		assert.strictEqual(result.autoContinueLimit, 5);
	});

	it("rejects a non-positive autoContinueLimit", () => {
		assert.throws(() => AgentSchema.parse({ autoContinueLimit: 0 }));
		assert.throws(() => AgentSchema.parse({ autoContinueLimit: -1 }));
	});

	it("defaults generalPurposeAgent to false", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.generalPurposeAgent, false);
	});

	it("accepts generalPurposeAgent true", () => {
		const result = AgentSchema.parse({ generalPurposeAgent: true });
		assert.strictEqual(result.generalPurposeAgent, true);
	});

	it("accepts generalPurposeAgent false", () => {
		const result = AgentSchema.parse({ generalPurposeAgent: false });
		assert.strictEqual(result.generalPurposeAgent, false);
	});
});

describe("AgentMemorySchema", () => {
	it("defaults enabled to false when the section is absent", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.memory.enabled, false);
		assert.strictEqual(result.memory.namespace, "thread");
		assert.strictEqual(result.memory.storePath, "memory/store/store.json");
	});

	it("accepts each valid namespace strategy", () => {
		for (const namespace of ["thread", "assistant", "static"]) {
			const result = AgentMemorySchema.parse({ enabled: true, namespace });
			assert.strictEqual(result.namespace, namespace);
		}
	});

	it("rejects an unknown namespace", () => {
		assert.throws(() => AgentMemorySchema.parse({ namespace: "global" }));
		assert.throws(() => AgentSchema.parse({ memory: { namespace: "nope" } }));
	});

	it("accepts a custom storePath", () => {
		const result = AgentMemorySchema.parse({ storePath: "memory/store/custom.json" });
		assert.strictEqual(result.storePath, "memory/store/custom.json");
	});
});
