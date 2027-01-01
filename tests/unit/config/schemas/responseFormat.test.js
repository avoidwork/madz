import { describe, it } from "node:test";
import assert from "node:assert";
import {
	ResponseFormatSchema,
	buildResponseFormatZodSchema,
} from "../../../../src/config/schemas/responseFormat.js";

describe("ResponseFormatSchema", () => {
	it("accepts a valid responseFormat config", () => {
		const result = ResponseFormatSchema.parse({
			fields: {
				severity: { type: "string", required: true },
				score: { type: "number", required: true, minimum: 0, maximum: 10 },
			},
			strict: true,
		});
		assert.strictEqual(result.strict, true);
		assert.strictEqual(Object.keys(result.fields).length, 2);
	});

	it("defaults strict to true", () => {
		const result = ResponseFormatSchema.parse({
			fields: { name: { type: "string" } },
		});
		assert.strictEqual(result.strict, true);
	});

	it("defaults required to true on fields", () => {
		const result = ResponseFormatSchema.parse({
			fields: { name: { type: "string" } },
		});
		assert.strictEqual(result.fields.name.required, true);
	});

	it("rejects invalid type", () => {
		assert.throws(() =>
			ResponseFormatSchema.parse({
				fields: { name: { type: "invalid" } },
			}),
		);
	});

	it("rejects maxLength exceeding 10000", () => {
		assert.throws(() =>
			ResponseFormatSchema.parse({
				fields: { name: { type: "string", maxLength: 99999 } },
			}),
		);
	});

	it("accepts nested object fields", () => {
		const result = ResponseFormatSchema.parse({
			fields: {
				result: {
					type: "object",
					properties: {
						status: { type: "string" },
						code: { type: "number" },
					},
				},
			},
		});
		assert.strictEqual(result.fields.result.type, "object");
	});

	it("accepts array fields with items", () => {
		const result = ResponseFormatSchema.parse({
			fields: {
				items: {
					type: "array",
					items: { type: "string" },
					maxLength: 50,
				},
			},
		});
		assert.strictEqual(result.fields.items.type, "array");
	});
});

describe("buildResponseFormatZodSchema", () => {
	it("builds a schema that validates conforming output", () => {
		const config = {
			fields: {
				severity: { type: "string", required: true },
				score: { type: "number", required: true, minimum: 0, maximum: 10 },
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		const result = schema.parse({ severity: "high", score: 8 });
		assert.strictEqual(result.severity, "high");
		assert.strictEqual(result.score, 8);
	});

	it("builds a schema that rejects non-conforming output", () => {
		const config = {
			fields: {
				severity: { type: "string", required: true },
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		assert.throws(() => schema.parse({ severity: 123 }));
	});

	it("builds a schema that rejects unknown keys when strict", () => {
		const config = {
			fields: { name: { type: "string" } },
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		assert.throws(() => schema.parse({ name: "test", extra: "field" }));
	});

	it("builds a schema that allows unknown keys when not strict", () => {
		const config = {
			fields: { name: { type: "string" } },
			strict: false,
		};
		const schema = buildResponseFormatZodSchema(config);
		const result = schema.parse({ name: "test", extra: "field" });
		assert.strictEqual(result.name, "test");
	});

	it("builds a schema with optional fields", () => {
		const config = {
			fields: {
				required_field: { type: "string", required: true },
				optional_field: { type: "string", required: false },
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		const result = schema.parse({ required_field: "yes" });
		assert.strictEqual(result.required_field, "yes");
		assert.strictEqual(result.optional_field, undefined);
	});

	it("builds a schema with string constraints", () => {
		const config = {
			fields: {
				name: { type: "string", minLength: 2, maxLength: 10 },
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		assert.throws(() => schema.parse({ name: "x" }));
		assert.throws(() => schema.parse({ name: "too long name here" }));
		const result = schema.parse({ name: "valid" });
		assert.strictEqual(result.name, "valid");
	});

	it("builds a schema with number constraints", () => {
		const config = {
			fields: {
				score: { type: "number", minimum: 0, maximum: 100 },
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		assert.throws(() => schema.parse({ score: -1 }));
		assert.throws(() => schema.parse({ score: 101 }));
		const result = schema.parse({ score: 50 });
		assert.strictEqual(result.score, 50);
	});

	it("builds a schema with array constraints", () => {
		const config = {
			fields: {
				items: {
					type: "array",
					items: { type: "string" },
					maxLength: 3,
				},
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		const result = schema.parse({ items: ["a", "b"] });
		assert.strictEqual(result.items.length, 2);
	});

	it("builds a schema with nested objects", () => {
		const config = {
			fields: {
				result: {
					type: "object",
					properties: {
						status: { type: "string", required: true },
						code: { type: "number", required: true },
					},
				},
			},
			strict: true,
		};
		const schema = buildResponseFormatZodSchema(config);
		const result = schema.parse({ result: { status: "ok", code: 200 } });
		assert.strictEqual(result.result.status, "ok");
		assert.strictEqual(result.result.code, 200);
	});
});
