import { describe, it } from "node:test";
import assert from "node:assert";
import fg from "fast-glob";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markDirectories, sortFiles, replaceToken } from "../../src/tui/filePicker.js";

/** Directories excluded from the file glob (mirrors src/tui/filePicker.js). */
const EXCLUDED_DIRS = [
	"**/node_modules/**",
	"**/.git/**",
	"**/dist/**",
	"**/build/**",
	"**/coverage/**",
	"**/.next/**",
];

/**
 * Glob a fixture tree the same way the picker does, then mark directories.
 * @param {string} cwd - The fixture root
 * @returns {Promise<string[]>} The marked, sorted listing
 */
async function listPickerEntries(cwd) {
	const results = await fg("**/*", {
		cwd,
		onlyFiles: false,
		ignore: EXCLUDED_DIRS,
		dot: false,
		deep: 10,
		followSymbolicLinks: false,
		suppressErrors: true,
	});
	const marked = await markDirectories(results, cwd);
	return sortFiles(marked);
}

describe("file picker directory support (integration)", () => {
	it("lists directories alongside files, marked with a trailing slash", async () => {
		const dir = await mkdtemp(join(tmpdir(), "picker-int-"));
		try {
			await mkdir(join(dir, "src"));
			await mkdir(join(dir, "src", "nested"));
			await writeFile(join(dir, "src", "index.js"), "x");
			const entries = await listPickerEntries(dir);
			assert.ok(entries.includes("src/"), `expected src/ in ${entries}`);
			assert.ok(entries.includes("src/nested/"), `expected src/nested/ in ${entries}`);
			assert.ok(entries.includes("src/index.js"), `expected src/index.js in ${entries}`);
			// Files are never marked.
			assert.ok(!entries.includes("src/index.js/"));
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it("lists empty directories", async () => {
		const dir = await mkdtemp(join(tmpdir(), "picker-int-"));
		try {
			await mkdir(join(dir, "empty"));
			const entries = await listPickerEntries(dir);
			assert.ok(entries.includes("empty/"), `expected empty/ in ${entries}`);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it("lists symlinked directories without following them", async () => {
		const dir = await mkdtemp(join(tmpdir(), "picker-int-"));
		try {
			const target = join(dir, "target");
			await mkdir(target);
			await symlink(target, join(dir, "link"));
			const entries = await listPickerEntries(dir);
			// The symlink entry is listed (as a directory marker) and the
			// target directory is listed too; the symlink is not expanded.
			assert.ok(entries.includes("link/"), `expected link/ in ${entries}`);
			assert.ok(entries.includes("target/"), `expected target/ in ${entries}`);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it("still prunes excluded directories", async () => {
		const dir = await mkdtemp(join(tmpdir(), "picker-int-"));
		try {
			await mkdir(join(dir, "node_modules", "pkg"), { recursive: true });
			await mkdir(join(dir, "dist"));
			await writeFile(join(dir, "node_modules", "pkg", "index.js"), "x");
			await writeFile(join(dir, "dist", "bundle.js"), "x");
			const entries = await listPickerEntries(dir);
			assert.ok(
				!entries.some((e) => e.startsWith("node_modules")),
				`node_modules leaked: ${entries}`,
			);
			assert.ok(!entries.some((e) => e.startsWith("dist")), `dist leaked: ${entries}`);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it("returns a selected directory path intact with its trailing separator", async () => {
		const dir = await mkdtemp(join(tmpdir(), "picker-int-"));
		try {
			await mkdir(join(dir, "src"));
			const entries = await listPickerEntries(dir);
			const selected = entries.find((e) => e === "src/");
			assert.ok(selected, `expected src/ in ${entries}`);
			const result = replaceToken("read @src", 5, 9, selected);
			assert.strictEqual(result, "read src/ ");
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
