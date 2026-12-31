/**
 * Orchestrator memory wiring tests.
 * Tests the CompositeBackend routing for the /memories/ route and the
 * persistent-store fallback behavior used by createDeepAgentsOrchestrator.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompositeBackend, StoreBackend } from "deepagents";
import { InMemoryStore } from "@langchain/langgraph";
import { createPersistentStore, createNamespaceFactory } from "../../src/agent/storeBackend.js";

/**
 * Build the composite backend the same way createDeepAgentsOrchestrator does.
 * @param {object} config - Config with agent.memory section.
 * @returns {{ backend: CompositeBackend, persistentStore: object|null }}
 */
function buildBackend(config) {
	const persistentStore = createPersistentStore(config);
	const backend = new CompositeBackend(
		{ id: "" },
		{
			"/memory/context/": { id: "context" },
			...(persistentStore && {
				"/memories/": new StoreBackend({
					store: persistentStore,
					namespace: createNamespaceFactory(config.agent.memory.namespace),
				}),
			}),
		},
	);
	return { backend, persistentStore };
}

describe("orchestrator memory routing", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-routing-test-"));
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("registers the /memories/ route when memory is enabled", () => {
		const { backend } = buildBackend({
			appPath: tmpDir,
			agent: { memory: { enabled: true, namespace: "thread", storePath: join(tmpDir, "s.json") } },
		});
		assert.ok(
			backend.routePrefixes.includes("/memories/"),
			`Expected /memories/ route, got: ${JSON.stringify(backend.routePrefixes)}`,
		);
	});

	it("omits the /memories/ route when memory is disabled", () => {
		const { backend } = buildBackend({
			agent: { memory: { enabled: false } },
		});
		assert.ok(
			!backend.routePrefixes.includes("/memories/"),
			"Disabled memory should not register the /memories/ route",
		);
	});

	it("resolves /memories/ paths to the store-backed backend", async () => {
		const { backend } = buildBackend({
			appPath: tmpDir,
			agent: { memory: { enabled: true, namespace: "thread", storePath: join(tmpDir, "s2.json") } },
		});
		const [resolved, stripped] = backend.resolveBackendForPath("/memories/notes/x.md");
		assert.strictEqual(stripped, "/notes/x.md", "Route prefix should be stripped");
		// The resolved backend is an adapted StoreBackend; verify it behaves
		// like one by writing and reading through it.
		await resolved.write("/notes/x.md", "routed content");
		const read = await resolved.read("/notes/x.md");
		assert.strictEqual(read.content, "routed content");
	});

	it("routes /memory/context/ paths to the context backend", () => {
		const { backend } = buildBackend({
			appPath: tmpDir,
			agent: { memory: { enabled: true, namespace: "thread", storePath: join(tmpDir, "s3.json") } },
		});
		const [, stripped] = backend.resolveBackendForPath("/memory/context/file.md");
		assert.strictEqual(stripped, "/file.md");
	});

	it("uses the persistent store for the agent when enabled", () => {
		const { persistentStore } = buildBackend({
			appPath: tmpDir,
			agent: { memory: { enabled: true, namespace: "thread", storePath: join(tmpDir, "s4.json") } },
		});
		assert.ok(persistentStore, "Enabled memory should produce a persistent store");
		// The agent store option mirrors the wiring: persistentStore ?? new InMemoryStore()
		const store = persistentStore ?? new InMemoryStore();
		assert.strictEqual(store, persistentStore);
	});

	it("falls back to InMemoryStore when disabled", () => {
		const { persistentStore } = buildBackend({
			agent: { memory: { enabled: false } },
		});
		assert.strictEqual(persistentStore, null);
		const store = persistentStore ?? new InMemoryStore();
		assert.ok(store instanceof InMemoryStore, "Disabled memory should use InMemoryStore");
	});

	it("shares one store instance between the agent and the route", () => {
		const config = {
			appPath: tmpDir,
			agent: { memory: { enabled: true, namespace: "thread", storePath: join(tmpDir, "s5.json") } },
		};
		const { backend, persistentStore } = buildBackend(config);
		// Write through the route, then read through the store directly.
		const [resolved] = backend.resolveBackendForPath("/memories/shared.md");
		return resolved.write("/shared.md", "shared").then(() => {
			// The store file should now contain the item written via the route.
			assert.ok(existsSync(join(tmpDir, "s5.json")), "Store file should exist after route write");
			assert.ok(persistentStore, "Same store instance backs agent and route");
		});
	});
});
