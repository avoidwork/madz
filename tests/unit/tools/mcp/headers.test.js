import { describe, it } from "node:test";
import assert from "node:assert";
import { normalizeHeaderName, normalizeHeaders } from "../../../../src/tools/mcp/headers.js";

describe("normalizeHeaderName", () => {
	it("maps underscores to hyphens", () => {
		assert.strictEqual(normalizeHeaderName("X_API_KEY"), "X-API-KEY");
	});

	it("passes through hyphenated names unchanged", () => {
		assert.strictEqual(normalizeHeaderName("X-Api-Key"), "X-Api-Key");
	});

	it("returns null for an empty string", () => {
		assert.strictEqual(normalizeHeaderName(""), null);
	});

	it("returns null for a non-string value", () => {
		assert.strictEqual(normalizeHeaderName(undefined), null);
		assert.strictEqual(normalizeHeaderName(null), null);
	});

	it("rejects names with invalid token characters", () => {
		assert.strictEqual(normalizeHeaderName("X-Key\r\nInjected"), null);
		assert.strictEqual(normalizeHeaderName("X Key"), null);
		assert.strictEqual(normalizeHeaderName("X-Key\n"), null);
	});
});

describe("normalizeHeaders", () => {
	it("normalizes all header names in a record", () => {
		const result = normalizeHeaders({
			X_API_KEY: "secret",
			AUTHORIZATION: "Bearer tok",
		});
		assert.deepStrictEqual(result, {
			"X-API-KEY": "secret",
			AUTHORIZATION: "Bearer tok",
		});
	});

	it("preserves hyphenated YAML-configured headers unchanged", () => {
		const result = normalizeHeaders({ "X-Api-Key": "secret" });
		assert.deepStrictEqual(result, { "X-Api-Key": "secret" });
	});

	it("drops headers with invalid names", () => {
		const result = normalizeHeaders({ "X-Key\r\nInjected": "value", "X-OK": "ok" });
		assert.deepStrictEqual(result, { "X-OK": "ok" });
	});

	it("handles an empty record", () => {
		assert.deepStrictEqual(normalizeHeaders({}), {});
	});

	it("handles a missing or non-object headers value", () => {
		assert.deepStrictEqual(normalizeHeaders(undefined), {});
		assert.deepStrictEqual(normalizeHeaders(null), {});
	});

	it("handles multiple headers for the same server", () => {
		const result = normalizeHeaders({
			X_API_KEY: "secret",
			X_TENANT_ID: "tenant-1",
			AUTHORIZATION: "Bearer tok",
		});
		assert.deepStrictEqual(result, {
			"X-API-KEY": "secret",
			"X-TENANT-ID": "tenant-1",
			AUTHORIZATION: "Bearer tok",
		});
	});

	it("preserves empty header values", () => {
		const result = normalizeHeaders({ X_EMPTY: "" });
		assert.deepStrictEqual(result, { "X-EMPTY": "" });
	});
});
