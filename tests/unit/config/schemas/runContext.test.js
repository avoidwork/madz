import { describe, it } from "node:test";
import assert from "node:assert";
import { RunContextSchema } from "../../../../src/config/schemas/runContext.js";

describe("RunContextSchema", () => {
	it("accepts a conforming context with all fields", () => {
		const result = RunContextSchema.parse({
			sessionId: "abc-123",
			model: "gpt-4o",
			cwd: "/home/user/project",
			userId: "user-1",
			featureFlags: { beta: true, darkMode: false },
		});
		assert.strictEqual(result.sessionId, "abc-123");
		assert.strictEqual(result.model, "gpt-4o");
		assert.strictEqual(result.cwd, "/home/user/project");
		assert.strictEqual(result.userId, "user-1");
		assert.deepStrictEqual(result.featureFlags, { beta: true, darkMode: false });
	});

	it("accepts a context with only the required field (cwd)", () => {
		const result = RunContextSchema.parse({ cwd: "/tmp" });
		assert.strictEqual(result.cwd, "/tmp");
		assert.strictEqual(result.sessionId, undefined);
		assert.strictEqual(result.model, undefined);
		assert.strictEqual(result.userId, undefined);
		assert.strictEqual(result.featureFlags, undefined);
	});

	it("rejects a context missing the required cwd field", () => {
		assert.throws(
			() => RunContextSchema.parse({ sessionId: "abc" }),
			(err) => {
				assert.ok(err.message.includes("cwd"));
				return true;
			},
		);
	});

	it("rejects a context with an unknown field (strict mode)", () => {
		assert.throws(
			() => RunContextSchema.parse({ cwd: "/tmp", secret: "leaked" }),
			(err) => {
				assert.ok(err.message.includes("secret") || err.message.includes("unrecognized"));
				return true;
			},
		);
	});

	it("rejects a context where cwd is the wrong type", () => {
		assert.throws(() => RunContextSchema.parse({ cwd: 123 }));
		assert.throws(() => RunContextSchema.parse({ cwd: true }));
	});

	it("rejects a context where sessionId is the wrong type", () => {
		assert.throws(() => RunContextSchema.parse({ cwd: "/tmp", sessionId: 42 }));
	});

	it("rejects a context where featureFlags has non-boolean values", () => {
		assert.throws(() => RunContextSchema.parse({ cwd: "/tmp", featureFlags: { flag: "yes" } }));
	});

	it("allows optional fields to be explicitly undefined", () => {
		const result = RunContextSchema.parse({
			cwd: "/tmp",
			sessionId: undefined,
			model: undefined,
		});
		assert.strictEqual(result.cwd, "/tmp");
		assert.strictEqual(result.sessionId, undefined);
	});
});
