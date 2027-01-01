import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	assertWritableMemoryPath,
	ReadOnlyNamespaceError,
} from "../../../src/memory/namespaces.js";

// Scratch memory tree: <root>/memory/{knowledge,writable}/ with a symlink
// inside writable/ pointing into knowledge/.
let ROOT;
let MEM;

const NS = [{ path: "knowledge/", readOnly: true }];

/**
 * Build the scratch tree once per suite.
 */
async function buildTree() {
	ROOT = await mkdtemp(join(tmpdir(), "madz-ns-"));
	MEM = join(ROOT, "memory");
	await mkdir(join(MEM, "knowledge"), { recursive: true });
	await mkdir(join(MEM, "writable"), { recursive: true });
	await writeFile(join(MEM, "knowledge", "note.md"), "curated\n");
	await symlink(join(MEM, "knowledge"), join(MEM, "writable", "link"));
}

describe("memory/namespaces", () => {
	before(buildTree);
	after(() => rm(ROOT, { recursive: true, force: true }));

	it("allows every path when no namespaces are configured", () => {
		assert.doesNotThrow(() => assertWritableMemoryPath(join(MEM, "knowledge", "note.md"), [], MEM));
		assert.doesNotThrow(() => assertWritableMemoryPath(join(MEM, "x.md"), undefined, MEM));
	});

	it("refuses a write under a read-only namespace", () => {
		assert.throws(() => assertWritableMemoryPath(join(MEM, "knowledge", "note.md"), NS, MEM), {
			name: "ReadOnlyNamespaceError",
			code: "EREADONLYNS",
		});
	});

	it("allows a write outside every read-only namespace", () => {
		assert.doesNotThrow(() => assertWritableMemoryPath(join(MEM, "writable", "entry.md"), NS, MEM));
	});

	it("refuses a ../ traversal escape into a read-only namespace", () => {
		assert.throws(
			() => assertWritableMemoryPath(join(MEM, "writable", "..", "knowledge", "note.md"), NS, MEM),
			ReadOnlyNamespaceError,
		);
	});

	it("refuses a symlink escape into a read-only namespace", () => {
		assert.throws(
			() => assertWritableMemoryPath(join(MEM, "writable", "link", "note.md"), NS, MEM),
			ReadOnlyNamespaceError,
		);
	});

	it("enforces a namespace path that does not exist yet", () => {
		assert.throws(
			() =>
				assertWritableMemoryPath(
					join(MEM, "future", "entry.md"),
					[{ path: "future/", readOnly: true }],
					MEM,
				),
			ReadOnlyNamespaceError,
		);
	});

	it("applies the most specific declaration when namespaces overlap", () => {
		const overlapping = [
			{ path: "knowledge/", readOnly: true },
			{ path: "knowledge/public/", readOnly: false },
		];
		assert.doesNotThrow(() =>
			assertWritableMemoryPath(join(MEM, "knowledge", "public", "a.md"), overlapping, MEM),
		);
		assert.throws(
			() => assertWritableMemoryPath(join(MEM, "knowledge", "private", "a.md"), overlapping, MEM),
			ReadOnlyNamespaceError,
		);
	});

	it("refuses an unresolvable path (fail closed)", async () => {
		// A symlink loop cannot be resolved; the guard must refuse, not allow.
		const a = join(MEM, "writable", "loopA");
		const b = join(MEM, "writable", "loopB");
		await symlink(b, a);
		await symlink(a, b);
		assert.throws(() => assertWritableMemoryPath(join(a, "x.md"), NS, MEM), ReadOnlyNamespaceError);
	});

	it("names the namespace without disclosing the resolved path", () => {
		try {
			assertWritableMemoryPath(join(MEM, "knowledge", "note.md"), NS, MEM);
			assert.fail("expected ReadOnlyNamespaceError");
		} catch (err) {
			assert.ok(err instanceof ReadOnlyNamespaceError);
			assert.match(err.message, /knowledge\//);
			assert.ok(!err.message.includes(MEM), "message must not contain the resolved root");
			assert.ok(!err.message.includes(ROOT));
		}
	});
});
