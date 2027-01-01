import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createRegistry,
	BackendRegistryError,
	BackendProtocolSchema,
} from "../../../src/agent/backendRegistry.js";

// A valid mock backend factory.
function validFactory(config) {
	return { name: "test-backend", type: "test", create: () => ({}) };
}

describe("BackendProtocolSchema", () => {
	it("accepts a conforming object", () => {
		const result = BackendProtocolSchema.safeParse({
			name: "x",
			type: "y",
			create: () => {},
		});
		assert.strictEqual(result.success, true);
	});

	it("rejects a missing name", () => {
		const result = BackendProtocolSchema.safeParse({
			type: "y",
			create: () => {},
		});
		assert.strictEqual(result.success, false);
	});

	it("rejects a missing create function", () => {
		const result = BackendProtocolSchema.safeParse({
			name: "x",
			type: "y",
		});
		assert.strictEqual(result.success, false);
	});
});

describe("createRegistry", () => {
	it("registers a valid backend", () => {
		const reg = createRegistry();
		reg.register("my-backend", validFactory);
		assert.strictEqual(reg.has("my-backend"), true);
		assert.strictEqual(reg.get("my-backend"), validFactory);
	});

	it("rejects duplicate registration", () => {
		const reg = createRegistry();
		reg.register("dup", validFactory);
		assert.throws(() => reg.register("dup", validFactory), BackendRegistryError);
	});

	it("rejects invalid name with path traversal", () => {
		const reg = createRegistry();
		assert.throws(
			() => reg.register("../../evil", validFactory),
			{ code: "EBACKENDREG" },
		);
	});

	it("rejects invalid name with slashes", () => {
		const reg = createRegistry();
		assert.throws(() => reg.register("a/b", validFactory), BackendRegistryError);
	});

	it("rejects non-function factory", () => {
		const reg = createRegistry();
		assert.throws(() => reg.register("x", "not a function"), BackendRegistryError);
	});

	it("get returns null for unknown", () => {
		const reg = createRegistry();
		assert.strictEqual(reg.get("nonexistent"), null);
	});

	it("has returns false for unknown", () => {
		const reg = createRegistry();
		assert.strictEqual(reg.has("nonexistent"), false);
	});

	it("resolve calls factory with config", () => {
		const reg = createRegistry();
		const config = { key: "value" };
		reg.register("resolvable", validFactory);
		const instance = reg.resolve("resolvable", config);
		assert.strictEqual(instance.name, "test-backend");
		assert.strictEqual(instance.type, "test");
	});

	it("resolve throws for unknown backend", () => {
		const reg = createRegistry();
		assert.throws(() => reg.resolve("unknown", {}), { code: "EBACKENDREG" });
	});

	it("resolve propagates factory errors", () => {
		const reg = createRegistry();
		reg.register("throwing", () => {
			throw new Error("factory boom");
		});
		assert.throws(() => reg.resolve("throwing", {}), {
			code: "EBACKENDREG",
			message: /factory boom/,
		});
	});

	it("resolve rejects non-conforming return", () => {
		const reg = createRegistry();
		reg.register("bad-return", () => ({ name: "x" })); // missing type and create
		assert.throws(() => reg.resolve("bad-return", {}), {
			code: "EBACKENDREG",
			message: /does not conform/,
		});
	});

	it("accepts names with hyphens and underscores", () => {
		const reg = createRegistry();
		reg.register("my-backend_v2", validFactory);
		assert.strictEqual(reg.has("my-backend_v2"), true);
	});
});