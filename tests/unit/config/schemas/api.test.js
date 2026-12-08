import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ApiCredentialSchema } from "../../../../src/config/schemas/api.js";

describe("ApiCredentialSchema RTE late injection gating", () => {
	beforeEach(() => {
		delete process.env.RTE_LATE_INJECTION;
	});

	afterEach(() => {
		delete process.env.RTE_LATE_INJECTION;
	});

	it("rejects a bearer credential without tokenEnv when the flag is unset", () => {
		const result = ApiCredentialSchema.safeParse({ type: "bearer" });
		assert.strictEqual(result.success, false);
		assert.match(result.error.issues[0].message, /tokenEnv is required/);
	});

	it("accepts a bearer credential without tokenEnv when the flag is set", () => {
		process.env.RTE_LATE_INJECTION = "true";
		const result = ApiCredentialSchema.safeParse({ type: "bearer" });
		assert.strictEqual(result.success, true);
	});
});
