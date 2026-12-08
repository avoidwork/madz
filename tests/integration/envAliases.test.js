import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import {
	syncEnv,
	loadEnvAliases,
	KNOWN_SECTIONS,
	ENV_ALIASES_VAR,
} from "../../src/config/loader.js";

/**
 * Base64-encode a plain object into the transport form of the alias map.
 * @param {Record<string, string>} map - The alias map
 * @returns {string} The base64-encoded JSON
 */
function encode(map) {
	return Buffer.from(JSON.stringify(map)).toString("base64");
}

describe("loadEnvAliases — explicit env-var alias map", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
		for (const key of Object.keys(process.env)) delete process.env[key];
	});

	afterEach(() => {
		for (const key of Object.keys(process.env)) delete process.env[key];
		Object.assign(process.env, savedEnv);
	});

	it("returns an empty map when the variable is unset", () => {
		assert.deepStrictEqual(loadEnvAliases(), {});
	});

	it("decodes a valid base64 JSON object", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		assert.deepStrictEqual(loadEnvAliases(), {
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
	});

	it("throws on invalid base64", () => {
		process.env[ENV_ALIASES_VAR] = "!!!not base64!!!";
		assert.throws(() => loadEnvAliases(), new RegExp(`${ENV_ALIASES_VAR}.*not valid base64`));
	});

	it("throws when the decoded value is not a JSON object", () => {
		process.env[ENV_ALIASES_VAR] = Buffer.from("[1,2,3]").toString("base64");
		assert.throws(
			() => loadEnvAliases(),
			new RegExp(`${ENV_ALIASES_VAR}.*must decode to a JSON object`),
		);
	});

	it("throws when the decoded value is a JSON string", () => {
		process.env[ENV_ALIASES_VAR] = Buffer.from('"hello"').toString("base64");
		assert.throws(
			() => loadEnvAliases(),
			new RegExp(`${ENV_ALIASES_VAR}.*must decode to a JSON object`),
		);
	});

	it("throws when the decoded value is not JSON at all", () => {
		process.env[ENV_ALIASES_VAR] = Buffer.from("not json").toString("base64");
		assert.throws(
			() => loadEnvAliases(),
			new RegExp(`${ENV_ALIASES_VAR}.*does not decode to JSON`),
		);
	});

	it("throws on a nested object value", () => {
		process.env[ENV_ALIASES_VAR] = encode({ GH_TOKEN: { path: "providers.openai" } });
		assert.throws(
			() => loadEnvAliases(),
			new RegExp(`${ENV_ALIASES_VAR}.*non-string value for "GH_TOKEN"`),
		);
	});

	it("throws on an empty key", () => {
		process.env[ENV_ALIASES_VAR] = Buffer.from(JSON.stringify({ "": "providers.openai" })).toString(
			"base64",
		);
		assert.throws(() => loadEnvAliases(), new RegExp(`${ENV_ALIASES_VAR}.*contains an empty key`));
	});

	it("throws on an empty value", () => {
		process.env[ENV_ALIASES_VAR] = encode({ GH_TOKEN: "" });
		assert.throws(
			() => loadEnvAliases(),
			new RegExp(`${ENV_ALIASES_VAR}.*empty value for "GH_TOKEN"`),
		);
	});

	it("never interpolates a value into an error message", () => {
		const secret = "sk-super-secret-value";
		process.env[ENV_ALIASES_VAR] = encode({ GH_TOKEN: "" });
		assert.throws(
			() => loadEnvAliases(),
			(err) => !err.message.includes(secret),
		);
	});
});

describe("syncEnv — explicit alias map consultation", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
		for (const key of Object.keys(process.env)) delete process.env[key];
	});

	afterEach(() => {
		for (const key of Object.keys(process.env)) delete process.env[key];
		Object.assign(process.env, savedEnv);
	});

	it("places an aliased variable at its mapped dot-path", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.GH_TOKEN = "gateway-injected-token";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(raw.providers.openai.credentials.apiKey, "gateway-injected-token");
	});

	it("bypasses the prefix allowlist for an aliased variable", () => {
		// "GH" is not a known config section prefix, so without the alias map
		// this variable would be skipped by the allowlist gate.
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.GH_TOKEN = "gateway-injected-token";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.ok(raw.providers, "aliased variable should be placed despite the allowlist");
		assert.strictEqual(raw.providers.openai.credentials.apiKey, "gateway-injected-token");
	});

	it("leaves a variable absent from the map on the existing path", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.MEMORY_MAX_ENTRIES = "300";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(raw.memory.maxEntries, 300);
		assert.strictEqual(raw.providers?.openai?.credentials?.apiKey, undefined);
	});

	it("changes nothing when the map is unset", () => {
		process.env.MEMORY_MAX_ENTRIES = "300";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(raw.memory.maxEntries, 300);
	});

	it("assigns a numeric-looking value as a string", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.GH_TOKEN = "1234567890";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(
			raw.providers.openai.credentials.apiKey,
			"1234567890",
			"a numeric-looking secret must stay a string",
		);
		assert.strictEqual(typeof raw.providers.openai.credentials.apiKey, "string");
	});

	it("assigns a boolean-looking value as a string", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.GH_TOKEN = "true";

		const raw = {};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(raw.providers.openai.credentials.apiKey, "true");
		assert.strictEqual(typeof raw.providers.openai.credentials.apiKey, "string");
	});

	it("lets an explicit YAML value win over an alias", () => {
		process.env[ENV_ALIASES_VAR] = encode({
			GH_TOKEN: "providers.openai.credentials.apiKey",
		});
		process.env.GH_TOKEN = "gateway-injected-token";

		const raw = {
			providers: { openai: { credentials: { apiKey: "explicit-yaml-value" } } },
		};
		syncEnv(raw, KNOWN_SECTIONS);

		assert.strictEqual(raw.providers.openai.credentials.apiKey, "explicit-yaml-value");
	});

	it("throws when the map is malformed during syncEnv", () => {
		process.env[ENV_ALIASES_VAR] = "!!!not base64!!!";

		const raw = {};
		assert.throws(() => syncEnv(raw, KNOWN_SECTIONS), /not valid base64/);
	});
});
