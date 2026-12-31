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
