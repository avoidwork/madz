import { describe, it, afterEach } from "node:test";
import assert from "node:assert";
import { ReplSession } from "@langchain/quickjs";

afterEach(() => {
	ReplSession.clearCache();
});

describe("codeInterpreter tool schema", () => {
	it("parses valid input", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		const parsed = CodeInterpreterToolSchema.parse({ code: "1 + 1" });
		assert.strictEqual(parsed.code, "1 + 1");
	});

	it("applies default timeout and maxResultChars", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		const parsed = CodeInterpreterToolSchema.parse({ code: "1 + 1" });
		assert.strictEqual(parsed.timeoutMs, undefined);
		assert.strictEqual(parsed.maxResultChars, undefined);
	});

	it("rejects empty code", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({ code: "" }));
	});

	it("rejects non-positive timeout", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({ code: "1", timeoutMs: 0 }));
	});
});

describe("codeInterpreter tool impl", () => {
	it("executes code and returns a result", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({ code: "1 + 1" });
		assert.strictEqual(result.ok, true);
		assert.ok(result.output.includes("2"), `Got: ${result.output}`);
	});

	it("returns an error for code that throws", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({ code: "throw new Error('boom')" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error, "Expected an error message");
	});

	it("enforces the execution timeout on long-running code", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({
			code: "while (true) {}",
			timeoutMs: 100,
		});
		assert.strictEqual(result.ok, false);
		assert.ok(result.error, "Expected a timeout error");
	});

	it("caps the output returned to the model", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({
			code: "'x'.repeat(10000)",
			maxResultChars: 100,
		});
		assert.strictEqual(result.ok, true);
		assert.ok(result.output.length <= 200, `Output too long: ${result.output.length}`);
	});
});
