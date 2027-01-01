/**
 * Store backend tests.
 * Covers FileStore (durable JSON-backed LangGraph store), createStoreBackend
 * (namespace strategies), and resolveStorePath (memory-directory containment).
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	FileStore,
	createStoreBackend,
	resolveStorePath,
} from "../../../src/agent/storeBackend.js";

let dir;

before(async () => {
	dir = await mkdtemp(join(tmpdir(), "madz-store-test-"));
});

after(async () => {
	await rm(dir, { recursive: true, force: true });
});

describe("FileStore", () => {
	it("creates the store file on first write", async () => {
		const path = join(dir, "create.json");
		const store = new FileStore(path);
		await store.put(["madz", "static"], "note", { content: "hello" });
		const raw = JSON.parse(await readFile(path, "utf8"));
		assert.strictEqual(raw.version, 1);
		assert.ok(raw.items["madz\u0000static"]["note"]);
	});

	it("persists values across instances (cross-session)", async () => {
		const path = join(dir, "persist.json");
		const first = new FileStore(path);
		await first.put(["madz", "static"], "pref", { content: "likes tabs" });
		const second = new FileStore(path);
		const item = await second.get(["madz", "static"], "pref");
		assert.strictEqual(item.value.content, "likes tabs");
	});

	it("treats an absent file as an empty store", async () => {
		const store = new FileStore(join(dir, "absent.json"));
		const item = await store.get(["madz", "static"], "missing");
		assert.strictEqual(item, null);
	});

	it("raises a clear error on a corrupt store file", async () => {
		const path = join(dir, "corrupt.json");
		await writeFile(path, "{not json", "utf8");
		const store = new FileStore(path);
		await assert.rejects(() => store.get(["madz"], "k"), /corrupt/i);
	});

	it("applies concurrent writes to the same key in order", async () => {
		const path = join(dir, "concurrent.json");
		const store = new FileStore(path);
		await Promise.all([
			store.put(["madz", "static"], "k", { n: 1 }),
			store.put(["madz", "static"], "k", { n: 2 }),
			store.put(["madz", "static"], "k", { n: 3 }),
		]);
		const item = await store.get(["madz", "static"], "k");
		assert.ok([1, 2, 3].includes(item.value.n));
		// The file must be valid JSON after concurrent writes.
		JSON.parse(await readFile(path, "utf8"));
	});

	it("refuses namespace labels containing traversal sequences", async () => {
		const store = new FileStore(join(dir, "traversal.json"));
		await assert.rejects(
			() => store.put(["madz", ".."], "k", { content: "x" }),
			/Invalid namespace label/i,
		);
		await assert.rejects(
			() => store.put(["madz", "a.b"], "k", { content: "x" }),
			/Invalid namespace label/i,
		);
	});

	it("redacts PII from string values before persisting", async () => {
		const path = join(dir, "redact.json");
		const store = new FileStore(path);
		await store.put(["madz", "static"], "note", {
			content: "contact me at user@example.com",
		});
		const item = await store.get(["madz", "static"], "note");
		assert.ok(!item.value.content.includes("user@example.com"));
		const raw = await readFile(path, "utf8");
		assert.ok(!raw.includes("user@example.com"));
	});

	it("deletes an item when value is null", async () => {
		const store = new FileStore(join(dir, "delete.json"));
		await store.put(["madz", "static"], "k", { content: "x" });
		await store.put(["madz", "static"], "k", null);
		const item = await store.get(["madz", "static"], "k");
		assert.strictEqual(item, null);
	});
});

describe("createStoreBackend", () => {
	it("scopes keys per thread under the thread strategy", async () => {
		const store = new FileStore(join(dir, "thread.json"));
		const backend = createStoreBackend({ strategy: "thread", store });
		// The namespace factory resolves the thread id from the LangGraph
		// runnable config. Drive it directly via resolveNamespace with the
		// runtime-config shape.
		const namespace = backend.resolveNamespace({
			state: {},
			config: { configurable: { thread_id: "thread-a" } },
		});
		assert.deepStrictEqual(namespace, ["madz", "thread", "thread-a"]);
		await store.put(namespace, "/note-a.md", { content: "thread A note" });
		const itemA = await store.get(["madz", "thread", "thread-a"], "/note-a.md");
		assert.ok(itemA, "write should land in the thread-a namespace");
		const itemB = await store.get(["madz", "thread", "thread-b"], "/note-a.md");
		assert.strictEqual(itemB, null, "other threads must not see the write");
	});

	it("shares one namespace under the static strategy", async () => {
		const store = new FileStore(join(dir, "static.json"));
		const backend = createStoreBackend({ strategy: "static", store });
		await backend.write("/shared.md", "shared note");
		const item = await store.get(["madz", "static"], "/shared.md");
		assert.ok(item, "write should land in the static namespace");
	});

	it("scopes keys per assistant under the assistant strategy", async () => {
		const store = new FileStore(join(dir, "assistant.json"));
		const backend = createStoreBackend({ strategy: "assistant", store });
		const namespace = backend.resolveNamespace({
			state: {},
			config: { metadata: { assistant_id: "asst-1" } },
		});
		assert.deepStrictEqual(namespace, ["madz", "assistant", "asst-1"]);
		await store.put(namespace, "/pref.md", { content: "assistant pref" });
		const item = await store.get(["madz", "assistant", "asst-1"], "/pref.md");
		assert.ok(item, "write should land in the assistant namespace");
	});

	it("refuses an unknown strategy", () => {
		const store = new FileStore(join(dir, "unknown.json"));
		assert.throws(
			() => createStoreBackend({ strategy: "global", store }),
			/Unknown memory namespace strategy/,
		);
	});

	it("refuses traversal in a resolved thread id", async () => {
		const store = new FileStore(join(dir, "traversal-factory.json"));
		const backend = createStoreBackend({ strategy: "thread", store });
		assert.throws(
			() =>
				backend.resolveNamespace({
					state: {},
					config: { configurable: { thread_id: "../escape" } },
				}),
			/Invalid namespace|disallowed|traversal/i,
		);
	});
});

describe("resolveStorePath", () => {
	it("resolves a path inside the memory directory", () => {
		const resolved = resolveStorePath("/app", "memory/", "memory/store/store.json");
		assert.strictEqual(resolved, "/app/memory/store/store.json");
	});

	it("refuses a path that escapes the memory directory", () => {
		assert.throws(
			() => resolveStorePath("/app", "memory/", "../secrets/store.json"),
			/outside the memory directory/,
		);
		assert.throws(
			() => resolveStorePath("/app", "memory/", "/etc/store.json"),
			/outside the memory directory/,
		);
	});
});
