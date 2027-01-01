import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm, writeFile, utimes, readdir, mkdir, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { consolidateMemory, normalizeBody } from "../../../src/memory/consolidate.js";

const dir = "ctx";
const NOW = new Date("2026-06-01T00:00:00Z");

/**
 * Build a memory file with frontmatter and body.
 * @param {Object} frontmatter - Frontmatter fields
 * @param {string} body - Markdown body
 * @returns {string} Full file content
 */
function file(frontmatter, body) {
	const lines = Object.entries(frontmatter).map(([k, v]) => `${k}: "${v}"`);
	return ["---", ...lines, "---", "", body, ""].join("\n");
}

describe("memory/consolidate", () => {
	let base;

	beforeEach(async () => {
		base = await mkdtemp(join(tmpdir(), "madz-consol-"));
		await mkdir(join(base, dir));
	});
	afterEach(() => rm(base, { recursive: true, force: true }));

	/**
	 * Write a memory file and age it by days relative to NOW.
	 * @param {string} name - File name
	 * @param {Object} frontmatter - Frontmatter fields
	 * @param {string} body - Body text
	 * @param {number} ageDays - Age in days (sets mtime)
	 * @returns {Promise<string>} The file path
	 */
	async function put(name, frontmatter, body, ageDays = 0) {
		const p = join(base, dir, name);
		await writeFile(p, file(frontmatter, body));
		const t = new Date(NOW.getTime() - ageDays * 86400000);
		await utimes(p, t, t);
		return p;
	}

	it("normalizeBody trims, collapses whitespace, and lowercases", () => {
		assert.strictEqual(normalizeBody("  Hello   WORLD \n"), "hello world");
		assert.strictEqual(normalizeBody(""), "");
	});

	it("returns an empty report for an empty directory", async () => {
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.deepStrictEqual(report, {
			scanned: 0,
			merged: [],
			pruned: [],
			promoted: [],
			conflicts: [],
		});
	});

	it("returns an empty report for a missing directory", async () => {
		const report = await consolidateMemory("nope", { now: NOW }, base);
		assert.strictEqual(report.scanned, 0);
	});

	it("keeps a single entry and promotes it when fresh", async () => {
		await put("solo.md", { title: "Solo", timestamp: "2026-05-30T00:00:00Z" }, "one entry", 1);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.strictEqual(report.scanned, 1);
		assert.deepStrictEqual(report.promoted, ["solo.md"]);
		assert.deepStrictEqual(report.merged, []);
		assert.deepStrictEqual(report.pruned, []);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["solo.md"]);
	});

	it("dedupes exact duplicates keeping the newest", async () => {
		await put(
			"old.md",
			{ title: "Fact", timestamp: "2026-05-01T00:00:00Z" },
			"The sky is blue.",
			20,
		);
		await put(
			"new.md",
			{ title: "Fact", timestamp: "2026-05-20T00:00:00Z" },
			"The sky is blue.",
			5,
		);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.deepStrictEqual(report.merged, ["old.md"]);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["new.md"]);
	});

	it("treats whitespace and case differences as duplicates", async () => {
		await put("a.md", { title: "T", timestamp: "2026-05-01T00:00:00Z" }, "line one\nline two", 20);
		await put("b.md", { title: "T", timestamp: "2026-05-15T00:00:00Z" }, "LINE ONE   line  two", 5);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.deepStrictEqual(report.merged, ["a.md"]);
	});

	it("falls back to mtime when the timestamp is invalid", async () => {
		await put("old.md", { title: "T", timestamp: "not-a-date" }, "same body", 30);
		await put("new.md", { title: "T", timestamp: "not-a-date" }, "same body", 2);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.deepStrictEqual(report.merged, ["old.md"]);
	});

	it("records same-title conflicts and keeps the newest", async () => {
		await put(
			"old.md",
			{ title: "Weather", timestamp: "2026-05-01T00:00:00Z" },
			"It rains on Mars.",
			20,
		);
		await put(
			"new.md",
			{ title: "Weather", timestamp: "2026-05-20T00:00:00Z" },
			"It never rains on Mars.",
			5,
		);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.strictEqual(report.conflicts.length, 1);
		assert.strictEqual(report.conflicts[0].kept, "new.md");
		assert.strictEqual(report.conflicts[0].removed, "old.md");
		assert.deepStrictEqual(report.pruned, ["old.md"]);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["new.md"]);
	});

	it("prunes entries older than the retention window", async () => {
		await put("stale.md", { title: "Old", timestamp: "2025-01-01T00:00:00Z" }, "ancient", 400);
		await put("fresh.md", { title: "New", timestamp: "2026-05-28T00:00:00Z" }, "recent", 1);
		const report = await consolidateMemory(dir, { now: NOW, retentionDays: 90 }, base);
		assert.deepStrictEqual(report.pruned, ["stale.md"]);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["fresh.md"]);
	});

	it("respects a custom retention window", async () => {
		await put("mid.md", { title: "M", timestamp: "2026-04-01T00:00:00Z" }, "mid age", 60);
		const report = await consolidateMemory(dir, { now: NOW, retentionDays: 30 }, base);
		assert.deepStrictEqual(report.pruned, ["mid.md"]);
	});

	it("promotes fresh entries by refreshing consolidated_at", async () => {
		await put("fresh.md", { title: "F", timestamp: "2026-05-30T00:00:00Z" }, "fresh body", 1);
		await put("old.md", { title: "O", timestamp: "2026-05-01T00:00:00Z" }, "old body", 30);
		const report = await consolidateMemory(dir, { now: NOW, promotionWindowDays: 7 }, base);
		assert.deepStrictEqual(report.promoted, ["fresh.md"]);
		const { readMemoryFile } = await import("../../../src/memory/reader.js");
		const parsed = await readMemoryFile(join(base, dir, "fresh.md"));
		assert.strictEqual(parsed.frontmatter.consolidated_at, NOW.toISOString());
		assert.strictEqual(parsed.frontmatter.title, "F");
		assert.strictEqual(parsed.content, "fresh body");
	});

	it("never touches profile.md and reflection.md", async () => {
		await put("profile.md", { title: "P" }, "profile body", 400);
		await put("reflection.md", { title: "R" }, "reflection body", 400);
		await put("entry.md", { title: "E", timestamp: "2026-05-30T00:00:00Z" }, "entry", 1);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.strictEqual(report.scanned, 1);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["entry.md", "profile.md", "reflection.md"]);
	});

	it("skips ephemeral entries", async () => {
		await put("ephemeral-x.md", { title: "E", ephemeral: true }, "temp note", 1);
		await put("legacy.md", { title: "L" }, "legacy ephemeral", 1);
		// legacy.md has no ephemeral marker in frontmatter or filename — it is persistent
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.strictEqual(report.scanned, 1);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["ephemeral-x.md", "legacy.md"]);
	});

	it("rejects path escapes", async () => {
		await assert.rejects(
			consolidateMemory("../escape", { now: NOW }, base),
			/escapes base directory/,
		);
		await assert.rejects(consolidateMemory("/etc", { now: NOW }, base), /escapes base directory/);
	});

	it("validates options", async () => {
		await assert.rejects(
			() => consolidateMemory(dir, { now: NOW, retentionDays: -1 }, base),
			RangeError,
		);
		await assert.rejects(
			() => consolidateMemory(dir, { now: NOW, promotionWindowDays: NaN }, base),
			RangeError,
		);
		await assert.rejects(() => consolidateMemory(dir, { now: "bogus" }, base), RangeError);
	});

	it("skips unreadable files without aborting", async () => {
		const locked = await put("locked.md", { title: "L" }, "secret", 1);
		await chmod(locked, 0o000);
		await put("ok.md", { title: "O", timestamp: "2026-05-30T00:00:00Z" }, "fine", 1);
		try {
			const report = await consolidateMemory(dir, { now: NOW }, base);
			// Running as root may still read the file; assert only that the run completes
			assert.ok(report.scanned >= 1);
		} finally {
			await chmod(locked, 0o644);
		}
	});

	it("integration: seeded duplicates and stale entries are deduplicated", async () => {
		await put(
			"dup1.md",
			{ title: "Pref", timestamp: "2026-04-01T00:00:00Z" },
			"User prefers tea.",
			20,
		);
		await put(
			"dup2.md",
			{ title: "Pref", timestamp: "2026-05-25T00:00:00Z" },
			"user prefers TEA",
			2,
		);
		await put("stale.md", { title: "Old", timestamp: "2025-01-01T00:00:00Z" }, "gone soon", 400);
		await put("keep.md", { title: "Keep", timestamp: "2026-05-31T00:00:00Z" }, "stays", 0);
		const report = await consolidateMemory(dir, { now: NOW }, base);
		assert.strictEqual(report.scanned, 4);
		// dup1 and dup2 share a title but differ in body, so the conflict pass
		// (not the exact-dedupe pass) resolves them: newest kept, both recorded.
		assert.deepStrictEqual(report.merged, []);
		assert.deepStrictEqual(report.pruned, ["dup1.md", "stale.md"]);
		assert.strictEqual(report.conflicts.length, 1);
		assert.strictEqual(report.conflicts[0].kept, "dup2.md");
		assert.strictEqual(report.conflicts[0].removed, "dup1.md");
		assert.deepStrictEqual(report.promoted, ["dup2.md", "keep.md"]);
		const left = (await readdir(join(base, dir))).sort();
		assert.deepStrictEqual(left, ["dup2.md", "keep.md"]);
	});
});
