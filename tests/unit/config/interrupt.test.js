import assert from "node:assert";
import { describe, it } from "node:test";
import { InterruptSchema, ToolInterruptSchema } from "../../../src/config/schemas/interrupt.js";

describe("InterruptSchema", () => {
	it("defaults to an empty object when absent", () => {
		const result = InterruptSchema.parse(undefined);
		assert.deepStrictEqual(result, {});
	});

	it("parses a valid configuration with tools", () => {
		const result = InterruptSchema.parse({
			tools: {
				file: { allowedDecisions: ["approve", "deny"] },
				process: { allowedDecisions: ["approve", "approve-for-session", "deny"] },
			},
		});
		assert.deepStrictEqual(result.tools.file.allowedDecisions, ["approve", "deny"]);
		assert.deepStrictEqual(result.tools.process.allowedDecisions, [
			"approve",
			"approve-for-session",
			"deny",
		]);
	});

	it("parses an empty tools object", () => {
		const result = InterruptSchema.parse({ tools: {} });
		assert.deepStrictEqual(result.tools, {});
	});

	it("rejects an empty allowedDecisions array", () => {
		assert.throws(() =>
			InterruptSchema.parse({
				tools: { file: { allowedDecisions: [] } },
			}),
		);
	});

	it("rejects an empty string in allowedDecisions", () => {
		assert.throws(() =>
			InterruptSchema.parse({
				tools: { file: { allowedDecisions: [""] } },
			}),
		);
	});

	it("rejects duplicate decisions", () => {
		assert.throws(() =>
			InterruptSchema.parse({
				tools: { file: { allowedDecisions: ["approve", "approve"] } },
			}),
		);
	});

	it("rejects unknown keys in tool config (strict)", () => {
		assert.throws(() =>
			InterruptSchema.parse({
				tools: { file: { allowedDecisions: ["approve"], extra: true } },
			}),
		);
	});

	it("rejects unknown top-level keys (strict)", () => {
		assert.throws(() => InterruptSchema.parse({ tools: {}, unknown: true }));
	});
});

describe("ToolInterruptSchema", () => {
	it("accepts a valid tool config", () => {
		const result = ToolInterruptSchema.parse({
			allowedDecisions: ["approve", "deny"],
		});
		assert.deepStrictEqual(result.allowedDecisions, ["approve", "deny"]);
	});

	it("rejects a missing allowedDecisions", () => {
		assert.throws(() => ToolInterruptSchema.parse({}));
	});

	it("rejects non-string entries", () => {
		assert.throws(() => ToolInterruptSchema.parse({ allowedDecisions: [42] }));
	});
});
