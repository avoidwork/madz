import { describe, it } from "node:test";
import assert from "node:assert";
import { CallLimitsSchema } from "../../../../src/config/schemas/callLimits.js";

describe("CallLimitsSchema", () => {
	it("defaults to empty object when no input", () => {
		const result = CallLimitsSchema.parse(undefined);
		assert.deepStrictEqual(result, {});
	});

	it("defaults to empty object when given empty object", () => {
		const result = CallLimitsSchema.parse({});
		assert.deepStrictEqual(result, {});
	});

	it("accepts valid modelRunLimit", () => {
		const result = CallLimitsSchema.parse({ modelRunLimit: 50 });
		assert.strictEqual(result.modelRunLimit, 50);
	});

	it("accepts valid modelThreadLimit", () => {
		const result = CallLimitsSchema.parse({ modelThreadLimit: 200 });
		assert.strictEqual(result.modelThreadLimit, 200);
	});

	it("accepts valid toolRunLimit", () => {
		const result = CallLimitsSchema.parse({ toolRunLimit: 100 });
		assert.strictEqual(result.toolRunLimit, 100);
	});

	it("accepts valid toolThreadLimit", () => {
		const result = CallLimitsSchema.parse({ toolThreadLimit: 500 });
		assert.strictEqual(result.toolThreadLimit, 500);
	});

	it("accepts all four fields together", () => {
		const result = CallLimitsSchema.parse({
			modelRunLimit: 50,
			modelThreadLimit: 200,
			toolRunLimit: 100,
			toolThreadLimit: 500,
		});
		assert.strictEqual(result.modelRunLimit, 50);
		assert.strictEqual(result.modelThreadLimit, 200);
		assert.strictEqual(result.toolRunLimit, 100);
		assert.strictEqual(result.toolThreadLimit, 500);
	});

	it("rejects zero for modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 0 }));
	});

	it("rejects negative for modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: -1 }));
	});

	it("rejects float for modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 1.5 }));
	});

	it("rejects string for modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: "50" }));
	});

	it("rejects zero for toolRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ toolRunLimit: 0 }));
	});

	it("rejects negative for toolThreadLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ toolThreadLimit: -5 }));
	});

	it("rejects unknown keys (strict mode)", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 10, unknownField: 5 }));
	});

	it("leaves undefined fields as undefined", () => {
		const result = CallLimitsSchema.parse({ modelRunLimit: 10 });
		assert.strictEqual(result.modelThreadLimit, undefined);
		assert.strictEqual(result.toolRunLimit, undefined);
		assert.strictEqual(result.toolThreadLimit, undefined);
	});
});
