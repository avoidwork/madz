import { describe, it } from "node:test";
import assert from "node:assert";
import { AgentSchema, InterruptOnEntrySchema } from "../../../../src/config/schemas/agent.js";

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

	it("defaults memory.enabled to true", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.memory.enabled, true);
	});

	it("defaults memory.namespace to thread", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.memory.namespace, "thread");
	});

	it("leaves memory.storePath unset by default", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.memory.storePath, undefined);
	});

	it("applies memory defaults when the section is an empty object", () => {
		const result = AgentSchema.parse({ memory: {} });
		assert.strictEqual(result.memory.enabled, true);
		assert.strictEqual(result.memory.namespace, "thread");
	});

	it("accepts custom memory values", () => {
		const result = AgentSchema.parse({
			memory: { enabled: false, namespace: "static", storePath: "custom/store.json" },
		});
		assert.strictEqual(result.memory.enabled, false);
		assert.strictEqual(result.memory.namespace, "static");
		assert.strictEqual(result.memory.storePath, "custom/store.json");
	});

	it("accepts each valid memory namespace", () => {
		for (const namespace of ["thread", "assistant", "static"]) {
			const result = AgentSchema.parse({ memory: { namespace } });
			assert.strictEqual(result.memory.namespace, namespace);
		}
	});

	it("rejects an invalid memory namespace", () => {
		assert.throws(() => AgentSchema.parse({ memory: { namespace: "bogus" } }));
	});

	it("rejects a non-boolean memory.enabled", () => {
		assert.throws(() => AgentSchema.parse({ memory: { enabled: "yes" } }));
	});
});

describe("AgentSchema interruptOn (issue #2872)", () => {
	it("defaults to an empty record", () => {
		const result = AgentSchema.parse({});
		assert.deepStrictEqual(result.interruptOn, {});
	});

	it("accepts boolean policies", () => {
		const result = AgentSchema.parse({ interruptOn: { file: true, read: false } });
		assert.strictEqual(result.interruptOn.file, true);
		assert.strictEqual(result.interruptOn.read, false);
	});

	it("accepts object policies with allowedDecisions and rejectionMessage", () => {
		const result = AgentSchema.parse({
			interruptOn: {
				execute: {
					allowedDecisions: ["approve", "reject"],
					description: "Review command",
					rejectionMessage: "not allowed",
				},
			},
		});
		assert.deepStrictEqual(result.interruptOn.execute.allowedDecisions, ["approve", "reject"]);
		assert.strictEqual(result.interruptOn.execute.description, "Review command");
		assert.strictEqual(result.interruptOn.execute.rejectionMessage, "not allowed");
	});

	it("defaults allowedDecisions to all four when omitted", () => {
		const result = InterruptOnEntrySchema.parse({});
		assert.deepStrictEqual(result.allowedDecisions, ["approve", "edit", "reject", "respond"]);
	});

	it("rejects an invalid decision type", () => {
		assert.throws(() =>
			AgentSchema.parse({ interruptOn: { file: { allowedDecisions: ["approve", "nope"] } } }),
		);
	});

	it("rejects an empty allowedDecisions array", () => {
		assert.throws(() => AgentSchema.parse({ interruptOn: { file: { allowedDecisions: [] } } }));
	});

	it("rejects a non-boolean, non-object policy", () => {
		assert.throws(() => AgentSchema.parse({ interruptOn: { file: "yes" } }));
	});
});
