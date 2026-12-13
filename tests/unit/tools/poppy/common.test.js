import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateEndpoint } from "../../../../src/tools/poppy/common.js";

describe("poppy - validateEndpoint", () => {
	it("rejects an empty endpoint", async () => {
		assert.deepStrictEqual(await validateEndpoint(""), { ok: false, error: "endpoint is required" });
	});

	it("rejects a missing endpoint", async () => {
		assert.deepStrictEqual(await validateEndpoint(undefined), { ok: false, error: "endpoint is required" });
	});

	it("rejects a whitespace-only endpoint", async () => {
		assert.strictEqual((await validateEndpoint("   ")).ok, false);
	});

	it("accepts a valid HTTPS public endpoint", async () => {
		assert.deepStrictEqual(await validateEndpoint("https://api.example.com/x"), { ok: true });
	});

	it("rejects a non-HTTPS endpoint", async () => {
		assert.strictEqual((await validateEndpoint("http://example.com/x")).ok, false);
	});

	it("rejects a private address", async () => {
		assert.strictEqual((await validateEndpoint("https://127.0.0.1/x")).ok, false);
	});

	it("rejects a non-string input", async () => {
		assert.strictEqual((await validateEndpoint(123)).ok, false);
	});
});
