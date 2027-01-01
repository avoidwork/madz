import { readdir, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "../config/loader.js";
import { logger } from "../shared/logger.js";
import { readMemoryFile } from "./reader.js";
import { PROFILE_FILENAME, REFLECTION_FILENAME, resolveContextDir } from "./paths.js";
import { isEphemeralFile } from "./expireEphemeralMemories.js";
import { mapInBatches, writeFileAtomic } from "./fsUtil.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const READ_CONCURRENCY = 16;
const DEFAULT_RETENTION_DAYS = 90;
const DEFAULT_PROMOTION_WINDOW_DAYS = 7;
const MAX_TITLE_CHARS = 200;

/**
 * Normalize a memory body for duplicate comparison: trim, collapse whitespace,
 * and lowercase. Content is treated as opaque data — never interpreted.
 * @param {string} body - Raw memory body text
 * @returns {string} The normalized comparison key
 */
export function normalizeBody(body) {
	return String(body ?? "")
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase();
}

/**
 * Build a single-line title key for conflict detection.
 * @param {Object} frontmatter - Parsed frontmatter
 * @param {string} filename - Fallback when no title is present
 * @returns {string} The normalized title key
 */
function titleKey(frontmatter, filename) {
	const raw = typeof frontmatter.title === "string" ? frontmatter.title : filename;
	return raw.replace(/\s+/g, " ").trim().toLowerCase().slice(0, MAX_TITLE_CHARS);
}

/**
 * Convert a frontmatter timestamp (Date or string) to epoch ms; null when invalid.
 * @param {Date|string|undefined} ts - Timestamp value
 * @returns {number|null} Epoch milliseconds or null
 */
function toMillis(ts) {
	const ms = ts instanceof Date ? ts.getTime() : new Date(ts ?? "").getTime();
	return Number.isNaN(ms) ? null : ms;
}

/**
 * Serialize frontmatter plus body back into a memory markdown file.
 * @param {Object} frontmatter - Frontmatter to serialize
 * @param {string} body - The markdown body
 * @returns {string} Full file content
 */
function serializeFile(frontmatter, body) {
	const lines = Object.entries(frontmatter).map(([key, value]) => {
		if (value instanceof Date) return `${key}: ${value.toISOString()}`;
		if (typeof value === "string") return `${key}: "${value.replace(/"/g, '\\"')}"`;
		return `${key}: ${JSON.stringify(value)}`;
	});
	return ["---", ...lines, "---", "", body, ""].join("\n");
}

/**
 * Read all persistent memory entries (regular .md files excluding profile,
 * reflection, and ephemeral entries) with parsed frontmatter and bodies.
 * Unreadable or oversized files are logged and skipped.
 * @param {string} fullPath - Absolute context directory
 * @returns {Promise<Array<{ filename: string, filepath: string, frontmatter: Object, body: string, mtime: number }>>} Entries
 */
async function listPersistentEntries(fullPath) {
	const dirents = await readdir(fullPath, { withFileTypes: true });
	const names = dirents
		.filter(
			(d) =>
				d.isFile() &&
				d.name.endsWith(".md") &&
				d.name !== PROFILE_FILENAME &&
				d.name !== REFLECTION_FILENAME,
		)
		.map((d) => d.name);
	const entries = await mapInBatches(names, READ_CONCURRENCY, async (filename) => {
		const filepath = join(fullPath, filename);
		try {
			const file = await readMemoryFile(filepath);
			if (!file) return null;
			if (isEphemeralFile(filename, file.frontmatter)) return null;
			const mtime = (await stat(filepath)).mtimeMs;
			return { filename, filepath, frontmatter: file.frontmatter, body: file.content, mtime };
		} catch (err) {
			logger.warn(`[consolidate] Skipping ${filename}: ${err.message}`);
			return null;
		}
	});
	return entries.filter(Boolean);
}

/**
 * Effective age of an entry: frontmatter timestamp when valid, else mtime.
 * @param {Object} entry - A persistent entry
 * @returns {number} Epoch milliseconds of the entry's effective time
 */
function effectiveTime(entry) {
	return toMillis(entry.frontmatter.timestamp) ?? entry.mtime;
}

/**
 * Remove a file, tolerating concurrent deletion.
 * @param {string} filepath - File to remove
 * @returns {Promise<boolean>} True when the file was removed
 */
async function removeFile(filepath) {
	try {
		await unlink(filepath);
		return true;
	} catch (err) {
		if (err.code !== "ENOENT") {
			logger.warn(`[consolidate] Failed to remove ${filepath}: ${err.message}`);
		}
		return false;
	}
}

/**
 * Consolidate persistent memory entries in the context directory: dedupe
 * identical bodies (newest kept), conservatively resolve same-title conflicts
 * (newest kept, conflict recorded), prune entries older than the retention
 * window, and promote entries refreshed within the promotion window by
 * refreshing their `consolidated_at` frontmatter.
 *
 * Entry content is treated as opaque data and never interpreted. Protected
 * files (profile.md, reflection.md) and ephemeral entries are never touched.
 * All file operations are contained to the resolved context directory.
 *
 * @param {string} contextDir - Context directory (relative or absolute inside cwd)
 * @param {Object} [options] - Consolidation options
 * @param {number} [options.retentionDays=90] - Maximum entry age in days (finite, >= 0)
 * @param {number} [options.promotionWindowDays=7] - Promotion window in days (finite, >= 0)
 * @param {Date} [options.now] - Current date for deterministic testing
 * @param {string} [cwdParam] - Base directory (defaults to the configured cwd)
 * @returns {Promise<{ scanned: number, merged: string[], pruned: string[], promoted: string[], conflicts: Array<{ title: string, kept: string, removed: string }> }>} Audit report
 * @throws {RangeError} When retentionDays or promotionWindowDays is not a finite non-negative number
 */
export async function consolidateMemory(contextDir, options = {}, cwdParam) {
	const retentionDays =
		options.retentionDays === undefined ? DEFAULT_RETENTION_DAYS : options.retentionDays;
	const promotionWindowDays =
		options.promotionWindowDays === undefined
			? DEFAULT_PROMOTION_WINDOW_DAYS
			: options.promotionWindowDays;
	if (!Number.isFinite(retentionDays) || retentionDays < 0) {
		throw new RangeError("consolidateMemory: retentionDays must be a finite non-negative number");
	}
	if (!Number.isFinite(promotionWindowDays) || promotionWindowDays < 0) {
		throw new RangeError(
			"consolidateMemory: promotionWindowDays must be a finite non-negative number",
		);
	}
	let now;
	if (options.now === undefined) {
		now = new Date();
	} else if (options.now instanceof Date) {
		now = options.now;
	} else {
		now = new Date(options.now);
	}
	if (Number.isNaN(now.getTime())) {
		throw new RangeError("consolidateMemory: invalid 'now' date");
	}

	const report = { scanned: 0, merged: [], pruned: [], promoted: [], conflicts: [] };
	const fullPath = resolveContextDir(contextDir, cwdParam ?? loadConfig().cwd);

	let entries;
	try {
		entries = await listPersistentEntries(fullPath);
	} catch (err) {
		const level = err.code === "ENOENT" ? "debug" : "warn";
		logger[level](`[consolidate] Cannot read directory ${contextDir}: ${err.message}`);
		return report;
	}
	report.scanned = entries.length;
	if (entries.length === 0) return report;

	const nowMs = now.getTime();
	const retentionCutoff = nowMs - retentionDays * DAY_MS;
	const promotionCutoff = nowMs - promotionWindowDays * DAY_MS;
	const removed = new Set();

	// 1. Dedupe: identical normalized bodies — newest kept, older pruned.
	const byBody = new Map();
	for (const entry of entries) {
		const key = normalizeBody(entry.body);
		if (!key) continue;
		const group = byBody.get(key) ?? [];
		group.push(entry);
		byBody.set(key, group);
	}
	for (const group of byBody.values()) {
		if (group.length < 2) continue;
		group.sort((a, b) => effectiveTime(b) - effectiveTime(a));
		const [keeper, ...losers] = group;
		for (const loser of losers) {
			if (await removeFile(loser.filepath)) {
				removed.add(loser.filepath);
				report.merged.push(loser.filename);
				logger.info(`[consolidate] Merged duplicate ${loser.filename} into ${keeper.filename}`);
			}
		}
	}

	// 2. Conflicts: same title, different bodies — newest kept, both recorded.
	const survivors = entries.filter((e) => !removed.has(e.filepath));
	const byTitle = new Map();
	for (const entry of survivors) {
		const key = titleKey(entry.frontmatter, entry.filename);
		const group = byTitle.get(key) ?? [];
		group.push(entry);
		byTitle.set(key, group);
	}
	for (const group of byTitle.values()) {
		if (group.length < 2) continue;
		const bodies = new Set(group.map((e) => normalizeBody(e.body)));
		if (bodies.size < 2) continue;
		group.sort((a, b) => effectiveTime(b) - effectiveTime(a));
		const [keeper, ...losers] = group;
		for (const loser of losers) {
			if (await removeFile(loser.filepath)) {
				removed.add(loser.filepath);
				report.pruned.push(loser.filename);
				report.conflicts.push({
					title: String(keeper.frontmatter.title ?? keeper.filename),
					kept: keeper.filename,
					removed: loser.filename,
				});
				logger.info(
					`[consolidate] Conflict on title "${keeper.frontmatter.title ?? keeper.filename}": ` +
						`kept ${keeper.filename}, removed ${loser.filename}`,
				);
			}
		}
	}

	// 3. Prune stale entries past the retention window.
	for (const entry of survivors) {
		if (removed.has(entry.filepath)) continue;
		if (effectiveTime(entry) < retentionCutoff) {
			if (await removeFile(entry.filepath)) {
				removed.add(entry.filepath);
				report.pruned.push(entry.filename);
				logger.info(`[consolidate] Pruned stale entry ${entry.filename}`);
			}
		}
	}

	// 4. Promote entries refreshed within the promotion window.
	const isoNow = now.toISOString();
	for (const entry of survivors) {
		if (removed.has(entry.filepath)) continue;
		if (effectiveTime(entry) < promotionCutoff) continue;
		try {
			const frontmatter = { ...entry.frontmatter, consolidated_at: isoNow };
			await writeFileAtomic(entry.filepath, serializeFile(frontmatter, entry.body));
			report.promoted.push(entry.filename);
			logger.info(`[consolidate] Promoted ${entry.filename}`);
		} catch (err) {
			logger.warn(`[consolidate] Failed to promote ${entry.filename}: ${err.message}`);
		}
	}

	logger.info(
		`[consolidate] Run complete: scanned=${report.scanned} merged=${report.merged.length} ` +
			`pruned=${report.pruned.length} promoted=${report.promoted.length} ` +
			`conflicts=${report.conflicts.length}`,
	);
	return report;
}
