import { describe, it } from "node:test";
import assert from "node:assert";
import { validateEndpoint, FETCH_TIMEOUT } from "../../../../src/tools/poppy/common.js";

describe("poppy - validateEndpoint", () => {
	it("returns error for an empty endpoint", async () => {
		const result = await validateEndpoint("");
		assert.strictEqual(result.ok, false);
		assert.strictEqual(result.error, "endpoint is required");
	});

	it("returns error for an undefined endpoint", async () => {
		const result = await validateEndpoint(undefined);
		assert.strictEqual(result.ok, false);
		assert.strictEqual(result.error, "endpoint is required");
	});

	it("accepts a valid HTTPS endpoint", async () => {
		const result = await validateEndpoint("https://api.example.com/x");
		assert.strictEqual(result.ok, true);
	});

	it("rejects a non-HTTPS endpoint", async () => {
		const result = await validateEndpoint("http://example.com/x");
		assert.strictEqual(result.ok, false);
	});

	it("rejects a private/loopback endpoint", async () => {
		const result = await validateEndpoint("https://127.0.0.1/x");
		assert.strictEqual(result.ok, false);
	});

	it("rejects a non-URL string", async () => {
		const result = await validateEndpoint("not a url");
		assert.strictEqual(result.ok, false);
	});
});

describe("poppy - common constants", () => {
	it("exports a default fetch timeout", () => {
		assert.strictEqual(typeof FETCH_TIMEOUT, "number");
		assert.ok(FETCH_TIMEOUT > 0);
	});
});
