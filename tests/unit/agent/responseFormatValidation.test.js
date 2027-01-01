import { describe, it } from "node:test";
import assert from "node:assert";
import { validateResponseFormat } from "../../../src/agent/validateResponseFormat.js";
import { ResponseFormatValidationError } from "../../../src/agent/responseFormatValidation.js";

describe("validateResponseFormat", () => {
	const simpleConfig = {
		fields: {
			severity: { type: "string", required: true },
			score: { type: "number", required: true, minimum: 0, maximum: 10 },
		},
		strict: true,
	};

	it("returns validated result for conforming object output", () => {
		const output = { severity: "high", score: 8 };
		const result = validateResponseFormat(output, simpleConfig, "test-agent");
		assert.strictEqual(result.severity, "high");
		assert.strictEqual(result.score, 8);
	});

	it("returns validated result for conforming JSON string output", () => {
		const output = '{"severity":"low","score":3}';
		const result = validateResponseFormat(output, simpleConfig, "test-agent");
		assert.strictEqual(result.severity, "low");
		assert.strictEqual(result.score, 3);
	});

	it("throws ResponseFormatValidationError for non-conforming output", () => {
		const output = { severity: 123, score: 8 };
		assert.throws(
			() => validateResponseFormat(output, simpleConfig, "test-agent"),
			(err) => {
				assert.ok(err instanceof ResponseFormatValidationError);
				assert.strictEqual(err.subagent, "test-agent");
				assert.ok(err.field.length > 0);
				assert.ok(err.code.length > 0);
				return true;
			},
		);
	});

	it("throws ResponseFormatValidationError for invalid JSON string", () => {
		const output = "not valid json at all";
		assert.throws(
			() => validateResponseFormat(output, simpleConfig, "test-agent"),
			(err) => {
				assert.ok(err instanceof ResponseFormatValidationError);
				assert.strictEqual(err.code, "invalid_json");
				assert.strictEqual(err.subagent, "test-agent");
				return true;
			},
		);
	});

	it("throws ResponseFormatValidationError for missing required field", () => {
		const output = { severity: "high" };
		assert.throws(
			() => validateResponseFormat(output, simpleConfig, "test-agent"),
			(err) => {
				assert.ok(err instanceof ResponseFormatValidationError);
				assert.ok(err.field.includes("score"));
				return true;
			},
		);
	});

	it("throws ResponseFormatValidationError for unknown field in strict mode", () => {
		const output = { severity: "high", score: 5, extra: "field" };
		assert.throws(
			() => validateResponseFormat(output, simpleConfig, "test-agent"),
			(err) => {
				assert.ok(err instanceof ResponseFormatValidationError);
				return true;
			},
		);
	});

	it("error contains structured fields", () => {
		const output = { severity: 999, score: 8 };
		try {
			validateResponseFormat(output, simpleConfig, "code-review");
			assert.fail("Should have thrown");
		} catch (err) {
			assert.ok(err instanceof ResponseFormatValidationError);
			assert.strictEqual(err.name, "ResponseFormatValidationError");
			assert.strictEqual(err.subagent, "code-review");
			assert.ok(typeof err.field === "string");
			assert.ok(typeof err.expected === "string");
			assert.ok(typeof err.received === "string");
			assert.ok(typeof err.code === "string");
		}
	});

	it("truncates long received values in error", () => {
		const longValue = "x".repeat(500);
		// severity is string type so it passes, but score is number so it fails
		const output = { severity: "high", score: longValue };
		try {
			validateResponseFormat(output, simpleConfig, "test-agent");
			assert.fail("Should have thrown");
		} catch (err) {
			assert.ok(err instanceof ResponseFormatValidationError);
			assert.ok(err.received.length <= 210); // 200 + "..."
		}
	});

	it("handles optional fields correctly", () => {
		const config = {
			fields: {
				required_field: { type: "string", required: true },
				optional_field: { type: "string", required: false },
			},
			strict: true,
		};
		const result = validateResponseFormat({ required_field: "yes" }, config, "test-agent");
		assert.strictEqual(result.required_field, "yes");
		assert.strictEqual(result.optional_field, undefined);
	});

	it("handles nested object validation", () => {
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
		const result = validateResponseFormat(
			{ result: { status: "ok", code: 200 } },
			config,
			"test-agent",
		);
		assert.strictEqual(result.result.status, "ok");
		assert.strictEqual(result.result.code, 200);
	});

	it("reports nested field path on failure", () => {
		const config = {
			fields: {
				result: {
					type: "object",
					properties: {
						status: { type: "string", required: true },
					},
				},
			},
			strict: true,
		};
		try {
			validateResponseFormat({ result: { status: 123 } }, config, "test-agent");
			assert.fail("Should have thrown");
		} catch (err) {
			assert.ok(err instanceof ResponseFormatValidationError);
			assert.ok(err.field.includes("result"));
		}
	});
});
