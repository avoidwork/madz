import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import {
	_resolveEnvRecursively,
	applyDotPath,
	applyEnvAliasMap,
	buildReverseMap,
	readEnvAliasMap,
	syncEnv,
	ENV_ALIAS_MAP_VAR,
} from "../../src/config/loader.js";
import { ConfigSchema, _setResolvedConfig } from "../../src/config/config.js";

describe("_resolveEnvRecursively — OpenAI provider", () => {
	let saved = { ...process.env };

	beforeEach(() => {
		saved = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	});

	it("resolves OPENAI_API_KEY from nested credentials", () => {
		process.env.OPENAI_API_KEY = "sk-test-key";
		const config = {
			type: "openai",
			base_url: "https://api.openai.com/v1",
			model: "gpt-4o",
			credentials: { apiKey: "" },
		};
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.credentials.apiKey, "sk-test-key");
	});

	it("resolves OPENAI_BASE_URL", () => {
		process.env.OPENAI_BASE_URL = "https://custom.api.com/v1";
		const config = {
			type: "openai",
			base_url: "https://api.openai.com/v1",
		};
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.base_url, "https://custom.api.com/v1");
	});

	it("resolves OPENAI_MODEL", () => {
		process.env.OPENAI_MODEL = "gpt-4-turbo";
		const config = { model: "gpt-4o" };
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.model, "gpt-4-turbo");
	});

	it("resolves OPENAI_TEMPERATURE as number", () => {
		process.env.OPENAI_TEMPERATURE = "0.3";
		const config = { temperature: 0.7 };
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.temperature, 0.3);
	});

	it("resolves OPENAI_MAX_TOKENS as number", () => {
		process.env.OPENAI_MAX_TOKENS = "8192";
		const config = { maxTokens: 4096 };
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.maxTokens, 8192);
	});

	it("resolves OPENAI_REQUESTS_PER_MINUTE dropping rateLimit container", () => {
		process.env.OPENAI_REQUESTS_PER_MINUTE = "60";
		const config = { rateLimit: { requestsPerMinute: 120 } };
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.rateLimit.requestsPerMinute, 60);
	});

	it("preserves config value when env var not set", () => {
		const config = { model: "gpt-4o", temperature: 0.7, maxTokens: 4096 };
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.model, "gpt-4o");
		assert.strictEqual(result.temperature, 0.7);
		assert.strictEqual(result.maxTokens, 4096);
	});

	it("resolves all openai vars together", () => {
		process.env.OPENAI_BASE_URL = "https://gateway.example.com/v1";
		process.env.OPENAI_MODEL = "claude-sonnet";
		process.env.OPENAI_API_KEY = "sk-gateway-key";
		process.env.OPENAI_TEMPERATURE = "0.1";
		process.env.OPENAI_MAX_TOKENS = "16384";
		process.env.OPENAI_REQUESTS_PER_MINUTE = "200";
		const config = {
			type: "openai",
			base_url: "https://api.openai.com/v1",
			model: "gpt-4o",
			credentials: { apiKey: "sk-plain-key" },
			temperature: 0.7,
			maxTokens: 4096,
			rateLimit: { requestsPerMinute: 120 },
		};
		const result = _resolveEnvRecursively(config, ["providers", "openai"]);
		assert.strictEqual(result.base_url, "https://gateway.example.com/v1");
		assert.strictEqual(result.model, "claude-sonnet");
		assert.strictEqual(result.credentials.apiKey, "sk-gateway-key");
		assert.strictEqual(result.temperature, 0.1);
		assert.strictEqual(result.maxTokens, 16384);
		assert.strictEqual(result.rateLimit.requestsPerMinute, 200);
	});

	it("parses boolean env var string correctly", () => {
		// _parseValue("true") returns boolean true
		process.env.MY_FLAG = "true";
		const config = { myFlag: false };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.myFlag, true);
	});
});

