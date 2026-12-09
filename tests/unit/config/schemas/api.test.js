import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ApiCredentialSchema } from "../../../../src/config/schemas/api.js";
import { _setRteLateInjection } from "../../../../src/config/rte.js";
import { ENV_ALIAS_MAP_VAR } from "../../../../src/config/loader.js";

describe("ApiCredentialSchema RTE late injection gating", () => {
	beforeEach(() => {
		delete process.env.RTE_LATE_INJECTION;
		delete process.env[ENV_ALIAS_MAP_VAR];
		_setRteLateInjection(false);
	});

	afterEach(() => {
		delete process.env.RTE_LATE_INJECTION;
		delete process.env[ENV_ALIAS_MAP_VAR];
		_setRteLateInjection(false);
	});

	it("rejects a bearer credential without tokenEnv when the flag is unset", () => {
		const result = ApiCredentialSchema.safeParse({ type: "bearer" });
		assert.strictEqual(result.success, false);
		assert.match(result.error.issues[0].message, /tokenEnv is required/);
	});

	it("accepts a bearer credential without tokenEnv when the flag is set in config.yaml", async () => {
		// The resolved config carries the flag — not the env var. This mirrors
		// `rteLateInjection: true` in config.yaml with no RTE_LATE_INJECTION
		// env var: loader.js publishes the resolved value before validation.
		const loader = await import("../../../../src/config/loader.js");
		loader._resetConfigCache();
		_setRteLateInjection(true);
		const result = ApiCredentialSchema.safeParse({ type: "bearer" });
		assert.strictEqual(result.success, true);
	});

	it("accepts a bearer credential without tokenEnv when the flag is set via the alias map", async () => {
		// The flag is supplied only via MADZ_ENV_ALIAS_MAP: a mapped source
		// variable resolving onto RTE_LATE_INJECTION. loadConfig publishes the
		// resolved value before validation, so the gate sees it.
		const loader = await import("../../../../src/config/loader.js");
		loader._resetConfigCache();
		const map = { RTE_INJECTED: "RTE_LATE_INJECTION" };
		process.env[ENV_ALIAS_MAP_VAR] = Buffer.from(JSON.stringify(map)).toString("base64");
		process.env.RTE_INJECTED = "true";
		try {
			const config = loader.loadConfig();
			assert.strictEqual(config.rteLateInjection, true);
			const result = ApiCredentialSchema.safeParse({ type: "bearer" });
			assert.strictEqual(result.success, true);
		} finally {
			delete process.env.RTE_INJECTED;
			loader._resetConfigCache();
		}
	});
});
