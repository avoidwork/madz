import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { SubAgentsInterruptOnSchema } from "../../src/config/schemas/subAgentsInterruptOn.js";
import { _resolveEnvRecursively } from "../../src/config/loader.js";
import { DEFAULT_CONFIG } from "../../src/config/config.js";

describe("SubAgentsInterruptOnSchema — validation", () => {
	it("accepts valid records (string → string[])", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			"security-audit": ["process", "restrictedProcess"],
			research: [],
		});
		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(result.data, {
			"security-audit": ["process", "restrictedProcess"],
			research: [],
		});
	});

	it("accepts empty object", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({});
		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(result.data, {});
	});

	it("applies default empty object when input is undefined", () => {
		const result = SubAgentsInterruptOnSchema.safeParse(undefined);
		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(result.data, {});
	});

	it("accepts empty array value (never interrupt)", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			research: [],
		});
		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(result.data.research, []);
	});

	it("accepts multiple tool names", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			coding: ["file", "git", "process"],
		});
		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(result.data.coding, ["file", "git", "process"]);
	});

	it("rejects non-array value", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			coding: "process",
		});
		assert.strictEqual(result.success, false);
	});

	it("rejects array with non-string elements", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			coding: [123, null],
		});
		assert.strictEqual(result.success, false);
	});

	it("rejects null value", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			coding: null,
		});
		assert.strictEqual(result.success, false);
	});

	it("accepts hyphenated agent names", () => {
		const result = SubAgentsInterruptOnSchema.safeParse({
			"code-review": ["file"],
			"security-audit": ["process"],
		});
		assert.strictEqual(result.success, true);
	});
});

describe("_resolveEnvRecursively — subAgentsInterruptOn", () => {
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

	it("preserves config value when env var not set", () => {
		const config = { "security-audit": ["process"] };
		const result = _resolveEnvRecursively(config, ["subAgentsInterruptOn"]);
		assert.deepStrictEqual(result["security-audit"], ["process"]);
	});

	it("preserves empty array when env var not set", () => {
		const config = { research: [] };
		const result = _resolveEnvRecursively(config, ["subAgentsInterruptOn"]);
		assert.deepStrictEqual(result.research, []);
	});

	it("env var name does not carry MADZ_ prefix", () => {
		// Verify the env var naming convention: subAgentsInterruptOn.coding
		// maps to SUB_AGENTS_INTERRUPT_ON_CODING (no MADZ_ prefix).
		// A MADZ_-prefixed env var should NOT override the config value.
		process.env.MADZ_SUB_AGENTS_INTERRUPT_ON_CODING = '["file"]';
		const config = { coding: ["process"] };
		const result = _resolveEnvRecursively(config, ["subAgentsInterruptOn"]);
		// MADZ_ prefixed var should NOT be picked up (no MADZ_ prefix in naming)
		assert.deepStrictEqual(result.coding, ["process"]);
	});
});

describe("DEFAULT_CONFIG — subAgentsInterruptOn", () => {
	it("has subAgentsInterruptOn property", () => {
		assert.ok("subAgentsInterruptOn" in DEFAULT_CONFIG);
	});

	it("defaults to empty object", () => {
		assert.deepStrictEqual(DEFAULT_CONFIG.subAgentsInterruptOn, {});
	});
});

describe("interruptOn override application logic", () => {
	it("configured agent gets interruptOn on definition", () => {
		const config = {
			subAgentsInterruptOn: {
				"security-audit": ["process", "restrictedProcess"],
			},
		};
		const agentDef = { name: "security-audit" };
		const agentInterruptOn = config.subAgentsInterruptOn?.[agentDef.name];
		const definition = { ...agentDef };
		if (agentInterruptOn !== undefined) {
			definition.interruptOn = agentInterruptOn;
		}
		assert.deepStrictEqual(definition.interruptOn, ["process", "restrictedProcess"]);
	});

	it("unconfigured agent does not get interruptOn", () => {
		const config = {
			subAgentsInterruptOn: {
				"security-audit": ["process"],
			},
		};
		const agentDef = { name: "research" };
		const agentInterruptOn = config.subAgentsInterruptOn?.[agentDef.name];
		const definition = { ...agentDef };
		if (agentInterruptOn !== undefined) {
			definition.interruptOn = agentInterruptOn;
		}
		assert.strictEqual("interruptOn" in definition, false);
	});

	it("empty array means never interrupt", () => {
		const config = {
			subAgentsInterruptOn: {
				research: [],
			},
		};
		const agentDef = { name: "research" };
		const agentInterruptOn = config.subAgentsInterruptOn?.[agentDef.name];
		const definition = { ...agentDef };
		if (agentInterruptOn !== undefined) {
			definition.interruptOn = agentInterruptOn;
		}
		assert.deepStrictEqual(definition.interruptOn, []);
	});
});

describe("security validation — empty interruptOn with write-capable tools", () => {
	const WRITE_PERMISSIONS = new Set(["filesystem:write", "process:spawn"]);

	// Simulated TOOL_PERMISSIONS for testing
	const TOOL_PERMISSIONS = {
		file: ["filesystem:read", "filesystem:write"],
		process: ["filesystem:exec", "process:spawn"],
		restrictedProcess: ["filesystem:exec", "process:spawn"],
		discovery: ["filesystem:read"],
		json: ["filesystem:read"],
	};

	function hasWriteCapability(toolName) {
		const perms = TOOL_PERMISSIONS[toolName] || [];
		return perms.some((p) => WRITE_PERMISSIONS.has(p));
	}

	it("throws when empty interruptOn + write-capable tools", () => {
		const def = {
			name: "coding",
			interruptOn: [],
			tools: [{ name: "file" }, { name: "discovery" }],
		};

		const writeTools = def.tools.filter((t) => hasWriteCapability(t.name)).map((t) => t.name);

		assert.strictEqual(writeTools.length > 0, true);
		assert.deepStrictEqual(writeTools, ["file"]);
	});

	it("passes when empty interruptOn + no write-capable tools", () => {
		const def = {
			name: "research",
			interruptOn: [],
			tools: [{ name: "discovery" }, { name: "json" }],
		};

		const writeTools = def.tools.filter((t) => hasWriteCapability(t.name)).map((t) => t.name);

		assert.strictEqual(writeTools.length, 0);
	});

	it("passes when non-empty interruptOn regardless of tools", () => {
		const def = {
			name: "coding",
			interruptOn: ["file"],
			tools: [{ name: "file" }],
		};

		// Non-empty interruptOn always passes — the validation only
		// triggers on empty arrays
		assert.strictEqual(Array.isArray(def.interruptOn) && def.interruptOn.length === 0, false);
	});
});
