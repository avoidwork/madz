import { describe, it } from "node:test";
import assert from "node:assert";
import {
	WebRelaySchema,
	WebRelayAguiSchema,
	WebRelayAgentProtocolSchema,
} from "../../../../src/config/schemas/webRelay.js";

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

	it("defaults the agui sub-section", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.agui.enabled, false);
		assert.strictEqual(result.agui.streamEnabled, true);
	});

	it("defaults the agentProtocol sub-section", () => {
		const result = WebRelaySchema.parse({});
		assert.strictEqual(result.agentProtocol.enabled, false);
		assert.strictEqual(result.agentProtocol.maxConcurrentRuns, 10);
	});
});

describe("WebRelayAguiSchema", () => {
	it("defaults enabled to false", () => {
		const result = WebRelayAguiSchema.parse({});
		assert.strictEqual(result.enabled, false);
	});

	it("defaults allowedOrigins to http://localhost:3000", () => {
		const result = WebRelayAguiSchema.parse({});
		assert.deepStrictEqual(result.allowedOrigins, ["http://localhost:3000"]);
	});

	it("defaults maxConnections to 10", () => {
		const result = WebRelayAguiSchema.parse({});
		assert.strictEqual(result.maxConnections, 10);
	});

	it("defaults streamEnabled to true", () => {
		const result = WebRelayAguiSchema.parse({});
		assert.strictEqual(result.streamEnabled, true);
	});

	it("accepts streamEnabled false", () => {
		const result = WebRelayAguiSchema.parse({ streamEnabled: false });
		assert.strictEqual(result.streamEnabled, false);
	});

	it("has no host or port — the consolidated server uses webRelay's", () => {
		const result = WebRelayAguiSchema.parse({});
		assert.strictEqual(result.host, undefined);
		assert.strictEqual(result.port, undefined);
	});
});

describe("WebRelayAgentProtocolSchema", () => {
	it("defaults enabled to false", () => {
		const result = WebRelayAgentProtocolSchema.parse({});
		assert.strictEqual(result.enabled, false);
	});

	it("defaults allowedOrigins to http://localhost:3000", () => {
		const result = WebRelayAgentProtocolSchema.parse({});
		assert.deepStrictEqual(result.allowedOrigins, ["http://localhost:3000"]);
	});

	it("defaults maxBodySize to 1 MB", () => {
		const result = WebRelayAgentProtocolSchema.parse({});
		assert.strictEqual(result.maxBodySize, 1048576);
	});

	it("defaults maxConcurrentRuns to 10", () => {
		const result = WebRelayAgentProtocolSchema.parse({});
		assert.strictEqual(result.maxConcurrentRuns, 10);
	});

	it("carries no credential fields — auth is env-var driven", () => {
		const result = WebRelayAgentProtocolSchema.parse({});
		assert.strictEqual(result.apiKey, undefined);
		assert.strictEqual(result.apiKeys, undefined);
		assert.strictEqual(result.jwtSecret, undefined);
	});
});
