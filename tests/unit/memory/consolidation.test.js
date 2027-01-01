import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm, writeFile, utimes, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { consolidate } from "../../../src/memory/consolidation.js";

describe("memory/consolidation", () => {
	let base;

	beforeEach(async () => {
		base = await mkdtemp(join(tmpdir(), "madz-cons-"));
	});
	afterEach(() => rm(base, { recursive: true, force: true }));

	async function put(name, body, opts = {}) {
		const { ageDays = 0, ephemeral = false, title = name } = opts;
		const fm = { title };
		if (ephemeral) fm.ephemeral = true;
		const content = [
			"---",
			Object.entries(fm)
				.map(([k, v]) => `${k}: ${v}`)
				.join("\n"),
			"---",
			"",
			body,
			"",
		].join("\n");
		const filepath = join(base, name);
		await writeFile(filepath, content);
		if (ageDays > 0) {
			const t = new Date(Date.now() - ageDays * 86400000);
			await utimes(filepath, t, t);
		}
		return filepath;
	}

	it("dedupe removes older duplicates keeping most recent", async () => {
		await put("old.md", "same content here", { ageDays: 10 });
		await put("new.md", "same content here", { ageDays: 1 });
		const result = await consolidate(base);
		assert.strictEqual(result.deduped, 1);
		const files = await readdir(base);
		assert.deepStrictEqual(files, ["new.md"]);
	});

	it("dedupe is a no-op when all entries are unique", async () => {
		await put("a.md", "content a");
		await put("b.md", "content b");
		await put("c.md", "content c");
		const result = await consolidate(base);
		assert.strictEqual(result.deduped, 0);
		assert.strictEqual((await readdir(base)).length, 3);
	});

	it("prune removes ephemeral entries older than retentionDays", async () => {
		await put("ephemeral-old.md", "stale note", { ageDays: 100, ephemeral: true });
		await put("ephemeral-young.md", "fresh note", { ageDays: 5, ephemeral: true });
		await put("durable.md", "keep me", { ageDays: 100 });
		const result = await consolidate(base, { retentionDays: 90 });
		assert.strictEqual(result.pruned, 1);
		const files = await readdir(base);
		assert.ok(files.includes("ephemeral-young.md"));
		assert.ok(files.includes("durable.md"));
		assert.ok(!files.includes("ephemeral-old.md"));
	});

	it("prune does not remove non-ephemeral entries past retention", async () => {
		await put("old-durable.md", "important", { ageDays: 200 });
		const result = await consolidate(base, { retentionDays: 90 });
		assert.strictEqual(result.pruned, 0);
		assert.ok((await readdir(base)).includes("old-durable.md"));
	});

	it("promote raises repeatedly-confirmed ephemeral entries", async () => {
		await put("confirm-1.md", "fact one", { ageDays: 3, ephemeral: true, title: "confirmed-fact" });
		await put("confirm-2.md", "fact one", { ageDays: 1, ephemeral: true, title: "confirmed-fact" });
		// These have the same body so dedupe will remove one first.
		// Use different bodies to test promotion independently.
		await put("confirm-a.md", "observation alpha", { ageDays: 3, ephemeral: true, title: "alpha" });
		await put("confirm-b.md", "observation beta", { ageDays: 1, ephemeral: true, title: "alpha" });
		const result = await consolidate(base, { promotionWindowDays: 7 });
		// The two "alpha" titled entries should trigger promotion
		assert.ok(result.promoted >= 1);
	});

	it("does not promote single-confirmation entries", async () => {
		await put("solo.md", "unique thought", { ageDays: 1, ephemeral: true, title: "solo-title" });
		const result = await consolidate(base, { promotionWindowDays: 7 });
		assert.strictEqual(result.promoted, 0);
	});

	it("does not promote when confirmations are outside window", async () => {
		await put("old-confirm.md", "old obs", { ageDays: 30, ephemeral: true, title: "windowed" });
		await put("new-confirm.md", "new obs", { ageDays: 1, ephemeral: true, title: "windowed" });
		const result = await consolidate(base, { promotionWindowDays: 7 });
		// Only one entry is within the 7-day window, so no promotion
		assert.strictEqual(result.promoted, 0);
	});

	it("empty directory is a no-op", async () => {
		const result = await consolidate(base);
		assert.deepStrictEqual(result, { deduped: 0, pruned: 0, promoted: 0 });
	});

	it("protected files are never touched", async () => {
		await put("profile.md", "user profile data", { ageDays: 500 });
		await put("reflection.md", "reflection data", { ageDays: 500 });
		await put("old-ephemeral.md", "stale", { ageDays: 200, ephemeral: true });
		const result = await consolidate(base, { retentionDays: 90 });
		const files = await readdir(base);
		assert.ok(files.includes("profile.md"));
		assert.ok(files.includes("reflection.md"));
		assert.strictEqual(result.pruned, 1);
	});

	it("is idempotent — running twice produces same state", async () => {
		await put("dup-a.md", "same body", { ageDays: 5 });
		await put("dup-b.md", "same body", { ageDays: 2 });
		await put("ephemeral-stale.md", "old note", { ageDays: 100, ephemeral: true });

		const first = await consolidate(base, { retentionDays: 90 });
		assert.ok(first.deduped >= 1);
		assert.ok(first.pruned >= 1);

		const second = await consolidate(base, { retentionDays: 90 });
		assert.deepStrictEqual(second, { deduped: 0, pruned: 0, promoted: 0 });
	});

	it("handles missing directory gracefully", async () => {
		const result = await consolidate(join(base, "nonexistent"));
		assert.deepStrictEqual(result, { deduped: 0, pruned: 0, promoted: 0 });
	});
});
