import { describe, it } from "node:test";
import assert from "node:assert";
import { createThreadRegistry, createStore } from "../../../src/agentProtocol/threads.js";

describe("agentProtocol/threads", () => {
	describe("createThreadRegistry", () => {
		it("creates a thread with generated id", () => {
			const registry = createThreadRegistry();
			const thread = registry.create();
			assert.ok(thread.thread_id);
			assert.strictEqual(thread.status, "idle");
			assert.deepStrictEqual(thread.metadata, {});
			assert.ok(thread.created_at);
		});

		it("creates a thread with metadata", () => {
			const registry = createThreadRegistry();
			const thread = registry.create({ tag: "test" });
			assert.deepStrictEqual(thread.metadata, { tag: "test" });
		});

		it("creates an ownerless thread by default", () => {
			const registry = createThreadRegistry();
			const thread = registry.create();
			assert.strictEqual(thread.owner, null);
		});

		it("stores the owner when provided", () => {
			const registry = createThreadRegistry();
			const thread = registry.create({}, "alice");
			assert.strictEqual(thread.owner, "alice");
			assert.strictEqual(registry.get(thread.thread_id).owner, "alice");
		});

		it("exposes owner in list results", () => {
			const registry = createThreadRegistry();
			registry.create({}, "bob");
			const [thread] = registry.list();
			assert.strictEqual(thread.owner, "bob");
		});

		it("gets a thread by id", () => {
			const registry = createThreadRegistry();
			const created = registry.create();
			const fetched = registry.get(created.thread_id);
			assert.strictEqual(fetched.thread_id, created.thread_id);
		});

		it("returns undefined for unknown thread", () => {
			const registry = createThreadRegistry();
			const result = registry.get("nonexistent");
			assert.strictEqual(result, undefined);
		});

		it("patches thread metadata", () => {
			const registry = createThreadRegistry();
			const created = registry.create({ a: 1 });
			const patched = registry.patch(created.thread_id, { metadata: { b: 2 } });
			assert.deepStrictEqual(patched.metadata, { a: 1, b: 2 });
		});

		it("patches thread status", () => {
			const registry = createThreadRegistry();
			const created = registry.create();
			const patched = registry.patch(created.thread_id, { status: "busy" });
			assert.strictEqual(patched.status, "busy");
		});

		it("returns undefined when patching unknown thread", () => {
			const registry = createThreadRegistry();
			const result = registry.patch("nonexistent", { status: "busy" });
			assert.strictEqual(result, undefined);
		});

		it("removes a thread", () => {
			const registry = createThreadRegistry();
			const created = registry.create();
			assert.strictEqual(registry.remove(created.thread_id), true);
			assert.strictEqual(registry.get(created.thread_id), undefined);
		});

		it("returns false when removing unknown thread", () => {
			const registry = createThreadRegistry();
			assert.strictEqual(registry.remove("nonexistent"), false);
		});

		it("lists all threads", () => {
			const registry = createThreadRegistry();
			registry.create();
			registry.create();
			const all = registry.list();
			assert.strictEqual(all.length, 2);
		});
	});

	describe("createStore", () => {
		it("puts and retrieves an item", () => {
			const store = createStore();
			const item = store.put(["ns1"], "key1", { data: "value" });
			assert.strictEqual(item.key, "key1");
			assert.deepStrictEqual(item.value, { data: "value" });
		});

		it("upserts an existing item", () => {
			const store = createStore();
			store.put(["ns1"], "key1", "first");
			const updated = store.put(["ns1"], "key1", "second");
			assert.strictEqual(updated.value, "second");
		});

		it("searches items in a namespace", () => {
			const store = createStore();
			store.put(["ns1"], "a", 1);
			store.put(["ns1"], "b", 2);
			store.put(["ns2"], "c", 3);
			const results = store.search(["ns1"]);
			assert.strictEqual(results.length, 2);
		});

		it("returns empty array for unknown namespace", () => {
			const store = createStore();
			const results = store.search(["unknown"]);
			assert.deepStrictEqual(results, []);
		});

		it("respects limit and offset", () => {
			const store = createStore();
			for (let i = 0; i < 5; i++) store.put(["ns"], `k${i}`, i);
			const results = store.search(["ns"], { limit: 2, offset: 1 });
			assert.strictEqual(results.length, 2);
		});
	});
});
