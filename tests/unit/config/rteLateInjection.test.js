import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";

describe("rteLateInjection config flag", () => {
	let loader;
	let config;

	beforeEach(async () => {
		loader = await import("../../../src/config/loader.js");
		loader._resetConfigCache();
		delete process.env.RTE_LATE_INJECTION;
	});

	afterEach(() => {
		loader._resetConfigCache();
		delete process.env.RTE_LATE_INJECTION;
	});

	it("defaults to false when neither env var nor config key is set", () => {
		config = loader.loadConfig();
		assert.strictEqual(config.rteLateInjection, false);
	});

	it("resolves true from the RTE_LATE_INJECTION env var", () => {
		process.env.RTE_LATE_INJECTION = "true";
		config = loader.loadConfig();
		assert.strictEqual(config.rteLateInjection, true);
	});

	it("is recognized by KNOWN_SECTIONS for syncEnv", () => {
		assert.ok(loader.KNOWN_SECTIONS.includes("rteLateInjection"));
	});

	it("isRteLateInjection reflects the resolved config", async () => {
		const configModule = await import("../../../src/config/config.js");
		process.env.RTE_LATE_INJECTION = "true";
		loader.loadConfig();
		assert.strictEqual(configModule.isRteLateInjection(), true);
	});
});
