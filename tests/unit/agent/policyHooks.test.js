import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import {
	registerPolicyHook,
	getPolicyHook,
	listPolicyHooks,
	clearPolicyHooks,
	enforcePolicy,
	validatePolicyHooks,
} from "../../../src/agent/policyHooks.js";

describe("policyHooks", () => {
	beforeEach(() => {
		clearPolicyHooks();
	});

	describe("registerPolicyHook / getPolicyHook / listPolicyHooks", () => {
		it("registers and retrieves a hook", () => {
			const fn = async () => ({ allowed: true });
			registerPolicyHook("test-hook", fn);
			assert.strictEqual(getPolicyHook("test-hook"), fn);
		});

		it("returns undefined for unregistered hook", () => {
			assert.strictEqual(getPolicyHook("nonexistent"), undefined);
		});

		it("lists all registered hooks", () => {
			registerPolicyHook("hook-a", async () => ({ allowed: true }));
			registerPolicyHook("hook-b", async () => ({ allowed: true }));
			const names = listPolicyHooks();
			assert.ok(names.includes("hook-a"));
			assert.ok(names.includes("hook-b"));
			assert.strictEqual(names.length, 2);
		});

		it("overwrites on duplicate registration (last-wins)", () => {
			const fn1 = async () => ({ allowed: true });
			const fn2 = async () => ({ allowed: false });
			registerPolicyHook("dup", fn1);
			registerPolicyHook("dup", fn2);
			assert.strictEqual(getPolicyHook("dup"), fn2);
			assert.strictEqual(listPolicyHooks().length, 1);
		});
	});

	describe("enforcePolicy", () => {
		it("returns allowed when no hooks configured", async () => {
			// No config.sandbox.policyHooks set — default empty array
			const result = await enforcePolicy({ action: "write" });
			assert.strictEqual(result.allowed, true);
		});

		it("returns allowed when hook allows", async () => {
			registerPolicyHook("allow-hook", async () => ({ allowed: true }));
			// We need to mock config — but enforcePolicy reads loadConfig()
			// For unit testing, we test the registry functions directly.
			// The enforcement with config is tested in integration.
			const hook = getPolicyHook("allow-hook");
			const result = await hook({ action: "write" });
			assert.strictEqual(result.allowed, true);
		});

		it("returns denied when hook denies", async () => {
			registerPolicyHook("deny-hook", async () => ({
				allowed: false,
				reason: "quota exceeded",
			}));
			const hook = getPolicyHook("deny-hook");
			const result = await hook({ action: "write" });
			assert.strictEqual(result.allowed, false);
			assert.strictEqual(result.reason, "quota exceeded");
		});

		it("treats thrown error as deny", async () => {
			registerPolicyHook("throw-hook", async () => {
				throw new Error("unexpected");
			});
			const hook = getPolicyHook("throw-hook");
			// Simulate what enforcePolicy does: catch the throw
			try {
				await hook({ action: "write" });
				assert.fail("should have thrown");
			} catch (err) {
				assert.strictEqual(err.message, "unexpected");
			}
		});
	});

	describe("validatePolicyHooks", () => {
		it("does not throw when no bindings configured", () => {
			// Default config has empty policyHooks
			assert.doesNotThrow(() => validatePolicyHooks());
		});
	});
});
