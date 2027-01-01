import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { JsonFileStore, resolveNamespace, createStore } from "../../../src/agent/storeFactory.js";

describe("storeFactory", () => {
	let tmpDir;

	beforeEach(() => {
		tmpDir = join(tmpdir(), `madz-store-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tmpDir, { recursive: true });
	});

	afterEach(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	describe("JsonFileStore", () => {
		it("creates store file on first write", async () => {
			const storePath = join(tmpDir, "store.json");
			const store = new JsonFileStore(storePath);
			assert.equal(existsSync(storePath), false);
			await store.put(["ns"], "key1", { data: "hello" });
			assert.equal(existsSync(storePath), true);
		});

		it("persists and reloads data", async () => {
			const storePath = join(tmpDir, "store.json");
			const store = new JsonFileStore(storePath);
			await store.put(["ns"], "key1", { data: "hello" });
			await store.put(["ns"], "key2", { data: "world" });

			// Reload from disk
			const store2 = new JsonFileStore(storePath);
			const val = await store2.get(["ns"], "key1");
			assert.deepEqual(val, { data: "hello" });
			const val2 = await store2.get(["ns"], "key2");
			assert.deepEqual(val2, { data: "world" });
		});

		it("returns null for missing keys", async () => {
			const store = new JsonFileStore(join(tmpDir, "store.json"));
			const val = await store.get(["ns"], "nonexistent");
			assert.equal(val, null);
		});

		it("updates existing keys", async () => {
			const store = new JsonFileStore(join(tmpDir, "store.json"));
			await store.put(["ns"], "key1", "old");
			await store.put(["ns"], "key1", "new");
			const val = await store.get(["ns"], "key1");
			assert.equal(val, "new");
		});

		it("deletes keys", async () => {
			const store = new JsonFileStore(join(tmpDir, "store.json"));
			await store.put(["ns"], "key1", "value");
			await store.delete(["ns"], "key1");
			const val = await store.get(["ns"], "key1");
			assert.equal(val, null);
		});

		it("searches by namespace prefix", async () => {
			const store = new JsonFileStore(join(tmpDir, "store.json"));
			await store.put(["a", "b"], "k1", "v1");
			await store.put(["a", "b"], "k2", "v2");
			await store.put(["a", "c"], "k3", "v3");
			const results = await store.search(["a"], { limit: 10 });
			assert.equal(results.length, 3);
		});

		it("throws on corrupt store file", () => {
			const storePath = join(tmpDir, "corrupt.json");
			writeFileSync(storePath, "not valid json{{{", "utf-8");
			assert.throws(() => new JsonFileStore(storePath), /corrupt/);
		});

		it("throws on invalid structure", () => {
			const storePath = join(tmpDir, "array.json");
			writeFileSync(storePath, "[1,2,3]", "utf-8");
			assert.throws(() => new JsonFileStore(storePath), /invalid structure/);
		});

		it("handles empty store file gracefully", () => {
			const storePath = join(tmpDir, "empty.json");
			writeFileSync(storePath, "", "utf-8");
			const store = new JsonFileStore(storePath);
			// Should not throw
			assert.ok(store);
		});
	});

	describe("resolveNamespace", () => {
		it("returns thread namespace with threadId", () => {
			const ns = resolveNamespace("thread", { threadId: "abc123" });
			assert.deepEqual(ns, ["madz", "thread", "abc123"]);
		});

		it("returns assistant namespace with assistantId", () => {
			const ns = resolveNamespace("assistant", { assistantId: "bot1" });
			assert.deepEqual(ns, ["madz", "assistant", "bot1"]);
		});

		it("returns static namespace", () => {
			const ns = resolveNamespace("static", {});
			assert.deepEqual(ns, ["madz", "static"]);
		});

		it("falls back to default for unknown strategy", () => {
			const ns = resolveNamespace("unknown", { threadId: "x" });
			assert.deepEqual(ns, ["madz", "thread", "x"]);
		});
	});

	describe("createStore", () => {
		it("returns InMemoryStore when disabled", () => {
			const config = { appPath: tmpDir, agent: { memory: { enabled: false } } };
			const result = createStore(config);
			assert.equal(result.persistent, false);
			assert.equal(result.store.constructor.name, "InMemoryStore");
		});

		it("returns InMemoryStore when config section absent", () => {
			const config = { appPath: tmpDir };
			const result = createStore(config);
			assert.equal(result.persistent, false);
		});

		it("returns JsonFileStore when enabled", () => {
			const config = {
				appPath: tmpDir,
				agent: { memory: { enabled: true, storePath: "store/test.json" } },
			};
			const result = createStore(config);
			assert.equal(result.persistent, true);
			assert.equal(result.store.constructor.name, "JsonFileStore");
		});

		it("falls back to InMemoryStore on corrupt store file", () => {
			const storePath = join(tmpDir, "corrupt.json");
			writeFileSync(storePath, "{{{invalid", "utf-8");
			const config = {
				appPath: tmpDir,
				agent: { memory: { enabled: true, storePath: "corrupt.json" } },
			};
			const result = createStore(config);
			assert.equal(result.persistent, false);
			assert.equal(result.store.constructor.name, "InMemoryStore");
		});
	});
});
