import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";

const BEDROCK_ENV_KEYS = ["BEDROCK_ENABLED", "BEDROCK_MODEL", "BEDROCK_AWS_REGION", "AWS_REGION"];

describe("loadConfig bedrock env-var materialization", () => {
	let loader;

	beforeEach(async () => {
		loader = await import("../../../src/config/loader.js");
		loader._resetConfigCache();
	});

	afterEach(() => {
		for (const key of BEDROCK_ENV_KEYS) {
			delete process.env[key];
		}
		loader._resetConfigCache();
	});

	it("materializes the bedrock provider from BEDROCK_* env vars", () => {
		process.env.BEDROCK_ENABLED = "true";
		process.env.BEDROCK_MODEL = "us.anthropic.claude-sonnet-4-6";
		process.env.BEDROCK_AWS_REGION = "us-east-1";
		const config = loader.loadConfig();
		const bedrock = config.providers?.bedrock;
		assert.ok(bedrock, "bedrock provider should be materialized");
		assert.strictEqual(bedrock.enabled, true);
		assert.strictEqual(bedrock.model, "us.anthropic.claude-sonnet-4-6");
		// The region is resolved at model-creation time from the environment
		// (BEDROCK_AWS_REGION / AWS_REGION), not stored in the config block.
		assert.strictEqual(bedrock.region, undefined);
	});

	it("does not materialize the bedrock provider when BEDROCK_ENABLED is unset", () => {
		const config = loader.loadConfig();
		// The disabled stub in config.yaml must not become active by default.
		const bedrock = config.providers?.bedrock;
		assert.ok(bedrock, "bedrock stub should exist from config.yaml");
		assert.strictEqual(bedrock.enabled, false);
	});
});
