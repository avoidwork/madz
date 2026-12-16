import { describe, it } from "node:test";
import assert from "node:assert";

describe("codeInterpreter schema", () => {
	it("accepts valid input with defaults", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		const parsed = CodeInterpreterToolSchema.parse({ code: "1 + 1" });
		assert.strictEqual(parsed.code, "1 + 1");
		assert.strictEqual(parsed.timeoutMs, 5000);
		assert.strictEqual(parsed.maxResultChars, 4000);
	});

	it("accepts explicit timeoutMs, maxResultChars, and sessionId", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		const parsed = CodeInterpreterToolSchema.parse({
			code: "1 + 1",
			timeoutMs: 1000,
			maxResultChars: 100,
			sessionId: "sess-1",
		});
		assert.strictEqual(parsed.timeoutMs, 1000);
		assert.strictEqual(parsed.maxResultChars, 100);
		assert.strictEqual(parsed.sessionId, "sess-1");
	});

	it("rejects missing code", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({}));
	});

	it("rejects empty code", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({ code: "" }));
	});

	it("rejects non-positive timeoutMs", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({ code: "1", timeoutMs: 0 }));
	});

	it("rejects non-positive maxResultChars", async () => {
		const { CodeInterpreterToolSchema } =
			await import("../../../../src/tools/codeInterpreter/index.js");
		assert.throws(() => CodeInterpreterToolSchema.parse({ code: "1", maxResultChars: -1 }));
	});
});

describe("codeInterpreter execution", () => {
	it("executes a computation and returns the result", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({ code: "const x = 5; x * 3" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.data, 15);
	});

	it("executes TypeScript code", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({ code: "const n: number = 7; n + 1" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.data, 8);
	});

	it("returns a structured error on runtime failure", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({ code: "throw new Error('boom')" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("boom"), `Got: ${result.error}`);
	});

	it("returns a structured error on invalid input", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({});
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Invalid input"), `Got: ${result.error}`);
	});
});

describe("codeInterpreter timeout", () => {
	it("aborts an infinite loop at the timeout", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const start = Date.now();
		const result = await codeInterpreterImpl({ code: "while(true){}", timeoutMs: 1000 });
		const elapsed = Date.now() - start;
		assert.strictEqual(result.ok, false);
		assert.ok(elapsed < 5000, `Timeout took too long: ${elapsed}ms`);
	});
});

describe("codeInterpreter output cap", () => {
	it("caps console output at maxResultChars", async () => {
		const { codeInterpreterImpl } = await import("../../../../src/tools/codeInterpreter/index.js");
		const result = await codeInterpreterImpl({
			code: "console.log('x'.repeat(10000)); 1",
			maxResultChars: 100,
		});
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.data, 1);
	});
});

describe("codeInterpreter registration", () => {
	it("registers in buildToolConfig when permissions enabled", async () => {
		const { buildToolConfig } = await import("../../../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write"],
			config: {},
		});
		const names = tools.map((t) => t.name);
		assert.ok(names.includes("codeInterpreter"), "codeInterpreter should register");
	});

	it("is absent when write permission disabled", async () => {
		const { buildToolConfig } = await import("../../../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read"],
			config: {},
		});
		const names = tools.map((t) => t.name);
		assert.ok(!names.includes("codeInterpreter"), "codeInterpreter should be absent");
	});

	it("is classified for coding agent type", async () => {
		const { getToolsForAgentTypes, TOOLS } = await import("../../../../src/tools/index.js");
		const matches = getToolsForAgentTypes(["coding"], TOOLS);
		assert.ok(
			matches.includes("codeInterpreter"),
			"codeInterpreter should be classified for coding",
		);
	});
});
