import { describe, it } from "node:test";
import assert from "node:assert";
import { ApiCredentialSchema } from "../../../../src/config/schemas/api.js";

describe("ApiCredentialSchema credential enforcement", () => {
	it("rejects a bearer credential without tokenEnv", () => {
		const result = ApiCredentialSchema.safeParse({ type: "bearer" });
		assert.strictEqual(result.success, false);
		assert.match(result.error.issues[0].message, /tokenEnv is required/);
	});
});