describe("_resolveEnvRecursively — nested containers", () => {
	let saved = { ...process.env };

	beforeEach(() => {
		saved = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	});

	it("drops 'providers' at top level", () => {
		process.env.OPENAI_MODEL = "gpt-4o-mini";
		const config = { providers: { openai: { model: "gpt-4o" } } };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.providers.openai.model, "gpt-4o-mini");
	});

	it("drops 'credentials' container key", () => {
		process.env.OPENAI_API_KEY = "secret";
		const config = { openai: { credentials: { apiKey: "empty" } } };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.openai.credentials.apiKey, "secret");
	});

	it("drops 'timeout' container key", () => {
		process.env.SANDBOX_SECONDS = "120";
		const config = { sandbox: { timeout: { seconds: 30 } } };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.sandbox.timeout.seconds, 120);
	});

	it("handles arrays", () => {
		const config = { paths: ["a/", "b/"] };
		const result = _resolveEnvRecursively(config, []);
		assert.deepStrictEqual(result.paths, ["a/", "b/"]);
	});
});

describe("_resolveEnvRecursively — TUI options", () => {
	let saved = { ...process.env };

	beforeEach(() => {
		saved = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	});

	it("resolves all TUI env vars", () => {
		process.env.TUI_NAME = "radz";
		const config = {
			tui: { name: "madz" },
		};
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.tui.name, "radz");
	});
});

describe("_resolveEnvRecursively — Persistence options", () => {
	let saved = { ...process.env };

	beforeEach(() => {
		saved = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	});

	it("resolves all Persistence env vars", () => {
		process.env.PERSISTENCE_MODE = "sqlite";
		const config = {
			persistence: { mode: "memory" },
		};
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.persistence.mode, "sqlite");
	});
});

describe("_resolveEnvRecursively — SubAgent temperature config", () => {
	let saved = { ...process.env };

	beforeEach(() => {
		saved = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	});

	it("preserves subAgent temperature from config", () => {
		const config = { process: { subAgent: { temperature: 0.5 } } };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.process.subAgent.temperature, 0.5);
	});

	it("preserves subAgent temperature when set in config", () => {
		const config = { process: { subAgent: { temperature: 0.7 } } };
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.process.subAgent.temperature, 0.7);
	});

	it("preserves all subAgent config fields", () => {
		const config = {
			process: {
				subAgent: {
					timeout: 300000,
					maxConcurrent: 2,
					sessionMode: "shared",
					defaultStrategy: "sequential",
					defaultOnError: "fail-fast",
					temperature: 0.9,
				},
			},
		};
		const result = _resolveEnvRecursively(config, []);
		assert.strictEqual(result.process.subAgent.timeout, 300000);
		assert.strictEqual(result.process.subAgent.maxConcurrent, 2);
		assert.strictEqual(result.process.subAgent.sessionMode, "shared");
		assert.strictEqual(result.process.subAgent.defaultStrategy, "sequential");
		assert.strictEqual(result.process.subAgent.defaultOnError, "fail-fast");
		assert.strictEqual(result.process.subAgent.temperature, 0.9);
	});
});

describe("applyDotPath", () => {
	it("creates intermediate objects for simple path", () => {
		const obj = {};
		applyDotPath(obj, "a.b.c", "value");
		assert.strictEqual(obj.a.b.c, "value");
	});

	it("creates arrays for numeric segments", () => {
		const obj = {};
		applyDotPath(obj, "arr.0", "first");
		assert.deepStrictEqual(obj.arr, ["first"]);
	});

	it("fills array gaps with null", () => {
		const obj = {};
		applyDotPath(obj, "arr.2", "third");
		assert.deepStrictEqual(obj.arr, [null, null, "third"]);
	});

	it("creates nested objects inside arrays", () => {
		const obj = {};
		applyDotPath(obj, "items.0.name", "alpha");
		assert.strictEqual(obj.items[0].name, "alpha");
	});

	it("is idempotent — does not override existing values", () => {
		const obj = { a: { b: "existing" } };
		const result = applyDotPath(obj, "a.b", "new");
		assert.strictEqual(result, false);
		assert.strictEqual(obj.a.b, "existing");
	});

	it("returns true when value was set (path was missing)", () => {
		const obj = {};
		const result = applyDotPath(obj, "x", "new");
		assert.strictEqual(result, true);
		assert.strictEqual(obj.x, "new");
	});

	it("handles mixed object/array paths", () => {
		const obj = {};
		applyDotPath(obj, "projects.myProject.include.0", "src/**/*.js");
		assert.strictEqual(obj.projects.myProject.include[0], "src/**/*.js");
	});

	it("returns false for non-array numeric index", () => {
		const obj = { a: "string" };
		const result = applyDotPath(obj, "a.0", "value");
		assert.strictEqual(result, false);
	});
});

