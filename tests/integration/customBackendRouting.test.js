/**
 * Custom backend routing integration test (issue #2882).
 * Registers a simple in-memory custom backend through the backend registry,
 * wires it into a CompositeBackend routing table with the same merge
 * precedence as src/agent/deepAgents.js, and verifies file operations route
 * to the custom backend while built-in routes keep precedence.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompositeBackend, FilesystemBackend } from "deepagents";
import { loadCustomBackends } from "../../src/agent/backendRegistry.js";

const FIXTURE_MODULE = `export function createBackend() {
	const files = new Map();
	return {
		async ls() { return { entries: [] }; },
		async read(p) { return files.has(p) ? { content: files.get(p) } : { error: "not found" }; },
		async readRaw(p) { return files.has(p) ? { content: files.get(p) } : { error: "not found" }; },
		async write(p, c) { files.set(p, c); return { path: p }; },
		async edit(p) { return files.has(p) ? { path: p, occurrences: 1 } : { error: "not found" }; },
		async grep() { return { matches: [] }; },
		async glob() { return { entries: [] }; },
	};
}\n`;

describe("custom backend CompositeBackend routing", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-routing-test-"));
		mkdirSync(join(tmpDir, "backends"), { recursive: true });
		writeFileSync(join(tmpDir, "backends", "memory.js"), FIXTURE_MODULE);
		mkdirSync(join(tmpDir, "core"), { recursive: true });
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("should route file operations to a registered custom backend", async () => {
		const config = {
			backends: { memory: { module: "backends/memory.js", route: "/mem/" } },
			cwd: tmpDir,
		};
		const customRoutes = await loadCustomBackends(config);

		const coreBackend = new FilesystemBackend({ rootDir: join(tmpDir, "core"), virtualMode: true });
		const composite = new CompositeBackend(coreBackend, {
			...customRoutes,
			"/context/": new FilesystemBackend({ rootDir: join(tmpDir, "core"), virtualMode: true }),
		});

		// Write through the custom route, then read it back.
		const writeResult = await composite.write("/mem/notes.txt", "hello custom backend");
		assert.strictEqual(writeResult.error, undefined);

		const readResult = await composite.read("/mem/notes.txt");
		assert.strictEqual(readResult.content, "hello custom backend");

		// A path outside any custom route falls through to the default backend.
		const defaultWrite = await composite.write("/other.txt", "default backend");
		assert.strictEqual(defaultWrite.error, undefined);
	});

	it("should keep built-in route precedence over colliding custom routes", async () => {
		const config = {
			backends: {
				mem: { module: "backends/memory.js", route: "/memories/" },
				ctx: { module: "backends/memory.js", route: "/context/" },
			},
			cwd: tmpDir,
		};
		const customRoutes = await loadCustomBackends(config);

		// The registry already rejects the reserved /memories/ route.
		assert.strictEqual(customRoutes["/memories/"], undefined);

		// deepAgents.js merge order: built-ins spread last, so they win.
		const coreBackend = new FilesystemBackend({ rootDir: join(tmpDir, "core"), virtualMode: true });
		const contextBackend = new FilesystemBackend({
			rootDir: join(tmpDir, "core"),
			virtualMode: true,
		});
		const composite = new CompositeBackend(coreBackend, {
			...customRoutes,
			"/context/": contextBackend,
		});

		// /context/ resolves to the built-in context backend, not the custom one:
		// writing through the route lands in the context backend's root, and the
		// custom in-memory backend never sees the file.
		const contextDir = join(tmpDir, "core");
		const writeResult = await composite.write("/context/probe.txt", "builtin wins");
		assert.strictEqual(writeResult.error, undefined);
		const { existsSync } = await import("node:fs");
		assert.ok(existsSync(join(contextDir, "probe.txt")));
		const customBackend = customRoutes["/context/"];
		const customRead = await customBackend.read("/probe.txt");
		assert.notStrictEqual(customRead.content, "builtin wins");
	});

	it("should leave routing unchanged when no custom backends are configured", async () => {
		const customRoutes = await loadCustomBackends({ backends: {}, cwd: tmpDir });
		assert.deepStrictEqual(customRoutes, {});

		const coreBackend = new FilesystemBackend({ rootDir: join(tmpDir, "core"), virtualMode: true });
		const composite = new CompositeBackend(coreBackend, {});
		// With no routes, every path falls through to the default backend.
		const writeResult = await composite.write("/anything.txt", "default");
		assert.strictEqual(writeResult.error, undefined);
		const { existsSync } = await import("node:fs");
		assert.ok(existsSync(join(tmpDir, "core", "anything.txt")));
	});
});
