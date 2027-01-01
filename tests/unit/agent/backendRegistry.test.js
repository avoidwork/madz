/**
 * Backend registry tests.
 * Covers path allowlisting (traversal, missing, non-file), BackendProtocolV2
 * conformance validation (valid, missing methods, non-function, throwing),
 * registry loading with fixtures, skip-on-error, disabled entries, route
 * normalization/collisions, concurrent load sharing, and template validation.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
	BackendRegistryError,
	REQUIRED_BACKEND_METHODS,
	validateBackendPath,
	validateBackendProtocol,
	loadCustomBackends,
} from "../../../src/agent/backendRegistry.js";

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_BACKEND = join(TEST_DIR, "../../../templates/backend/myBackend.js");

/**
 * Build a minimal valid in-memory backend object for tests.
 * @param {object} [overrides] - Method overrides to simulate invalid backends.
 * @returns {object} A BackendProtocolV2-shaped object.
 */
function makeBackend(overrides = {}) {
	const files = new Map();
	const base = {
		async ls() {
			return { entries: [] };
		},
		async read(filePath) {
			const content = files.get(filePath);
			return content === undefined ? { error: "not found" } : { content };
		},
		async readRaw(filePath) {
			const content = files.get(filePath);
			return content === undefined ? { error: "not found" } : { content };
		},
		async write(filePath, content) {
			files.set(filePath, content);
			return { path: filePath };
		},
		async edit(filePath) {
			return files.has(filePath) ? { path: filePath, occurrences: 1 } : { error: "not found" };
		},
		async grep() {
			return { matches: [] };
		},
		async glob() {
			return { entries: [] };
		},
		...overrides,
	};
	return base;
}

describe("validateBackendPath", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-registry-test-"));
		mkdirSync(join(tmpDir, "backends"), { recursive: true });
		writeFileSync(join(tmpDir, "backends", "ok.js"), "export default {};\n");
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("should resolve a relative path inside the allowlist", () => {
		const resolved = validateBackendPath("backends/ok.js", [tmpDir]);
		assert.strictEqual(resolved, join(tmpDir, "backends", "ok.js"));
	});

	it("should accept an absolute path inside the allowlist", () => {
		const resolved = validateBackendPath(join(tmpDir, "backends", "ok.js"), [tmpDir]);
		assert.strictEqual(resolved, join(tmpDir, "backends", "ok.js"));
	});

	it("should reject a traversal path escaping the allowlist", () => {
		assert.throws(
			() => validateBackendPath("../../etc/passwd", [tmpDir]),
			(err) => err instanceof BackendRegistryError,
		);
	});

	it("should reject an absolute path outside the allowlist", () => {
		assert.throws(
			() => validateBackendPath("/etc/passwd", [tmpDir]),
			(err) => err instanceof BackendRegistryError,
		);
	});

	it("should reject a non-existent module", () => {
		assert.throws(
			() => validateBackendPath("backends/missing.js", [tmpDir]),
			(err) => err instanceof BackendRegistryError,
		);
	});

	it("should reject a directory path", () => {
		assert.throws(
			() => validateBackendPath("backends", [tmpDir]),
			(err) => err instanceof BackendRegistryError,
		);
	});

	it("should reject an empty allowlist", () => {
		assert.throws(
			() => validateBackendPath("backends/ok.js", []),
			(err) => err instanceof BackendRegistryError,
		);
	});

	it("should reject a non-string module path", () => {
		assert.throws(() => validateBackendPath("", [tmpDir]));
		assert.throws(() => validateBackendPath(null, [tmpDir]));
	});
});

describe("validateBackendProtocol", () => {
	it("should pass a conforming backend", async () => {
		const violations = await validateBackendProtocol(makeBackend(), "good");
		assert.deepStrictEqual(violations, []);
	});

	it("should report each missing required method", async () => {
		const partial = makeBackend();
		delete partial.grep;
		delete partial.glob;
		const violations = await validateBackendProtocol(partial, "partial");
		assert.strictEqual(violations.length, 2);
		assert.ok(violations.some((v) => v.includes('"grep"')));
		assert.ok(violations.some((v) => v.includes('"glob"')));
	});

	it("should report a non-function method", async () => {
		const violations = await validateBackendProtocol(makeBackend({ read: "nope" }), "bad");
		assert.ok(violations.some((v) => v.includes('"read"')));
	});

	it("should report a non-object backend", async () => {
		const violations = await validateBackendProtocol(null, "null");
		assert.strictEqual(violations.length, 1);
	});

	it("should catch a backend that throws on write", async () => {
		const throwing = makeBackend({
			async write() {
				throw new Error("disk on fire");
			},
		});
		const violations = await validateBackendProtocol(throwing, "thrower");
		assert.ok(violations.some((v) => v.includes("write() threw") && v.includes("disk on fire")));
	});

	it("should catch a backend that throws on read", async () => {
		const throwing = makeBackend({
			async read() {
				throw new Error("read exploded");
			},
		});
		const violations = await validateBackendProtocol(throwing, "thrower");
		assert.ok(violations.some((v) => v.includes("read() threw")));
	});

	it("should reject a backend returning non-structured results", async () => {
		const bare = makeBackend({
			async write() {
				return "ok";
			},
		});
		const violations = await validateBackendProtocol(bare, "bare");
		assert.ok(violations.some((v) => v.includes("structured result")));
	});

	it("should allow an absent delete method", async () => {
		const backend = makeBackend();
		assert.strictEqual(backend.delete, undefined);
		const violations = await validateBackendProtocol(backend, "no-delete");
		assert.deepStrictEqual(violations, []);
	});

	it("should expose the required method list", () => {
		assert.deepStrictEqual([...REQUIRED_BACKEND_METHODS], [
			"ls",
			"read",
			"readRaw",
			"write",
			"edit",
			"grep",
			"glob",
		]);
	});
});

