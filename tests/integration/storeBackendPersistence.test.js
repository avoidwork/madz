/**
 * Integration test: cross-session store persistence.
 * Writes to the durable store in one "session" (FileStore instance) and
 * verifies a second session on the same namespace reads the value back —
 * the core promise of the cross-session memory feature.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileStore, createStoreBackend } from "../../src/agent/storeBackend.js";

let dir;
let storePath;

before(async () => {
	dir = await mkdtemp(join(tmpdir(), "madz-store-int-"));
	storePath = join(dir, "memory", "store", "store.json");
});

after(async () => {
	await rm(dir, { recursive: true, force: true });
});

describe("integration - cross-session store persistence", () => {
	it("a write in one session is readable from a second session", async () => {
		// Session 1: write a memory through the store backend.
		const session1Store = new FileStore(storePath);
		const session1Backend = createStoreBackend({
			strategy: "static",
			store: session1Store,
		});
		const namespace = session1Backend.resolveNamespace({ state: {} });
		await session1Store.put(namespace, "/preferences.md", {
			content: "The user prefers concise answers.",
			created_at: new Date().toISOString(),
			modified_at: new Date().toISOString(),
		});

		// Session 2: a fresh process-level store on the same path and
		// namespace must see the value.
		const session2Store = new FileStore(storePath);
		const item = await session2Store.get(namespace, "/preferences.md");
		assert.ok(item, "second session should find the written item");
		assert.strictEqual(item.value.content, "The user prefers concise answers.");
	});

	it("thread-scoped writes stay isolated between threads across sessions", async () => {
		const threadPath = join(dir, "thread-store.json");
		const session1 = new FileStore(threadPath);
		const backend = createStoreBackend({ strategy: "thread", store: session1 });
		const nsA = backend.resolveNamespace({
			state: {},
			config: { configurable: { thread_id: "thread-x" } },
		});
		await session1.put(nsA, "/note.md", { content: "thread x note" });

		// A second session resuming thread-x sees the note...
		const resumed = new FileStore(threadPath);
		const found = await resumed.get(nsA, "/note.md");
		assert.ok(found, "resumed thread should see its own note");

		// ...but a different thread does not.
		const other = await resumed.get(["madz", "thread", "thread-y"], "/note.md");
		assert.strictEqual(other, null, "other threads must not see the note");
	});
});