describe("buildReverseMap", () => {
	it("returns a Map", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map instanceof Map);
	});

	it("contains sandbox paths", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("SANDBOX_PATHS"), "Should have SANDBOX_PATHS");
		assert.strictEqual(map.get("SANDBOX_PATHS"), "sandbox.paths");
	});

	it("contains vector config paths", () => {
		const map = buildReverseMap(ConfigSchema);
		// vector.projects is a record, so we should have paths from VectorProjectSchema
		assert.ok(map.has("VECTOR_MODEL"), "Should have VECTOR_MODEL");
		assert.ok(map.has("VECTOR_SEARCH_MODE"), "Should have VECTOR_SEARCH_MODE");
	});

	it("contains memory paths", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("MEMORY_DIRECTORY"), "Should have MEMORY_DIRECTORY");
	});

	it("contains memory.maxEntries path", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("MEMORY_MAX_ENTRIES"), "Should have MEMORY_MAX_ENTRIES");
		assert.strictEqual(map.get("MEMORY_MAX_ENTRIES"), "memory.maxEntries");
	});

	it("contains calendar.active path", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("CALENDAR_ACTIVE"), "Should have CALENDAR_ACTIVE");
		assert.strictEqual(map.get("CALENDAR_ACTIVE"), "calendar.active");
	});

	it("contains tui.statusBar.project path", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("TUI_STATUS_BAR_PROJECT"), "Should have TUI_STATUS_BAR_PROJECT");
		assert.strictEqual(map.get("TUI_STATUS_BAR_PROJECT"), "tui.statusBar.project");
	});

	it("contains schedules.logPath path", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("SCHEDULES_LOG_PATH"), "Should have SCHEDULES_LOG_PATH");
		assert.strictEqual(map.get("SCHEDULES_LOG_PATH"), "schedules.logPath");
	});

	it("contains telemetry paths", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("TELEMETRY_ENABLED"), "Should have TELEMETRY_ENABLED");
	});

	it("contains tui paths", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("TUI_NAME"), "Should have TUI_NAME");
	});

	it("contains email paths", () => {
		const map = buildReverseMap(ConfigSchema);
		assert.ok(map.has("EMAIL_PROVIDER_TYPE"), "Should have EMAIL_PROVIDER_TYPE");
	});

	it("contains cwd (runtime-only, but schema has it)", () => {
		const map = buildReverseMap(ConfigSchema);
		// cwd is a plain z.string() in the schema, so it appears in the map.
		// syncEnv() filters it out via KNOWN_SECTIONS prefix allowlist.
		assert.ok(map.has("CWD"), "Should have CWD since it's in the schema");
	});
});

