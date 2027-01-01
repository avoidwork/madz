import { describe, it } from "node:test";
import assert from "node:assert";
import { EngineSchema } from "../../../../src/config/schemas/engine.js";
import { ConfigSchema } from "../../../../src/config/config.js";

describe("EngineSchema", () => {
	it("applies safe defaults when the section is empty", () => {
		const parsed = EngineSchema.parse({});
		assert.strictEqual(parsed.enabled, false);
		assert.strictEqual(parsed.host, "0.0.0.0");
		assert.strictEqual(parsed.port, 3001);
		assert.deepStrictEqual(parsed.allowedOrigins, ["http://localhost:3001"]);
		assert.strictEqual(parsed.maxSessions, 5);
		assert.strictEqual(parsed.idleTimeoutMs, 300000);
	});

	it("accepts a fully specified section", () => {
		const parsed = EngineSchema.parse({
			enabled: true,
			host: "127.0.0.1",
			port: 4000,
			allowedOrigins: ["https://madz.example.com"],
			maxSessions: 10,
			idleTimeoutMs: 60000,
		});
		assert.strictEqual(parsed.enabled, true);
		assert.strictEqual(parsed.port, 4000);
	});

	it("rejects a non-positive port", () => {
		assert.throws(() => EngineSchema.parse({ port: 0 }));
		assert.throws(() => EngineSchema.parse({ port: -1 }));
	});

	it("rejects a non-integer port", () => {
		assert.throws(() => EngineSchema.parse({ port: 3001.5 }));
	});

	it("rejects a non-positive maxSessions", () => {
		assert.throws(() => EngineSchema.parse({ maxSessions: 0 }));
	});

	it("rejects a non-positive idleTimeoutMs", () => {
		assert.throws(() => EngineSchema.parse({ idleTimeoutMs: -5 }));
	});
});

describe("ConfigSchema — engine section", () => {
	it("defaults the engine section when absent", () => {
		const parsed = ConfigSchema.parse({});
		// The section default is `{}`, so field defaults come from EngineSchema
		// only when the section is parsed through it; ConfigSchema.parse({})
		// yields the raw default object.
		assert.deepStrictEqual(parsed.engine, {});
		assert.deepStrictEqual(EngineSchema.parse(parsed.engine).enabled, false);
		assert.strictEqual(EngineSchema.parse(parsed.engine).port, 3001);
	});

	it("validates a configured engine section", () => {
		const parsed = ConfigSchema.parse({ engine: { enabled: true, port: 5000 } });
		assert.strictEqual(parsed.engine.enabled, true);
		assert.strictEqual(parsed.engine.port, 5000);
	});
});
