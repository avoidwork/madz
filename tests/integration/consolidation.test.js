import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm, writeFile, mkdir, readdir, utimes, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { consolidateMemory } from "../../src/memory/consolidation.js";
import { parseFrontmatter } from "../../src/memory/reader.js";

const DIR = "memory/context/";
const NOW = new Date("2026-06-01T00:00:00Z");

/** Fixture root, set in beforeEach. @type {string} */
let base;

/**
 * Write a memory entry file with frontmatter into the fixture directory.
 * @param {string} name - Filename
 * @param {string} title - Entry title
 * @param {string} body - Entry body
 * @param {number} [ageDays] - Age of the file's mtime in days
 * @returns {Promise<void>}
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
}

describe("integration: memory consolidation", () => {
	beforeEach(async () => {
		base = await mkdtemp(join(tmpdir(), "madz-consol-int-"));
		await mkdir(join(base, DIR), { recursive: true });
	});
	afterEach(() => rm(base, { recursive: true, force: true }));

	it("seeds known duplicates and stale entries, then deduplicates", async () => {
		// Three duplicates (one stale), one conflict pair, one unique fresh entry,
		// plus protected files that must survive untouched.
		await put("2026-01-01-prefers-dark.md", "Theme preference", "User prefers dark mode.", 150);
		await put("2026-04-01-prefers-dark.md", "Theme preference", "user prefers   dark mode.", 60);
		await put("2026-05-01-prefers-dark.md", "Theme preference", "User prefers dark mode.", 30);
		await put("2026-03-01-deploy.md", "Deploy process", "Deploy via npm run release.", 90);
		await put("2026-05-15-deploy.md", "Deploy process", "Deploy via the CI release workflow.", 15);
		await put("2026-05-20-unique.md", "Unique fact", "The user works in UTC.", 10);
		await put("profile.md", "Profile", "Profile content.", 1);
		await put("reflection.md", "Reflection", "Reflection content.", 1);

		const result = await consolidateMemory({
			contextDir: DIR,
			cwd: base,
			now: NOW,
			retentionDays: 90,
		});

		// 6 entries scanned; the duplicate trio collapses to one keeper and the
		// conflict pair merges into one. The 150-day entry survives because it is
		// the newest of its body group (prune uses effective time, not mtime).
		assert.strictEqual(result.scanned, 6);
		assert.strictEqual(result.merged, 3);
		assert.strictEqual(result.pruned, 0);
		assert.strictEqual(result.kept, 3);

		const names = (await readdir(join(base, DIR))).sort();
		assert.deepStrictEqual(names, [
			"2026-05-01-prefers-dark.md",
			"2026-05-15-deploy.md",
			"2026-05-20-unique.md",
			"profile.md",
			"reflection.md",
		]);

		// The conflict keeper carries the newest content and full provenance.
		const raw = await readFile(join(base, DIR, "2026-05-15-deploy.md"), "utf-8");
		const { frontmatter, content } = parseFrontmatter(raw);
		assert.strictEqual(content, "Deploy via the CI release workflow.");
		assert.deepStrictEqual(frontmatter.consolidatedFrom, [
			"2026-05-15-deploy.md",
			"2026-03-01-deploy.md",
		]);

		// Protected files survive byte-identical.
		const profile = await readFile(join(base, DIR, "profile.md"), "utf-8");
		assert.match(profile, /Profile content\./);
	});

	it("a second consolidation run is a no-op", async () => {
		await put("a.md", "Same", "Identical body.", 5);
		await put("b.md", "Same", "identical   body.", 3);
		await put("c.md", "Other", "Different.", 1);

		const first = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.strictEqual(first.merged, 1);

		const second = await consolidateMemory({ contextDir: DIR, cwd: base, now: NOW });
		assert.deepStrictEqual(second, { scanned: 2, merged: 0, pruned: 0, kept: 2 });
	});
});