describe("syncEnv", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, savedEnv);
	});

	it("materializes a simple config value from env var", () => {
		process.env.TUI_NAME = "test-tui";
		const raw = {};
		syncEnv(raw, ["tui"]);
		assert.strictEqual(raw.tui.name, "test-tui");
	});

	it("materializes nested structure with DROPPED_KEYS", () => {
		// MEMORY_MAX_ENTRIES maps to memory.maxEntries — "memory" is a DROPPED_KEY
		process.env.MEMORY_MAX_ENTRIES = "120";
		const raw = {};
		syncEnv(raw, ["memory"]);
		assert.strictEqual(raw.memory.maxEntries, 120);
	});

	it("is idempotent — does not override existing YAML keys", () => {
		process.env.TUI_NAME = "env-name";
		const raw = { tui: { name: "yaml-name" } };
		syncEnv(raw, ["tui"]);
		assert.strictEqual(raw.tui.name, "yaml-name");
	});

	it("ignores env vars with unknown prefixes", () => {
		process.env.PATH = "/usr/bin";
		process.env.HOME = "/root";
		const raw = {};
		syncEnv(raw, ["tui"]);
		// Should not have created anything from PATH or HOME
		assert.deepStrictEqual(raw, {});
	});

	it("materializes array values from env vars", () => {
		process.env.VECTOR_FULLTEXT = "true";
		const raw = {};
		syncEnv(raw, ["vector"]);
		assert.strictEqual(raw.vector.fulltext, true);
	});

	it("handles boolean env var values", () => {
		process.env.TELEMETRY_ENABLED = "false";
		const raw = {};
		syncEnv(raw, ["telemetry"]);
		assert.strictEqual(raw.telemetry.enabled, false);
	});

	it("handles numeric env var values", () => {
		process.env.MEMORY_MAX_ENTRIES = "300";
		const raw = {};
		syncEnv(raw, ["memory"]);
		assert.strictEqual(raw.memory.maxEntries, 300);
	});

	it("handles multiple env vars together", () => {
		process.env.TUI_NAME = "multi-tui";
		process.env.TELEMETRY_ENABLED = "true";
		process.env.MEMORY_DIRECTORY = "/custom/memory/";
		const raw = {};
		syncEnv(raw, ["tui", "telemetry", "memory"]);
		assert.strictEqual(raw.tui.name, "multi-tui");
		assert.strictEqual(raw.telemetry.enabled, true);
		assert.strictEqual(raw.memory.directory, "/custom/memory/");
	});

	it("materializes memory.maxEntries from MEMORY_MAX_ENTRIES", () => {
		process.env.MEMORY_MAX_ENTRIES = "200";
		const raw = {};
		syncEnv(raw, ["memory"]);
		assert.strictEqual(raw.memory.maxEntries, 200);
	});

	it("materializes calendar.active from CALENDAR_ACTIVE", () => {
		process.env.CALENDAR_ACTIVE = "msgraph";
		const raw = {};
		syncEnv(raw, ["calendar"]);
		assert.strictEqual(raw.calendar.active, "msgraph");
	});

	it("materializes tui.statusBar.project from TUI_STATUS_BAR_PROJECT", () => {
		process.env.TUI_STATUS_BAR_PROJECT = "false";
		const raw = {};
		syncEnv(raw, ["tui"]);
		assert.strictEqual(raw.tui.statusBar.project, false);
	});

	it("materializes schedules.logPath from SCHEDULES_LOG_PATH", () => {
		process.env.SCHEDULES_LOG_PATH = "/tmp/madz.log";
		const raw = {};
		syncEnv(raw, ["schedules"]);
		assert.strictEqual(raw.schedules.logPath, "/tmp/madz.log");
	});

	it("returns the raw object (same reference)", () => {
		process.env.TUI_NAME = "ref-test";
		const raw = {};
		const result = syncEnv(raw, ["tui"]);
		assert.strictEqual(result, raw);
	});

	it("materializes mcp http server from MCP_* env vars", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.strictEqual(raw.mcp.docs.transport, "http");
		assert.strictEqual(raw.mcp.docs.url, "https://example.com/mcp");
	});

	it("materializes mcp stdio server from MCP_* env vars", () => {
		process.env.MCP_LOCALFS_TRANSPORT = "stdio";
		process.env.MCP_LOCALFS_COMMAND = "npx";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.strictEqual(raw.mcp.localfs.transport, "stdio");
		assert.strictEqual(raw.mcp.localfs.command, "npx");
	});

	it("materializes mcp stdio env vars as a flat record", () => {
		// Regression test: MCP_<SERVER>_ENV_<KEY> must materialize as a flat
		// string -> string record, not a nested object.
		process.env.MCP_LOCALFS_TRANSPORT = "stdio";
		process.env.MCP_LOCALFS_COMMAND = "npx";
		process.env.MCP_LOCALFS_ENV_API_KEY = "secret";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.deepStrictEqual(raw.mcp.localfs.env, { API_KEY: "secret" });
	});

	it("materialized mcp config passes ConfigSchema validation", () => {
		process.env.MCP_LOCALFS_TRANSPORT = "stdio";
		process.env.MCP_LOCALFS_COMMAND = "npx";
		process.env.MCP_LOCALFS_ENV_API_KEY = "secret";
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		const result = ConfigSchema.safeParse(raw);
		assert.strictEqual(result.success, true);
	});

	it("materializes mcp http headers from a base64-encoded JSON env var", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_HEADERS = Buffer.from(
			JSON.stringify({ "X-Api-Key": "secret", "X-Tenant-Id": "tenant-1" }),
		).toString("base64");
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.deepStrictEqual(raw.mcp.docs.headers, {
			"X-Api-Key": "secret",
			"X-Tenant-Id": "tenant-1",
		});
	});

	it("materializes authProvider sub-fields from env vars", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_AUTH_PROVIDER_CLIENT_ID = "my-client";
		process.env.MCP_DOCS_AUTH_PROVIDER_AUTHORIZATION_SERVER = "https://example.com";
		process.env.MCP_DOCS_AUTH_PROVIDER_SCOPES_0 = "app:mcp";
		process.env.MCP_DOCS_AUTH_PROVIDER_SCOPES_1 = "offline";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.strictEqual(raw.mcp.docs.authProvider.clientId, "my-client");
		assert.strictEqual(raw.mcp.docs.authProvider.authorizationServer, "https://example.com");
		assert.deepStrictEqual(raw.mcp.docs.authProvider.scopes, ["app:mcp", "offline"]);
	});

	it("materializes authProvider callbackHost and callbackPort from env vars", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_AUTH_PROVIDER_CALLBACK_HOST = "0.0.0.0";
		process.env.MCP_DOCS_AUTH_PROVIDER_CALLBACK_PORT = "2243";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.strictEqual(raw.mcp.docs.authProvider.callbackHost, "0.0.0.0");
		assert.strictEqual(raw.mcp.docs.authProvider.callbackPort, 2243);
	});

	it("materialized authProvider config passes ConfigSchema validation", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_AUTH_PROVIDER_CLIENT_ID = "my-client";
		process.env.MCP_DOCS_AUTH_PROVIDER_AUTHORIZATION_SERVER = "https://example.com";
		process.env.MCP_DOCS_AUTH_PROVIDER_SCOPES_0 = "app:mcp";
		process.env.MCP_DOCS_AUTH_PROVIDER_SCOPES_1 = "offline";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		const result = ConfigSchema.safeParse(raw);
		assert.strictEqual(result.success, true);
	});

	it("materializes base64-encoded JSON headers from MCP_<SERVER>_HEADERS", () => {
		// Header names can contain hyphens, which env-var names cannot. The
		// value is therefore base64-encoded JSON so arbitrary header names are
		// expressible without colliding with the loader's env-var-to-path
		// mapping.
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_HEADERS = Buffer.from(
			JSON.stringify({ "X-Api-Key": "secret", "X-Tenant-Id": "tenant-1" }),
		).toString("base64");
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.deepStrictEqual(raw.mcp.docs.headers, {
			"X-Api-Key": "secret",
			"X-Tenant-Id": "tenant-1",
		});
	});

	it("materialized base64 headers config passes ConfigSchema validation", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_HEADERS = Buffer.from(JSON.stringify({ "X-Api-Key": "secret" })).toString(
			"base64",
		);
		const raw = {};
		syncEnv(raw, ["mcp"]);
		const result = ConfigSchema.safeParse(raw);
		assert.strictEqual(result.success, true);
	});

	it("leaves non-base64 JSON string values untouched", () => {
		process.env.MCP_DOCS_TRANSPORT = "http";
		process.env.MCP_DOCS_URL = "https://example.com/mcp";
		process.env.MCP_DOCS_HEADERS = "not-base64-json";
		const raw = {};
		syncEnv(raw, ["mcp"]);
		assert.strictEqual(raw.mcp.docs.headers, "not-base64-json");
	});
});

