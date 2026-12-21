import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ConfigSchema } from "../../../src/config/config.js";
import { _resolveEnvRecursively } from "../../../src/config/loader.js";

describe("primitive array element env var resolution", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
	});

	afterEach(() => {
		process.env = savedEnv;
	});

	it("resolves an indexed primitive array element from env", () => {
		process.env.WEB_RELAY_ALLOWED_ORIGINS_0 = "http://localhost:2244";
		const raw = {
			webRelay: { allowedOrigins: ["http://localhost:3000"] },
		};
		const resolved = _resolveEnvRecursively(raw, []);
		const config = ConfigSchema.parse(resolved);
		assert.deepStrictEqual(config.webRelay.allowedOrigins, ["http://localhost:2244"]);
	});

	it("leaves the config value when the indexed env var is not set", () => {
		delete process.env.WEB_RELAY_ALLOWED_ORIGINS_0;
		const raw = {
			webRelay: { allowedOrigins: ["http://localhost:3000"] },
		};
		const resolved = _resolveEnvRecursively(raw, []);
		const config = ConfigSchema.parse(resolved);
		assert.deepStrictEqual(config.webRelay.allowedOrigins, ["http://localhost:3000"]);
	});

	it("resolves multiple indexed primitive array elements", () => {
		process.env.WEB_RELAY_ALLOWED_ORIGINS_0 = "http://localhost:2244";
		process.env.WEB_RELAY_ALLOWED_ORIGINS_1 = "http://localhost:3000";
		const raw = {
			webRelay: { allowedOrigins: ["http://localhost:3000", "http://localhost:3000"] },
		};
		const resolved = _resolveEnvRecursively(raw, []);
		const config = ConfigSchema.parse(resolved);
		assert.deepStrictEqual(config.webRelay.allowedOrigins, [
			"http://localhost:2244",
			"http://localhost:3000",
		]);
	});

	it("resolves a primitive scalar leaf reached through recursion", () => {
		process.env.WEB_RELAY_PORT = "4000";
		const raw = {
			webRelay: { port: 3000 },
		};
		const resolved = _resolveEnvRecursively(raw, []);
		const config = ConfigSchema.parse(resolved);
		assert.strictEqual(config.webRelay.port, 4000);
	});
});