describe("loadCustomBackends", () => {
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(tmpdir(), "madz-registry-load-"));
		mkdirSync(join(tmpDir, "backends"), { recursive: true });
		writeFileSync(
			join(tmpDir, "backends", "good.js"),
			`export function createBackend() {
				const files = new Map();
				return {
					async ls() { return { entries: [] }; },
					async read(p) { return files.has(p) ? { content: files.get(p) } : { error: "nf" }; },
					async readRaw(p) { return files.has(p) ? { content: files.get(p) } : { error: "nf" }; },
					async write(p, c) { files.set(p, c); return { path: p }; },
					async edit(p) { return { path: p, occurrences: 1 }; },
					async grep() { return { matches: [] }; },
					async glob() { return { entries: [] }; },
				};
			}\n`,
		);
		writeFileSync(
			join(tmpDir, "backends", "broken.js"),
			"export function createBackend() { return { ls() {} }; }\n",
		);
		writeFileSync(join(tmpDir, "backends", "noexport.js"), "export const x = 1;\n");
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("should return an empty map when no backends are configured", async () => {
		const routes = await loadCustomBackends({ backends: {}, cwd: tmpDir });
		assert.deepStrictEqual(routes, {});
	});

	it("should load a valid backend and normalize its route", async () => {
		const routes = await loadCustomBackends({
			backends: { good: { module: "backends/good.js", route: "/good", enabled: true } },
			cwd: tmpDir,
		});
		assert.deepStrictEqual(Object.keys(routes), ["/good/"]);
		assert.strictEqual(typeof routes["/good/"].write, "function");
	});

	it("should skip invalid backends without throwing", async () => {
		const routes = await loadCustomBackends({
			backends: {
				broken: { module: "backends/broken.js", route: "/broken/" },
				noexport: { module: "backends/noexport.js", route: "/noexport/" },
				missing: { module: "backends/missing.js", route: "/missing/" },
			},
			cwd: tmpDir,
		});
		assert.deepStrictEqual(routes, {});
	});

	it("should load valid backends alongside invalid ones", async () => {
		const routes = await loadCustomBackends({
			backends: {
				good: { module: "backends/good.js", route: "/good/" },
				broken: { module: "backends/broken.js", route: "/broken/" },
			},
			cwd: tmpDir,
		});
		assert.deepStrictEqual(Object.keys(routes), ["/good/"]);
	});

	it("should not load disabled backends", async () => {
		const routes = await loadCustomBackends({
			backends: {
				good: { module: "backends/good.js", route: "/good/", enabled: false },
			},
			cwd: tmpDir,
		});
		assert.deepStrictEqual(routes, {});
	});

	it("should skip a route colliding with a built-in route", async () => {
		const routes = await loadCustomBackends({
			backends: {
				mem: { module: "backends/good.js", route: "/memories/" },
			},
			cwd: tmpDir,
		});
		assert.deepStrictEqual(routes, {});
	});

	it("should skip a duplicate custom route", async () => {
		const routes = await loadCustomBackends({
			backends: {
				a: { module: "backends/good.js", route: "/dup/" },
				b: { module: "backends/good.js", route: "/dup" },
			},
			cwd: tmpDir,
		});
		assert.deepStrictEqual(Object.keys(routes), ["/dup/"]);
	});

	it("should share a single load across concurrent callers", async () => {
		const config = {
			backends: { good: { module: "backends/good.js", route: "/conc/" } },
			cwd: tmpDir,
		};
		const [a, b] = await Promise.all([
			loadCustomBackends(config),
			loadCustomBackends(config),
		]);
		assert.strictEqual(a, b);
		assert.deepStrictEqual(Object.keys(a), ["/conc/"]);
	});

	it("should load the template backend and pass protocol validation", async () => {
		const routes = await loadCustomBackends({
			backends: {
				template: { module: TEMPLATE_BACKEND, route: "/template/" },
			},
			cwd: dirname(TEMPLATE_BACKEND),
		});
		assert.deepStrictEqual(Object.keys(routes), ["/template/"]);
		const backend = routes["/template/"];
		const violations = await validateBackendProtocol(backend, "template");
		assert.deepStrictEqual(violations, []);
	});
});