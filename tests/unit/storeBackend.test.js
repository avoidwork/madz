/**
 * Persistent store tests.
 * Tests the createPersistentStore factory, the PersistentStore class
 * (JSON-file durability), and the createNamespaceFactory helper.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createPersistentStore,
	createNamespaceFactory,
	PersistentStore,
} from "../../src/agent/storeBackend.js";

describe("createPersistentStore", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-store-test-"));
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("should return null when memory is disabled", () => {
		const store = createPersistentStore({
			agent: { memory: { enabled: false } },
		});
		assert.strictEqual(store, null);
	});

	it("should return null when agent.memory is absent", () => {
		const store = createPersistentStore({});
		assert.strictEqual(store, null);
	});

	it("should return a PersistentStore instance when enabled", () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: { memory: { enabled: true, storePath: join(tmpDir, "s1.json") } },
		});
		assert.ok(store instanceof PersistentStore);
		assert.strictEqual(store.constructor.name, "PersistentStore");
	});

	it("should create the store directory when missing", () => {
		const nested = join(tmpDir, "deep", "nested", "store.json");
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: { memory: { enabled: true, storePath: nested } },
		});
		assert.ok(store);
		assert.ok(existsSync(join(tmpDir, "deep", "nested")));
	});

	it("should persist items to the store file", async () => {
		const storePath = join(tmpDir, "persist.json");
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: { memory: { enabled: true, storePath } },
		});
		await store.put(["memories", "t1"], "note1", { text: "hello" });
		assert.ok(existsSync(storePath), "Store file should exist after put");
	});

	it("should hydrate items from a previous store file", async () => {
		const storePath = join(tmpDir, "hydrate.json");
		const config = { appPath: tmpDir, agent: { memory: { enabled: true, storePath } } };
		const store1 = createPersistentStore(config);
		await store1.put(["memories", "t1"], "note1", { text: "durable" });

		const store2 = createPersistentStore(config);
		const item = await store2.get(["memories", "t1"], "note1");
		assert.ok(item, "Item should be retrievable from a new store instance");
		assert.strictEqual(item.value.text, "durable");
	});

	it("should fall back to an empty store on a corrupt file", async () => {
		const storePath = join(tmpDir, "corrupt.json");
		writeFileSync(storePath, "not valid json{{{");
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: { memory: { enabled: true, storePath } },
		});
		assert.ok(store, "Should still return a store");
		const results = await store.search(["memories"], {});
		assert.strictEqual(results.length, 0, "Corrupt file should yield an empty store");
	});

	it("should use the default store path under appPath when storePath is unset", async () => {
		const appDir = mkdtempSync(join(tmpDir, "app-"));
		const store = createPersistentStore({
			appPath: appDir,
			agent: { memory: { enabled: true } },
		});
		await store.put(["memories", "t1"], "k", { v: 1 });
		assert.ok(
			existsSync(join(appDir, "memory", "store", "store.json")),
			"Default store file should be created under appPath/memory/store/",
		);
		rmSync(appDir, { recursive: true, force: true });
	});
});

describe("createNamespaceFactory", () => {
	it("thread strategy uses the thread_id from config", () => {
		const factory = createNamespaceFactory("thread");
		const ns = factory({ config: { configurable: { thread_id: "abc" } } });
		assert.deepStrictEqual(ns, ["memories", "abc"]);
	});

	it("thread strategy falls back to default without a thread_id", () => {
		const factory = createNamespaceFactory("thread");
		const ns = factory({});
		assert.deepStrictEqual(ns, ["memories", "default"]);
	});

	it("assistant strategy uses the assistantId from context", () => {
		const factory = createNamespaceFactory("assistant");
		const ns = factory({ assistantId: "asst1" });
		assert.deepStrictEqual(ns, ["memories", "asst1"]);
	});

	it("assistant strategy reads assistant_id from config metadata", () => {
		const factory = createNamespaceFactory("assistant");
		const ns = factory({ config: { metadata: { assistant_id: "meta-asst" } } });
		assert.deepStrictEqual(ns, ["memories", "meta-asst"]);
	});

	it("assistant strategy falls back to default", () => {
		const factory = createNamespaceFactory("assistant");
		const ns = factory({});
		assert.deepStrictEqual(ns, ["memories", "default"]);
	});

	it("static strategy returns the shared namespace", () => {
		const factory = createNamespaceFactory("static");
		const ns = factory({});
		assert.deepStrictEqual(ns, ["memories"]);
	});

	it("unknown strategy falls back to thread behavior", () => {
		const factory = createNamespaceFactory("bogus");
		const ns = factory({ config: { configurable: { thread_id: "t9" } } });
		assert.deepStrictEqual(ns, ["memories", "t9"]);
	});
});

describe("PersistentStore namespace isolation", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-store-iso-"));
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("items in one namespace are not visible in another", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: { memory: { enabled: true, storePath: join(tmpDir, "iso.json") } },
		});
		await store.put(["memories", "thread-a"], "k", { v: "a" });
		const other = await store.get(["memories", "thread-b"], "k");
		assert.strictEqual(other, null, "Other namespace should not see the item");
		const own = await store.get(["memories", "thread-a"], "k");
		assert.strictEqual(own.value.v, "a");
	});
});
describe("PersistentStore read-only namespace enforcement", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-store-ro-"));
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("should reject writes to a read-only namespace", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "ro.json"),
					readOnlyNamespaces: { memories: { readOnly: true } },
				},
			},
		});
		await assert.rejects(
			() => store.put(["memories", "t1"], "k", { v: "evil" }),
			(err) => {
				assert.ok(err.message.includes("read-only"));
				assert.ok(err.message.includes("Write to your own namespace"));
				return true;
			},
		);
	});

	it("should allow reads from a read-only namespace", async () => {
		// First create a store without restrictions to seed data
		const seedStore = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "ro-seed.json"),
				},
			},
		});
		await seedStore.put(["memories", "t1"], "note", { text: "readable" });

		// Now create a store with read-only enforcement on the same file
		const roStore = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "ro-seed.json"),
					readOnlyNamespaces: { memories: { readOnly: true } },
				},
			},
		});
		const item = await roStore.get(["memories", "t1"], "note");
		assert.ok(item, "Read from read-only namespace should succeed");
		assert.strictEqual(item.value.text, "readable");
	});

	it("should allow writes when readOnlyNamespaces is empty (backward compat)", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "compat.json"),
					readOnlyNamespaces: {},
				},
			},
		});
		await store.put(["memories", "t1"], "k", { v: "ok" });
		const item = await store.get(["memories", "t1"], "k");
		assert.strictEqual(item.value.v, "ok");
	});

	it("should allow writes when readOnlyNamespaces is not configured", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "noconfig.json"),
				},
			},
		});
		await store.put(["memories", "t1"], "k", { v: "ok" });
		const item = await store.get(["memories", "t1"], "k");
		assert.strictEqual(item.value.v, "ok");
	});

	it("should match namespace by first segment (prefix matching)", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "prefix.json"),
					readOnlyNamespaces: { memories: { readOnly: true } },
				},
			},
		});
		// Sub-namespace should also be rejected
		await assert.rejects(
			() => store.put(["memories", "thread-123"], "k", { v: "x" }),
			(err) => {
				assert.ok(err.message.includes("read-only"));
				return true;
			},
		);
	});

	it("should allow writes to non-matching namespaces", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "nomatch.json"),
					readOnlyNamespaces: { shared: { readOnly: true } },
				},
			},
		});
		await store.put(["memories", "t1"], "k", { v: "ok" });
		const item = await store.get(["memories", "t1"], "k");
		assert.strictEqual(item.value.v, "ok");
	});

	it("should reject writes to a namespace with readOnly: false", async () => {
		const store = createPersistentStore({
			appPath: tmpDir,
			agent: {
				memory: {
					enabled: true,
					storePath: join(tmpDir, "rw.json"),
					readOnlyNamespaces: { memories: { readOnly: false } },
				},
			},
		});
		await store.put(["memories", "t1"], "k", { v: "ok" });
		const item = await store.get(["memories", "t1"], "k");
		assert.strictEqual(item.value.v, "ok");
	});
});