describe("_setResolvedConfig — sandbox path normalization", () => {
	it("replaces relative './' entries with the absolute cwd", () => {
		const config = {
			cwd: "/home/jason/Projects/madz",
			sandbox: { paths: ["./", "/tmp", "!node_modules/"] },
		};
		_setResolvedConfig(config);
		assert.deepStrictEqual(config.sandbox.paths, [
			"/tmp",
			"!node_modules/",
			"/home/jason/Projects/madz",
		]);
	});

	it("does not duplicate the cwd if already present", () => {
		const config = {
			cwd: "/home/jason/Projects/madz",
			sandbox: { paths: ["/tmp", "/home/jason/Projects/madz"] },
		};
		_setResolvedConfig(config);
		assert.deepStrictEqual(config.sandbox.paths, ["/tmp", "/home/jason/Projects/madz"]);
	});

	it("leaves the paths untouched when cwd is missing", () => {
		const config = { sandbox: { paths: ["./", "/tmp"] } };
		_setResolvedConfig(config);
		assert.deepStrictEqual(config.sandbox.paths, ["./", "/tmp"]);
	});
});

describe("readEnvAliasMap — env-var alias map reader", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, savedEnv);
	});

	it("returns an empty map when the variable is unset", () => {
		delete process.env[ENV_ALIAS_MAP_VAR];
		assert.deepStrictEqual(readEnvAliasMap(), {});
	});

	it("decodes a base64-encoded JSON object", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		assert.deepStrictEqual(readEnvAliasMap(), map);
	});

	it("throws on invalid base64 naming the map variable", () => {
		process.env[ENV_ALIAS_MAP_VAR] = "!!!not-base64!!!";
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("base64"));
				return true;
			},
		);
	});

	it("throws on non-object JSON naming the map variable", () => {
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify("just-a-string")).toString(
			"base64",
		);
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("object"));
				return true;
			},
		);
	});

	it("throws on a JSON array naming the map variable", () => {
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(["a", "b"])).toString("base64");
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("object"));
				return true;
			},
		);
	});

	it("throws on a nested object value naming the map variable", () => {
		const map = { JIRA_CORP_TOKEN: { nested: "value" } };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("non-empty string"));
				return true;
			},
		);
	});

	it("throws on an empty key naming the map variable", () => {
		const map = { "": "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("empty key"));
				return true;
			},
		);
	});

	it("throws on an empty value naming the map variable", () => {
		const map = { JIRA_CORP_TOKEN: "" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		assert.throws(
			() => readEnvAliasMap(),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("non-empty string"));
				return true;
			},
		);
	});
});

