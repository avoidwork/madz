import { readdir, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { dump } from "js-yaml";
import { loadConfig } from "../config/loader.js";
import { logger } from "../shared/logger.js";
import { PROFILE_FILENAME, REFLECTION_FILENAME, resolveInsideReal } from "./paths.js";
import { readMemoryFile } from "./reader.js";
import { mapInBatches, writeFileAtomic } from "./fsUtil.js";

const READ_CONCURRENCY = 16;
const DAY_MS = 24 * 60 * 60 * 1000;
const PROTECTED_FILES = new Set([PROFILE_FILENAME, REFLECTION_FILENAME]);
const DEFAULT_RETENTION_DAYS = 90;

/**
 * Normalize a memory body for duplicate comparison: trim, collapse internal
 * whitespace, and lowercase so trivial formatting differences still match.
 * @param {string} body - Raw entry body
 * @returns {string} The normalized key
 */
function normalizeBody(body) {
	return String(body ?? "")
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase();
}

/**
 * Normalize a frontmatter title for conflict grouping. Missing or non-string
 * titles normalize to the empty string (entries without titles never conflict).
 * @param {Object} frontmatter - Parsed frontmatter
 * @returns {string} The normalized title key
 */
function normalizeTitle(frontmatter) {
	const raw = typeof frontmatter.title === "string" ? frontmatter.title : "";
	return raw.trim().replace(/\s+/g, " ").toLowerCase();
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
 * Serialize one entry back to a markdown file with YAML frontmatter, adding
 * consolidation provenance keys. Reserved writer keys are not duplicated.
 * @param {Object} frontmatter - Parsed frontmatter of the keeper entry
 * @param {string} body - Entry body
 * @param {string[]} sources - Filenames consolidated into this entry
 * @param {string} consolidatedAt - ISO timestamp of the consolidation run
 * @returns {string} The full file content
 */
function serializeEntry(frontmatter, body, sources, consolidatedAt) {
	const fm = { ...frontmatter, consolidatedFrom: sources, consolidatedAt };
	const yamlText = dump(fm, { lineWidth: -1, noRefs: true });
	return ["---", yamlText.trimEnd(), "---", "", body, ""].join("\n");
}

/**
 * List candidate memory files (regular .md files excluding protected files)
 * with their mtimes. Entries whose names contain path separators are skipped
 * with a warning (poisoning defense); stat failures are logged and skipped.
 * @param {string} fullPath - Absolute context directory
 * @returns {Promise<Array<{ filename: string, filepath: string, mtime: number }>>} Candidates
 */
async function listCandidates(fullPath) {
	const dirents = await readdir(fullPath, { withFileTypes: true });
	const names = dirents
		.filter(
			(d) =>
				d.isFile() &&
				d.name.endsWith(".md") &&
				!PROTECTED_FILES.has(d.name) &&
				!d.name.includes("/") &&
				!d.name.includes("\\") &&
				!d.name.includes("\0"),
		)
		.map((d) => d.name);
	const entries = await mapInBatches(names, READ_CONCURRENCY, async (filename) => {
		const filepath = join(fullPath, filename);
		try {
			return { filename, filepath, mtime: (await stat(filepath)).mtimeMs };
		} catch (err) {
			if (err.code !== "ENOENT")
				logger.warn(`[consolidation] Failed to stat ${filename}: ${err.message}`);
			return null;
		}
	});
	return entries.filter(Boolean);
}

/**
 * Read all candidate entries, logging and skipping unreadable files.
 * @param {Array<{ filename: string, filepath: string, mtime: number }>} candidates - Listed files
 * @returns {Promise<Array<{ filename: string, filepath: string, mtime: number, frontmatter: Object, content: string }>>} Read entries
 */
async function readEntries(candidates) {
	const read = await mapInBatches(candidates, READ_CONCURRENCY, async (c) => {
		try {
			const file = await readMemoryFile(c.filepath);
			return file ? { ...c, frontmatter: file.frontmatter, content: file.content } : null;
		} catch (err) {
			logger.warn(`[consolidation] Failed to read ${c.filename}: ${err.message}`);
			return null;
		}
	});
	return read.filter(Boolean);
}

/**
 * Effective age of an entry: frontmatter timestamp when valid, else mtime.
 * @param {{ frontmatter: Object, mtime: number }} entry - Entry
 * @returns {number} Epoch milliseconds
 */
function effectiveTime(entry) {
	return toMillis(entry.frontmatter.timestamp) ?? entry.mtime;
}

/**
 * Group entries by a key function, preserving insertion order.
 * @param {Array} entries - Entries to group
 * @param {(entry: *) => string} keyFn - Grouping key function
 * @returns {Map<string, Array>} Keyed groups
 */
function groupBy(entries, keyFn) {
	const groups = new Map();
	for (const entry of entries) {
		const key = keyFn(entry);
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(entry);
	}
	return groups;
}

/**
 * Merge one duplicate/conflict group: rewrite the keeper with provenance
 * frontmatter, then remove the superseded files (write-then-delete ordering
 * so a mid-run failure loses nothing).
 * @param {Array} group - Entries in the group (any order)
 * @param {string} action - Audit action label ("merged" or "promoted")
 * @param {string} consolidatedAt - ISO timestamp of the run
 * @returns {Promise<{ keeper: Object, removed: string[] }>} Result
 */
async function mergeGroup(group, action, consolidatedAt) {
	const sorted = [...group].sort((a, b) => effectiveTime(b) - effectiveTime(a));
	const keeper = sorted[0];
	const sources = sorted.map((e) => e.filename);
	const content = serializeEntry(keeper.frontmatter, keeper.content, sources, consolidatedAt);
	await writeFileAtomic(keeper.filepath, content);
	const removed = [];
	for (const entry of sorted.slice(1)) {
		try {
			await unlink(entry.filepath);
			removed.push(entry.filename);
		} catch (err) {
			if (err.code !== "ENOENT")
				logger.warn(`[consolidation] Failed to remove ${entry.filename}: ${err.message}`);
		}
	}
	logger.info(
		`[consolidation] ${action}: keeper="${keeper.filename}" sources=[${sources.join(", ")}] removed=[${removed.join(", ")}]`,
	);
	return { keeper, removed };
}

/**
 * Consolidate the memory context directory: merge duplicate entries (identical
 * normalized bodies), resolve conflicts (same normalized title, different
 * bodies — newest wins with provenance), and prune entries older than the
 * retention window. Protected files (profile.md, reflection.md) are never
 * touched. Every action is logged through the structured logger; entry bodies
 * are never logged. All filesystem operations are contained inside the
 * resolved context directory (PathContainmentError on escape).
 * @param {object} [options] - Options
 * @param {string} [options.contextDir] - Context directory (defaults to config memory.contextDir)
 * @param {string} [options.cwd] - Base directory (defaults to config cwd)
 * @param {Date} [options.now] - Current time (defaults to new Date(); injectable for tests)
 * @param {number} [options.retentionDays] - Retention window in days (defaults to config, then 90)
 * @returns {Promise<{ scanned: number, merged: number, pruned: number, kept: number }>} Run summary
 * @throws {import("./paths.js").PathContainmentError} When the directory escapes the base
 */
export async function consolidateMemory(options = {}) {
	const config = loadConfig();
	const contextDir = options.contextDir ?? config.memory?.contextDir ?? "memory/context/";
	const base = options.cwd ?? config.cwd;
	const now = options.now ?? new Date();
	const retentionDays =
		options.retentionDays ?? config.memory?.consolidation?.retentionDays ?? DEFAULT_RETENTION_DAYS;
	const consolidatedAt = now.toISOString();
	const cutoff = now.getTime() - retentionDays * DAY_MS;

	const fullPath = await resolveInsideReal(base, contextDir);

	let candidates;
	try {
		candidates = await listCandidates(fullPath);
	} catch (err) {
		if (err.code === "ENOENT") {
			logger.debug(`[consolidation] Directory not found: ${fullPath}`);
			return { scanned: 0, merged: 0, pruned: 0, kept: 0 };
		}
		throw err;
	}

	const entries = await readEntries(candidates);
	const scanned = entries.length;
	let merged = 0;
	let pruned = 0;

	// 1. Duplicate merge: identical normalized bodies collapse to the newest entry.
	const byBody = groupBy(entries, (e) => normalizeBody(e.content));
	const afterDuplicates = [];
	for (const group of byBody.values()) {
		if (group.length > 1) {
			const { keeper, removed } = await mergeGroup(group, "merged", consolidatedAt);
			merged += removed.length;
			afterDuplicates.push(keeper);
		} else {
			afterDuplicates.push(group[0]);
		}
	}

	// 2. Conflict resolution: same normalized title, different bodies.
	const byTitle = groupBy(
		afterDuplicates.filter((e) => normalizeTitle(e.frontmatter) !== ""),
		(e) => normalizeTitle(e.frontmatter),
	);
	const untitled = afterDuplicates.filter((e) => normalizeTitle(e.frontmatter) === "");
	const afterConflicts = [...untitled];
	for (const group of byTitle.values()) {
		if (group.length > 1) {
			const { keeper, removed } = await mergeGroup(group, "promoted", consolidatedAt);
			merged += removed.length;
			afterConflicts.push(keeper);
		} else {
			afterConflicts.push(group[0]);
		}
	}

	// 3. Retention prune: entries older than the retention window.
	const kept = [];
	for (const entry of afterConflicts) {
		if (effectiveTime(entry) < cutoff) {
			try {
				await unlink(entry.filepath);
				pruned++;
				logger.info(
					`[consolidation] pruned: file="${entry.filename}" age exceeds ${retentionDays} days`,
				);
			} catch (err) {
				if (err.code !== "ENOENT")
					logger.warn(`[consolidation] Failed to prune ${entry.filename}: ${err.message}`);
				kept.push(entry);
			}
		} else {
			kept.push(entry);
		}
	}

	logger.info(
		`[consolidation] summary: scanned=${scanned} merged=${merged} pruned=${pruned} kept=${kept.length}`,
	);
	return { scanned, merged, pruned, kept: kept.length };
}
