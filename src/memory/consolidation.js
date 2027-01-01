import { readdir, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dump } from "js-yaml";
import { readMemoryFile } from "./reader.js";
import { PROFILE_FILENAME, REFLECTION_FILENAME } from "./paths.js";
import { mapInBatches } from "./fsUtil.js";
import { logger } from "../shared/logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const READ_CONCURRENCY = 16;
const PROTECTED_FILES = new Set([PROFILE_FILENAME, REFLECTION_FILENAME]);
const EPHEMERAL_PREFIX = "ephemeral-";

/**
 * Determine if a file is ephemeral based on filename or frontmatter.
 * @param {string} filename - The memory file name
 * @param {Object} frontmatter - Parsed frontmatter
 * @returns {boolean} Whether the file is ephemeral
 */
function isEphemeral(filename, frontmatter) {
	return frontmatter?.ephemeral === true || filename.startsWith(EPHEMERAL_PREFIX);
}

/**
 * Read all memory entries from a directory, returning parsed metadata.
 * @param {string} dirPath - Absolute directory path
 * @returns {Promise<Array<{ filename: string, filepath: string, mtime: number, frontmatter: Object, body: string }>>}
 */
async function readAllEntries(dirPath) {
	let files;
	try {
		files = await readdir(dirPath);
	} catch (err) {
		const level = err.code === "ENOENT" ? "debug" : "warn";
		logger[level](`[consolidation] Cannot read directory: ${err.message}`);
		return [];
	}

	const mdFiles = files.filter((f) => f.endsWith(".md") && !PROTECTED_FILES.has(f));

	const entries = await mapInBatches(mdFiles, READ_CONCURRENCY, async (filename) => {
		const filepath = join(dirPath, filename);
		try {
			const st = await stat(filepath);
			if (!st.isFile()) return null;
			const parsed = await readMemoryFile(filepath);
			if (!parsed) return null;
			return {
				filename,
				filepath,
				mtime: st.mtimeMs,
				frontmatter: parsed.frontmatter,
				body: parsed.content,
			};
		} catch (err) {
			if (err.code !== "ENOENT") {
				logger.warn(`[consolidation] Failed to read ${filename}: ${err.message}`);
			}
			return null;
		}
	});

	return entries.filter(Boolean);
}

/**
 * Deduplicate entries by body content, keeping the most recent.
 * @param {Array} entries - All entries
 * @returns {Promise<{ removed: string[], kept: Array }>} Removed filenames and kept entries
 */
async function dedupe(entries) {
	const groups = new Map();
	for (const entry of entries) {
		const key = entry.body.trim();
		if (!key) continue;
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(entry);
	}

	const removed = [];
	const kept = [];

	for (const [, group] of groups) {
		if (group.length <= 1) {
			kept.push(...group);
			continue;
		}
		// Sort by mtime descending, keep the first (most recent)
		group.sort((a, b) => b.mtime - a.mtime);
		kept.push(group[0]);
		for (let i = 1; i < group.length; i++) {
			try {
				await unlink(group[i].filepath);
				logger.info(`[consolidation] dedupe: removed ${group[i].filename}`);
				removed.push(group[i].filename);
			} catch (err) {
				if (err.code !== "ENOENT") {
					logger.warn(
						`[consolidation] dedupe: failed to remove ${group[i].filename}: ${err.message}`,
					);
				}
			}
		}
	}

	// Add entries with empty body to kept (they weren't grouped)
	for (const entry of entries) {
		if (!entry.body.trim() && !removed.includes(entry.filename)) {
			kept.push(entry);
		}
	}

	return { removed, kept };
}

/**
 * Prune ephemeral entries older than retentionDays.
 * @param {Array} entries - Entries after dedupe
 * @param {number} retentionDays - Maximum age in days
 * @param {Date} now - Current time
 * @returns {Promise<{ removed: string[], kept: Array }>}
 */
async function prune(entries, retentionDays, now) {
	const cutoff = now.getTime() - retentionDays * DAY_MS;
	const removed = [];
	const kept = [];

	for (const entry of entries) {
		if (isEphemeral(entry.filename, entry.frontmatter) && entry.mtime < cutoff) {
			try {
				await unlink(entry.filepath);
				logger.info(`[consolidation] prune: removed ${entry.filename}`);
				removed.push(entry.filename);
			} catch (err) {
				if (err.code !== "ENOENT") {
					logger.warn(`[consolidation] prune: failed to remove ${entry.filename}: ${err.message}`);
				}
			}
		} else {
			kept.push(entry);
		}
	}

	return { removed, kept };
}

/**
 * Promote ephemeral entries whose title appears ≥2 times within promotionWindowDays.
 * @param {Array} entries - Entries after prune
 * @param {number} promotionWindowDays - Window in days for counting confirmations
 * @param {Date} now - Current time
 * @returns {Promise<{ promoted: string[], kept: Array }>}
 */
async function promote(entries, promotionWindowDays, now) {
	const windowStart = now.getTime() - promotionWindowDays * DAY_MS;

	// Count title occurrences within the window
	const titleCounts = new Map();
	for (const entry of entries) {
		const title = entry.frontmatter?.title;
		if (!title) continue;
		if (entry.mtime < windowStart) continue;
		titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
	}

	const promoted = [];
	const kept = [];

	for (const entry of entries) {
		const title = entry.frontmatter?.title;
		if (
			isEphemeral(entry.filename, entry.frontmatter) &&
			title &&
			entry.mtime >= windowStart &&
			(titleCounts.get(title) || 0) >= 2
		) {
			// Rewrite frontmatter to remove ephemeral flag
			try {
				const fm = { ...entry.frontmatter };
				delete fm.ephemeral;
				const yamlText = dump(fm, { lineWidth: -1, noRefs: true });
				const content = ["---", yamlText.trimEnd(), "---", "", entry.body, ""].join("\n");
				await writeFile(entry.filepath, content, "utf-8");
				logger.info(`[consolidation] promote: promoted ${entry.filename}`);
				promoted.push(entry.filename);
			} catch (err) {
				logger.warn(`[consolidation] promote: failed to promote ${entry.filename}: ${err.message}`);
			}
		}
		kept.push(entry);
	}

	return { promoted, kept };
}

/**
 * Run the consolidation pass on a memory directory.
 * Performs dedupe, prune, and promote operations sequentially.
 * @param {string} directory - Absolute path to the memory directory
 * @param {Object} [options] - Options
 * @param {number} [options.retentionDays=90] - Days before ephemeral entries are pruned
 * @param {number} [options.promotionWindowDays=7] - Days for promotion confirmation window
 * @param {Date} [options.now] - Current time (for testing)
 * @returns {Promise<{ deduped: number, pruned: number, promoted: number }>} Summary of operations
 */
export async function consolidate(directory, options = {}) {
	const { retentionDays = 90, promotionWindowDays = 7, now = new Date() } = options;

	const entries = await readAllEntries(directory);
	if (entries.length === 0) {
		return { deduped: 0, pruned: 0, promoted: 0 };
	}

	// Step 1: Dedupe
	const dedupeResult = await dedupe(entries);

	// Step 2: Prune
	const pruneResult = await prune(dedupeResult.kept, retentionDays, now);

	// Step 3: Promote
	const promoteResult = await promote(pruneResult.kept, promotionWindowDays, now);

	return {
		deduped: dedupeResult.removed.length,
		pruned: pruneResult.removed.length,
		promoted: promoteResult.promoted.length,
	};
}
