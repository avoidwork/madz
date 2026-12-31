import { describe, it } from "node:test";
import assert from "node:assert";
import { AgentSchema, CallLimitsSchema } from "../../../../src/config/schemas/agent.js";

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

	describe("callLimits", () => {
		it("defaults callLimits with modelRunLimit 50 and toolRunLimit 100", () => {
			const result = AgentSchema.parse({});
			assert.strictEqual(result.callLimits.modelRunLimit, 50);
			assert.strictEqual(result.callLimits.toolRunLimit, 100);
			assert.strictEqual(result.callLimits.modelThreadLimit, undefined);
			assert.strictEqual(result.callLimits.toolThreadLimit, undefined);
		});

		it("accepts custom callLimits", () => {
			const result = AgentSchema.parse({
				callLimits: {
					modelRunLimit: 25,
					modelThreadLimit: 200,
					toolRunLimit: 50,
					toolThreadLimit: 500,
				},
			});
			assert.strictEqual(result.callLimits.modelRunLimit, 25);
			assert.strictEqual(result.callLimits.modelThreadLimit, 200);
			assert.strictEqual(result.callLimits.toolRunLimit, 50);
			assert.strictEqual(result.callLimits.toolThreadLimit, 500);
		});

		it("rejects non-positive modelRunLimit", () => {
			assert.throws(() => AgentSchema.parse({ callLimits: { modelRunLimit: 0 } }));
			assert.throws(() => AgentSchema.parse({ callLimits: { modelRunLimit: -5 } }));
		});

		it("rejects non-positive toolRunLimit", () => {
			assert.throws(() => AgentSchema.parse({ callLimits: { toolRunLimit: 0 } }));
			assert.throws(() => AgentSchema.parse({ callLimits: { toolRunLimit: -1 } }));
		});

		it("rejects non-integer limits", () => {
			assert.throws(() => AgentSchema.parse({ callLimits: { modelRunLimit: 1.5 } }));
			assert.throws(() => AgentSchema.parse({ callLimits: { toolRunLimit: 2.7 } }));
		});

		it("CallLimitsSchema defaults are applied independently", () => {
			const result = CallLimitsSchema.parse({});
			assert.strictEqual(result.modelRunLimit, 50);
			assert.strictEqual(result.toolRunLimit, 100);
		});
	});
});
