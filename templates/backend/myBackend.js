/**
 * Template custom backend for madz — a fully in-memory BackendProtocolV2
 * implementation.
 *
 * Copy this file into your project (e.g. `backends/myBackend.js`), rename the
 * class, and register it in `config.yaml`:
 *
 *   backends:
 *     mine:
 *       module: ./backends/myBackend.js
 *       route: /mine/
 *
 * Security expectations:
 * - This backend manages its own credentials. madz never reads, stores, or
 *   logs them. If your storage system needs credentials, obtain them here
 *   (e.g. from your own environment variables).
 * - The module path in `backends.<name>.module` must resolve to an existing
 *   file inside an allowed directory (the project root by default). Paths
 *   that escape the allowlist are rejected before import.
 *
 * Protocol contract (BackendProtocolV2 from deepagents):
 * - Required methods: ls, read, readRaw, write, edit, grep, glob.
 * - Optional method: delete.
 * - Every method returns a structured result object (with an `error` field on
 *   failure), never a bare string or a thrown exception for expected failures.
 */

/**
 * A minimal in-memory backend implementing BackendProtocolV2.
 * Files are stored in a Map keyed by absolute path; content is UTF-8 text.
 */
export class MemoryBackend {
	/**
	 * @param {object} [options] - Backend options (unused; kept for parity
	 *   with factory-style backends that accept config).
	 */
	constructor(options = {}) {
		/** @type {Map<string, string>} */
		this.files = new Map();
		/** @type {object} */
		this.options = options;
	}

	/**
	 * List files and directories directly under `path` (non-recursive).
	 * @param {string} path - Absolute directory path.
	 * @returns {{ entries?: Array<{ path: string, is_dir: boolean }>, error?: string }}
	 */
	async ls(path) {
		const prefix = path.endsWith("/") ? path : `${path}/`;
		const entries = [];
		const seen = new Set();
		for (const file of this.files.keys()) {
			if (!file.startsWith(prefix)) continue;
			const rest = file.slice(prefix.length);
			const slash = rest.indexOf("/");
			const name = slash === -1 ? rest : rest.slice(0, slash);
			if (!name || seen.has(name)) continue;
			seen.add(name);
			entries.push({ path: `${prefix}${name}${slash === -1 ? "" : "/"}`, is_dir: slash !== -1 });
		}
		return { entries };
	}

	/**
	 * Read a file's content, paginated by line offset/limit.
	 * @param {string} filePath - Absolute file path.
	 * @param {number} [offset=0] - Line offset (0-indexed).
	 * @param {number} [limit=500] - Maximum lines to return.
	 * @returns {{ content?: string, error?: string }}
	 */
	async read(filePath, offset = 0, limit = 500) {
		const content = this.files.get(filePath);
		if (content === undefined) {
			return { error: `File not found: ${filePath}` };
		}
		const lines = content.split("\n");
		return { content: lines.slice(offset, offset + limit).join("\n") };
	}

	/**
	 * Read a file's raw content as UTF-8 text.
	 * @param {string} filePath - Absolute file path.
	 * @returns {{ content?: string, error?: string }}
	 */
	async readRaw(filePath) {
		const content = this.files.get(filePath);
		if (content === undefined) {
			return { error: `File not found: ${filePath}` };
		}
		return { content };
	}

	/**
	 * Write content to a file, creating or overwriting it.
	 * @param {string} filePath - Absolute file path.
	 * @param {string} content - File content.
	 * @returns {{ path?: string, error?: string }}
	 */
	async write(filePath, content) {
		this.files.set(filePath, content);
		return { path: filePath };
	}

	/**
	 * Edit a file by replacing string occurrences.
	 * @param {string} filePath - Absolute file path.
	 * @param {string} oldString - String to find.
	 * @param {string} newString - Replacement string.
	 * @param {boolean} [replaceAll=false] - Replace all occurrences.
	 * @returns {{ path?: string, occurrences?: number, error?: string }}
	 */
	async edit(filePath, oldString, newString, replaceAll = false) {
		const content = this.files.get(filePath);
		if (content === undefined) {
			return { error: `File not found: ${filePath}` };
		}
		const occurrences = content.split(oldString).length - 1;
		if (occurrences === 0) {
			return { error: `String not found in ${filePath}` };
		}
		const updated = replaceAll
			? content.split(oldString).join(newString)
			: content.replace(oldString, newString);
		this.files.set(filePath, updated);
		return { path: filePath, occurrences: replaceAll ? occurrences : 1 };
	}

	/**
	 * Search file contents for a literal text pattern.
	 * @param {string} pattern - Literal pattern to search for.
	 * @param {string} [path] - Base path to search from.
	 * @param {string} [glob] - Unused in this template.
	 * @param {number} [maxCount] - Cap on total matches returned.
	 * @returns {{ matches?: Array<{ path: string, line: number, content: string }>, truncated?: boolean, error?: string }}
	 */
	async grep(pattern, path, glob, maxCount) {
		void glob;
		const matches = [];
		let truncated = false;
		for (const [file, content] of this.files) {
			if (path && !file.startsWith(path)) continue;
			const lines = content.split("\n");
			for (let i = 0; i < lines.length; i++) {
				if (!lines[i].includes(pattern)) continue;
				if (maxCount !== undefined && matches.length >= maxCount) {
					truncated = true;
					return { matches, truncated };
				}
				matches.push({ path: file, line: i + 1, content: lines[i] });
			}
		}
		return { matches, truncated };
	}

	/**
	 * Match stored file paths against a glob pattern.
	 * Supports `*` (within a segment) and `**` (across segments).
	 * @param {string} globPattern - Glob pattern (e.g. "*.txt", "**\/*.js").
	 * @param {string} [path="/"] - Base path to search from.
	 * @returns {{ entries?: Array<{ path: string, is_dir: boolean }>, error?: string }}
	 */
	async glob(globPattern, path = "/") {
		const regex = globToRegExp(globPattern);
		const entries = [];
		for (const file of this.files.keys()) {
			if (!file.startsWith(path)) continue;
			if (regex.test(file)) {
				entries.push({ path: file, is_dir: false });
			}
		}
		return { entries };
	}

	/**
	 * Delete a file from the in-memory store.
	 * @param {string} filePath - Absolute file path.
	 * @returns {{ path?: string, error?: string }}
	 */
	async delete(filePath) {
		if (!this.files.has(filePath)) {
			return { error: `File not found: ${filePath}` };
		}
		this.files.delete(filePath);
		return { path: filePath };
	}
}

/**
 * Convert a glob pattern to a RegExp. `**` matches across path segments,
 * `*` matches within a segment.
 * @param {string} pattern - Glob pattern.
 * @returns {RegExp} The compiled pattern.
 */
function globToRegExp(pattern) {
	const source = pattern
		.split("**")
		.map((part) => part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))
		.join(".*");
	return new RegExp(`^${source}$`);
}

/**
 * Factory entry point used by the madz backend registry.
 * @param {object} entry - The `backends` config entry for this backend.
 * @returns {MemoryBackend} A new in-memory backend instance.
 */
export function createBackend(entry) {
	return new MemoryBackend(entry ?? {});
}