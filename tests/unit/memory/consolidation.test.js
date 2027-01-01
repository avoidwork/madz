import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm, writeFile, mkdir, readdir, utimes, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { consolidateMemory } from "../../../src/memory/consolidation.js";
import { parseFrontmatter } from "../../../src/memory/reader.js";

const DIR = "ctx";
const NOW = new Date("2026-06-01T00:00:00Z");

/** Fixture root, set in beforeEach. @type {string} */
let base;

/**
 * Write a memory entry file with frontmatter into the fixture directory.
 * @param {string} name - Filename
 * @param {string} title - Entry title
 * @param {string} body - Entry body
 * @param {number} [ageDays] - Age of the file's mtime in days
 * @returns {Promise<string>} The file path
 */
async function put(name, title, body, ageDays = 0) {
	const p = join(base, DIR, name);
	const ts = new Date(NOW.getTime() - ageDays * 86400000).toISOString();
	const content = ["---", `title: ${title}`, `timestamp: '${ts}'`, "---", "", body, ""].join("\n");
	await writeFile(p, content);
	if (ageDays > 0) {
		const t = new Date(NOW.getTime() - ageDays * 86400000);
		await utimes(p, t, t);
	}
	return p;
}

/**
 * Read back a file's parsed frontmatter and body.
 * @param {string} name - Filename
 * @returns {Promise<{ frontmatter: Object, content: string }>} Parsed file
 */
async function read(name) {
	const raw = await readFile(join(base, DIR, name), "utf-8");
	return parseFrontmatter(raw);
}

describe("memory/consolidation", () => {
	beforeEach(async () => {
		base = await mkdtemp(join(tmpdir(), "madz-consol-"));
		await mkdir(join(base, DIR));
	});
	afterEach(() => rm(base, { recursive: true, force: true }));

	it("merges duplicate entries keeping the newest with provenance", async () => {
		await put("old.md", "Prefers dark mode", "The user prefers dark mode.", 10);
		await put("new.md", "Prefers dark mode", "the user prefers   DARK MODE.", 1);
		await put("mid.md", "Prefers dark mode", "The user prefers dark mode.", 5);

		const result = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(result.scanned, 3);
		assert.strictEqual(result.merged, 2);
		assert.strictEqual(result.kept, 1);

		const names = (await readdir(join(base, DIR))).sort();
		assert.deepStrictEqual(names, ["new.md"]);

		const { frontmatter, content } = await read("new.md");
		assert.deepStrictEqual(frontmatter.consolidatedFrom, ["new.md", "mid.md", "old.md"]);
		assert.strictEqual(frontmatter.consolidatedAt, NOW.toISOString());
		assert.strictEqual(content, "the user prefers   DARK MODE.");
	});

	it("resolves title conflicts keeping the newest content", async () => {
		await put("a.md", "Deploy process", "Deploy via npm run release.", 2);
		await put("b.md", "deploy   process", "Deploy via the release workflow in CI.", 1);

		const result = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(result.merged, 1);
		assert.strictEqual(result.kept, 1);

		const names = (await readdir(join(base, DIR))).sort();
		assert.deepStrictEqual(names, ["b.md"]);
	});

	it("prunes entries older than the retention window", async () => {
		await put("stale.md", "Old fact", "An old fact.", 200);
		await put("fresh.md", "New fact", "A new fact.", 1);

		const result = await consolidateMemory({
			contextDir: DIR,
			cwd: base,
			now: NOW,
			retentionDays: 90,
		});
		assert.strictEqual(result.pruned, 1);
		assert.strictEqual(result.kept, 1);

		const names = (await readdir(join(base, DIR))).sort();
		assert.deepStrictEqual(names, ["fresh.md"]);
	});

	it("never touches profile.md and reflection.md", async () => {
		await put("profile.md", "Profile", "Old profile content.", 400);
		await put("reflection.md", "Reflection", "Old reflection.", 400);
		await put("entry.md", "Entry", "Some entry.", 1);

		const result = await consolidateMemory({
			contextDir: DIR,
			cwd: base,
			now: NOW,
			retentionDays: 90,
		});
		assert.strictEqual(result.scanned, 1);
		assert.strictEqual(result.pruned, 0);

		const names = (await readdir(join(base, DIR))).sort();
		assert.deepStrictEqual(names, ["entry.md", "profile.md", "reflection.md"]);
	});

	it("rejects directories that escape the base", async () => {
		await assert.rejects(consolidateMemory({ contextDir: "../escape", cwd: base }), {
			code: "EPATHESCAPE",
		});
		await assert.rejects(consolidateMemory({ contextDir: "/tmp/abs", cwd: base }), {
			code: "EPATHESCAPE",
		});
	});

	it("is a no-op for an empty directory", async () => {
		const result = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.deepStrictEqual(result, { scanned: 0, merged: 0, pruned: 0, kept: 0 });
	});

	it("is a no-op for a missing directory", async () => {
		const result = await consolidateMemory({ contextDir: "nope", cwd: base, now: NOW });
		assert.deepStrictEqual(result, { scanned: 0, merged: 0, pruned: 0, kept: 0 });
	});

	it("is a no-op for a single entry", async () => {
		await put("only.md", "Only", "The only entry.", 1);
		const result = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.deepStrictEqual(result, { scanned: 1, merged: 0, pruned: 0, kept: 1 });
	});

	it("handles a large directory without aborting", async () => {
		for (let i = 0; i < 200; i++) {
			await put(`e${String(i).padStart(3, "0")}.md`, `Entry ${i}`, `Body number ${i}.`, i % 30);
		}
		// Add 50 duplicates of entry 0
		for (let i = 0; i < 50; i++) {
			await put(`dup${String(i).padStart(3, "0")}.md`, "Entry 0", "Body number 0.", 1);
		}
		const result = await consolidateMemory({
			contextDir: DIR,
			cwd: base,
			now: NOW,
			retentionDays: 90,
		});
		assert.strictEqual(result.scanned, 250);
		assert.ok(result.merged >= 50);
		const names = await readdir(join(base, DIR));
		assert.ok(names.length < 250);
	});

	it("is idempotent: a second run changes nothing", async () => {
		await put("a.md", "Same title", "Identical body.", 3);
		await put("b.md", "Same title", "identical   body.", 2);
		await put("c.md", "Other", "Different body.", 1);

		const first = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(first.merged, 1);

		const second = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(second.merged, 0);
		assert.strictEqual(second.pruned, 0);
		assert.strictEqual(second.kept, 2);
	});

	it("skips unreadable and non-markdown files without aborting", async () => {
		await put("good.md", "Good", "A good entry.", 1);
		await writeFile(join(base, DIR, "notes.txt"), "not markdown");
		await mkdir(join(base, DIR, "subdir.md"));

		const result = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(result.scanned, 1);
		assert.strictEqual(result.kept, 1);
	});
});