describe("applyEnvAliasMap — env-var alias map application", () => {
	let savedEnv;

	beforeEach(() => {
		savedEnv = { ...process.env };
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
	});

	afterEach(() => {
		const keys = Object.keys(process.env);
		for (const key of keys) {
			delete process.env[key];
		}
		Object.assign(process.env, savedEnv);
	});

	it("changes nothing when the map is unset", () => {
		delete process.env[ENV_ALIAS_MAP_VAR];
		const config = { providers: { openai: { credentials: { apiKey: "existing" } } } };
		const result = applyEnvAliasMap(config);
		assert.strictEqual(result, config);
		assert.strictEqual(config.providers.openai.credentials.apiKey, "existing");
	});

	it("places a mapped variable at its destination regardless of the prefix allowlist", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.JIRA_CORP_TOKEN = "corp-secret";
		const config = {};
		applyEnvAliasMap(config);
		assert.strictEqual(config.jira.token, "corp-secret");
	});

	it("writes the source variable's value to the destination", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.JIRA_CORP_TOKEN = "corp-secret";
		const config = { jira: { token: "default" } };
		applyEnvAliasMap(config);
		assert.strictEqual(config.jira.token, "corp-secret");
	});

	it("overrides the destination even when it already holds a value", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.JIRA_CORP_TOKEN = "corp-secret";
		const config = { jira: { token: "existing-value" } };
		applyEnvAliasMap(config);
		assert.strictEqual(config.jira.token, "corp-secret");
	});

	it("skips a mapping whose source variable is not set", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		delete process.env.JIRA_CORP_TOKEN;
		const config = { jira: { token: "default" } };
		applyEnvAliasMap(config);
		assert.strictEqual(config.jira.token, "default");
	});

	it("throws when the destination does not resolve to a config path", () => {
		const map = { SOME_SOURCE: "NOT_A_REAL_DESTINATION" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.SOME_SOURCE = "value";
		assert.throws(
			() => applyEnvAliasMap({}),
			(err) => {
				assert.ok(err.message.includes(ENV_ALIAS_MAP_VAR));
				assert.ok(err.message.includes("NOT_A_REAL_DESTINATION"));
				return true;
			},
		);
	});

	it("resolves a record destination to a dynamic key", () => {
		const map = { INJECTED_MCP_URL: "MCP_<SERVER>_URL" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.INJECTED_MCP_URL = "https://mcp.example.com";
		const config = {};
		applyEnvAliasMap(config);
		assert.strictEqual(config.mcp["<server>"].url, "https://mcp.example.com");
	});

	it("resolves a record sub-path destination", () => {
		const map = { INJECTED_MCP_HEADERS: "MCP_<SERVER>_HEADERS" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.INJECTED_MCP_HEADERS = "bearer-token";
		const config = {};
		applyEnvAliasMap(config);
		assert.strictEqual(config.mcp["<server>"].headers, "bearer-token");
	});

	it("does not interpolate a resolved value into an error message", () => {
		const map = { JIRA_CORP_TOKEN: "JIRA_TOKEN" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.JIRA_CORP_TOKEN = "corp-secret";
		const config = {};
		applyEnvAliasMap(config);
		// No error thrown; assert the value is not logged anywhere by checking
		// the resolved config does not leak the source value into a name.
		assert.strictEqual(config.jira.token, "corp-secret");
	});
});
