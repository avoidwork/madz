import { resolve } from "node:path";
import { loadConfig } from "../config/loader.js";
import { indexCodeImpl } from "../tools/code/indexCode.js";

/**
 * Resolve a selected project path to a configured `vector.projects` name by
 * matching the resolved `rootDir`. Both the `/reindex` command and the
 * auto-reindex-on-select path use this resolver so the mapping logic is
 * defined once.
 *
 * @param {object} options - The reindex options
 * @param {string} options.projectPath - The selected project directory path
 * @param {boolean} [options.force=false] - Force a full rebuild, ignoring stored hashes
 * @param {object} [options.vector] - Vector config override (for testing)
 * @returns {Promise<{ok: boolean, name?: string, indexed?: number, skipped?: number, errors?: number, removed?: number, skippedByExclude?: number, message?: string, error?: string}>} Structured reindex result
 */
export async function reindexActiveProject({ projectPath, force = false, vector } = {}) {
	const config = loadConfig();
	const cfg = vector || config.vector || {};
	const projects = cfg.projects || {};

	if (!projectPath) {
		return { ok: false, message: "No active project set." };
	}

	if (Object.keys(projects).length === 0) {
		return {
			ok: false,
			message: "No vector projects configured in config.yaml under vector.projects.",
		};
	}

	// Resolve the selected path and each configured rootDir against config.cwd,
	// then match on the normalized absolute path.
	const target = resolve(config.cwd, projectPath);
	let matchedName = null;
	for (const [name, proj] of Object.entries(projects)) {
		const rootDir = resolve(config.cwd, proj.rootDir || ".");
		if (rootDir === target) {
			matchedName = name;
			break;
		}
	}

	if (!matchedName) {
		return { ok: false, message: `Project "${projectPath}" is not configured for indexing.` };
	}

	const result = await indexCodeImpl(
		{ action: "index", project: matchedName, force },
		{ vector: cfg },
	);

	if (!result.ok) {
		return { ok: false, error: result.error || `Failed to reindex project "${matchedName}".` };
	}

	const summary = result.results?.[0] || {};
	return {
		ok: true,
		name: matchedName,
		indexed: summary.indexed ?? 0,
		skipped: summary.skipped ?? 0,
		errors: summary.errors ?? 0,
		removed: summary.removed ?? 0,
		skippedByExclude: summary.skippedByExclude ?? 0,
		message: `Reindexed project "${matchedName}": ${summary.indexed ?? 0} indexed, ${summary.skipped ?? 0} skipped.`,
	};
}
