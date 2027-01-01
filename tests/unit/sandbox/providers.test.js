import { describe, it } from "node:test";
import assert from "node:assert";
import {
	SandboxProviderRegistry,
	SandboxProviderError,
} from "../../../src/sandbox/providers/index.js";
import { createLocalProvider } from "../../../src/sandbox/providers/local.js";

// A valid mock provider for testing the registry.
function mockProvider() {
	return {
		async exec() {
			return { stdout: "", stderr: "", exitCode: 0 };
		},
		async read() {
			return "";
		},
		async write() {},
		async destroy() {},
	};
}

describe("SandboxProviderRegistry", () => {
	it("registers a valid provider", () => {
		const reg = new SandboxProviderRegistry();
		reg.register("test", mockProvider());
		assert.strictEqual(reg.has("test"), true);
		assert.ok(reg.get("test"));
	});

	it("rejects duplicate registration", () => {
		const reg = new SandboxProviderRegistry();
		reg.register("dup", mockProvider());
		assert.throws(() => reg.register("dup", mockProvider()), SandboxProviderError);
	});

	it("rejects a provider missing exec", () => {
		const reg = new SandboxProviderRegistry();
		const bad = { read: async () => {}, write: async () => {}, destroy: async () => {} };
		assert.throws(() => reg.register("bad", bad), { code: "EPROVIDER" });
	});

	it("rejects a provider missing destroy", () => {
		const reg = new SandboxProviderRegistry();
		const bad = { exec: async () => {}, read: async () => {}, write: async () => {} };
		assert.throws(() => reg.register("bad", bad), { code: "EPROVIDER" });
	});

	it("rejects a null provider", () => {
		const reg = new SandboxProviderRegistry();
		assert.throws(() => reg.register("null", null), SandboxProviderError);
	});

	it("get returns null for unknown provider", () => {
		const reg = new SandboxProviderRegistry();
		assert.strictEqual(reg.get("nonexistent"), null);
	});

	it("resolveDefault returns the provider for a known name", () => {
		const reg = new SandboxProviderRegistry();
		const p = mockProvider();
		reg.register("local", p);
		assert.strictEqual(reg.resolveDefault("local"), p);
	});

	it("resolveDefault throws for an unknown name", () => {
		const reg = new SandboxProviderRegistry();
		assert.throws(() => reg.resolveDefault("e2b"), { code: "EPROVIDER" });
	});
});

describe("createLocalProvider", () => {
	it("returns an object implementing the four-method interface", () => {
		const provider = createLocalProvider();
		assert.strictEqual(typeof provider.exec, "function");
		assert.strictEqual(typeof provider.read, "function");
		assert.strictEqual(typeof provider.write, "function");
		assert.strictEqual(typeof provider.destroy, "function");
	});

	it("passes registry validation", () => {
		const reg = new SandboxProviderRegistry();
		assert.doesNotThrow(() => reg.register("local", createLocalProvider()));
	});

	it("exec runs a simple command", async () => {
		const provider = createLocalProvider();
		const result = await provider.exec("echo hello");
		assert.strictEqual(result.stdout.trim(), "hello");
		assert.strictEqual(result.exitCode, 0);
	});

	it("destroy is a no-op", async () => {
		const provider = createLocalProvider();
		await provider.destroy(); // should not throw
	});
});
