import { describe, it } from "node:test";
import assert from "node:assert";
import { WebRelaySchema } from "../../../../src/config/schemas/webRelay.js";

describe("WebRelaySchema", () => {
	it("defaults enabled to false", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.enabled, false);
	});

	it("defaults host to 0.0.0.0", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.host, "0.0.0.0");
	});

	it("defaults port to 3000", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.port, 3000);
	});

	it("defaults mode to local", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.mode, "local");
	});

	it("accepts mode remote", () => {
		const result = WebRelaySchema.parse({ mode: "remote" });
		assert.strictEqual(result.mode, "remote");
	});

	it("rejects an invalid mode", () => {
		assert.throws(() => WebRelaySchema.parse({ mode: "invalid" }));
	});

	it("defaults allowedOrigins to http://localhost:3000", () => {
		const result = WebRelaySchema.parse({});
		assert.deepStrictEqual(result.allowedOrigins, ["http://localhost:3000"]);
	});

	it("accepts custom allowedOrigins", () => {
		const result = WebRelaySchema.parse({ allowedOrigins: ["http://example.com"] });
		assert.deepStrictEqual(result.allowedOrigins, ["http://example.com"]);
	});

	it("defaults maxSessions to 5", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.maxSessions, 5);
	});

	it("defaults idleTimeoutMs to 300000", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.idleTimeoutMs, 300000);
	});

	it("defaults remote to an empty object", () => {
		const result = WebRelaySchema.parse({});
		assert.deepStrictEqual(result.remote, {});
	});

	it("accepts remote host/port/username", () => {
		const result = WebRelaySchema.parse({
			remote: { host: "example.com", port: 2222, username: "user" },
		});
		assert.strictEqual(result.remote.host, "example.com");
		assert.strictEqual(result.remote.port, 2222);
		assert.strictEqual(result.remote.username, "user");
	});
});
