import { describe, it } from "node:test";
import assert from "node:assert";
import { resolveUserPermissions } from "../../../src/agentProtocol/permissions.js";

describe("agentProtocol/permissions", () => {
	const defaults = { maxReadSize: 50, allowNetwork: false };
	const perUser = {
		alice: { maxReadSize: 500 },
		carol: { allowNetwork: true, maxReadSize: 100 },
	};

	it("lets the override win over defaults", () => {
		const resolved = resolveUserPermissions(defaults, perUser, "alice");
		assert.deepStrictEqual(resolved, { maxReadSize: 500, allowNetwork: false });
	});

	it("fills gaps from defaults", () => {
		const resolved = resolveUserPermissions(defaults, perUser, "carol");
		assert.deepStrictEqual(resolved, { maxReadSize: 100, allowNetwork: true });
	});

	it("returns defaults for a user without an override", () => {
		const resolved = resolveUserPermissions(defaults, perUser, "bob");
		assert.deepStrictEqual(resolved, defaults);
	});

	it("returns defaults for a null user id", () => {
		const resolved = resolveUserPermissions(defaults, perUser, null);
		assert.deepStrictEqual(resolved, defaults);
	});

	it("does not mutate the defaults profile", () => {
		resolveUserPermissions(defaults, perUser, "alice");
		assert.deepStrictEqual(defaults, { maxReadSize: 50, allowNetwork: false });
	});

	it("ignores prototype-pollution keys in overrides", () => {
		const malicious = JSON.parse(
			'{"__proto__": {"polluted": true}, "constructor": "bad", "ok": 1}',
		);
		const resolved = resolveUserPermissions(defaults, { eve: malicious }, "eve");
		assert.strictEqual(resolved.ok, 1);
		assert.strictEqual({}.polluted, undefined);
		assert.strictEqual(Object.prototype.polluted, undefined);
	});

	it("returns defaults when the override is not an object", () => {
		const resolved = resolveUserPermissions(defaults, { frank: "not-an-object" }, "frank");
		assert.deepStrictEqual(resolved, defaults);
	});
});
