import { describe, it } from "node:test";
import assert from "node:assert";
import { MemoryConsolidationSchema, MemorySchema } from "../../../../src/config/schemas/memory.js";

describe("MemoryConsolidationSchema", () => {
	it("applies production-safe defaults", () => {
		const result = MemoryConsolidationSchema.parse({});
		assert.strictEqual(result.enabled, true);
		assert.strictEqual(result.cron, "0 3 * * *");
		assert.strictEqual(result.retentionDays, 90);
		assert.strictEqual(result.notify, false);
	});

	it("preserves configured values", () => {
		const result = MemoryConsolidationSchema.parse({
			enabled: false,
			cron: "0 4 * * 0",
			retentionDays: 30,
			notify: true,
		});
		assert.strictEqual(result.enabled, false);
		assert.strictEqual(result.cron, "0 4 * * 0");
		assert.strictEqual(result.retentionDays, 30);
		assert.strictEqual(result.notify, true);
	});

	it("rejects negative retentionDays", () => {
		assert.throws(() => MemoryConsolidationSchema.parse({ retentionDays: -1 }));
	});

	it("rejects non-integer retentionDays", () => {
		assert.throws(() => MemoryConsolidationSchema.parse({ retentionDays: 1.5 }));
	});

	it("accepts zero retentionDays", () => {
		const result = MemoryConsolidationSchema.parse({ retentionDays: 0 });
		assert.strictEqual(result.retentionDays, 0);
	});

	it("is nested under MemorySchema with defaults", () => {
		const result = MemorySchema.parse({});
		assert.deepStrictEqual(result.consolidation, {
			enabled: true,
			cron: "0 3 * * *",
			retentionDays: 90,
			notify: false,
		});
	});
});
