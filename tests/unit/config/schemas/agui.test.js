import { describe, it } from "node:test";
import assert from "node:assert";
import { AguiSchema } from "../../../../src/config/schemas/agui.js";

describe("AguiSchema", () => {
	it("defaults enabled to false", () => {
		const result = AguiSchema.parse({});
		assert.strictEqual(result.enabled, false);
	});

	it("defaults port to 3001", () => {
		const result = AguiSchema.parse({});
		assert.strictEqual(result.port, 3001);
	});

	it("defaults host to 127.0.0.1", () => {
		const result = AguiSchema.parse({});
		assert.strictEqual(result.host, "127.0.0.1");
	});

	it("defaults allowedOrigins to http://localhost:3000", () => {
		const result = AguiSchema.parse({});
		assert.deepStrictEqual(result.allowedOrigins, ["http://localhost:3000"]);
	});

	it("defaults maxConnections to 10", () => {
		const result = AguiSchema.parse({});
		assert.strictEqual(result.maxConnections, 10);
	});

	it("defaults streamEnabled to true", () => {
		const result = AguiSchema.parse({});
		assert.strictEqual(result.streamEnabled, true);
	});

	it("accepts streamEnabled false", () => {
		const result = AguiSchema.parse({ streamEnabled: false });
		assert.strictEqual(result.streamEnabled, false);
	});
});
