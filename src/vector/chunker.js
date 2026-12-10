import { readFile, stat } from "node:fs/promises";
import { getDefaultMaxFileSize, hasNullBytes, isBinaryPath, isSecretFile } from "./fileFilters.js";
import { LOCAL_MODEL_ID } from "./embedder.js";
import { logger } from "../shared/logger.js";

/**
 * Token budget per chunk. The embedding model (`Xenova/all-MiniLM-L6-v2`) has
 * `model_max_length` 512; 384 leaves headroom so a chunk is never truncated.
 */
export const DEFAULT_TOKEN_BUDGET = 384;

/** Token budget for the overlap region carried between consecutive chunks. */
export const DEFAULT_TOKEN_OVERLAP = 32;

/** @type {Promise<Function>|null} Cached tokenizer promise, cleared on failure. */
let tokenizerPromise = null;

/**
 * Load the tokenizer for the embedding model. Cached across calls; cleared on
 * failure so a later call can retry.
 *
 * @returns {Promise<Function>} Tokenizer callable
 */
async function getTokenizer() {
	tokenizerPromise ??= (async () => {
		const { AutoTokenizer } = await import("@xenova/transformers");
		return AutoTokenizer.from_pretrained(LOCAL_MODEL_ID);
	})().catch((err) => {
		tokenizerPromise = null;
		throw new Error(
			`Failed to load tokenizer for ${LOCAL_MODEL_ID}: ${err?.message}. ` +
				"Chunking requires the tokenizer; falling back to line-based splitting would " +
				"silently truncate chunks, so this is fatal.",
			{ cause: err },
		);
	});
	return tokenizerPromise;
}

/**
 * Count tokens in a string using the model's tokenizer.
 *
 * @param {Function} tokenizer - Tokenizer callable
 * @param {string} text - Text to count
 * @returns {number} Token count
 */
function countTokens(tokenizer, text) {
	if (!text) return 0;
	return tokenizer(text).input_ids.dims[1] ?? 0;
}

/**
 * Split source file content into chunks bounded by a token budget.
 *
 * Chunks are sized in tokens, not lines, so that no chunk exceeds the embedding
 * model's context window and nothing is silently truncated. Token offsets are
 * mapped back to source line numbers for `lineStart`/`lineEnd`. Chunks whose
 * content is empty after trimming are not emitted.
 *
 * @param {string} filePath - Path to the source file
 * @param {string} content - Full file content
 * @param {object} [options] - Chunking options
 * @param {number} [options.tokenBudget=384] - Maximum tokens per chunk (> 0)
 * @param {number} [options.tokenOverlap=32] - Overlap tokens between chunks (0 <= overlap < tokenBudget)
 * @param {Function} [options.tokenizer] - Tokenizer callable (injected for tests)
 * @returns {Promise<Array<{filePath: string, lineStart: number, lineEnd: number, content: string}>>}
 */
export async function chunkContentTokens(filePath, content, options = {}) {
	const {
		tokenBudget = DEFAULT_TOKEN_BUDGET,
		tokenOverlap = DEFAULT_TOKEN_OVERLAP,
		tokenizer: injected,
	} = options;

	if (!Number.isInteger(tokenBudget) || tokenBudget <= 0) {
		throw new RangeError(`tokenBudget must be a positive integer, got ${tokenBudget}`);
	}
	if (!Number.isInteger(tokenOverlap) || tokenOverlap < 0 || tokenOverlap >= tokenBudget) {
		throw new RangeError(
			`tokenOverlap must be an integer with 0 <= overlap < tokenBudget, got ${tokenOverlap}`,
		);
	}

	if (!content || content.length === 0) {
		return [];
	}

	const tokenizer = injected ?? (await getTokenizer());

	const lines = content.split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));
	if (lines.length > 1 && lines[lines.length - 1] === "") {
		lines.pop();
	}
	const totalLines = lines.length;
	if (totalLines === 0) return [];

	// Cumulative token count per line boundary, so a token offset can be mapped
	// back to a line without re-tokenizing.
	/** @type {number[]} */
	const lineEndTokens = Array.from({ length: totalLines });
	let running = 0;
	for (let i = 0; i < totalLines; i++) {
		running += countTokens(tokenizer, lines[i]) + 1; // +1 for the newline
		lineEndTokens[i] = running;
	}

	/**
	 * Find the last line index whose cumulative token count is <= target.
	 * @param {number} target - Token target
	 * @returns {number} Inclusive line index
	 */
	const lineForTokens = (target) => {
		let lo = 0;
		let hi = totalLines - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (lineEndTokens[mid - 1] <= target) lo = mid;
			else hi = mid - 1;
		}
		return lo;
	};

	const chunks = [];
	let startLine = 0;

	while (startLine < totalLines) {
		const startTokens = startLine === 0 ? 0 : lineEndTokens[startLine - 1];
		const endTokens = startTokens + tokenBudget;

		// Extend to the last line that fits the budget.
		let endLine = lineForTokens(endTokens);
		if (endLine < startLine) endLine = startLine;

		// A single line can exceed the budget on its own; emit it whole rather
		// than dropping it, since splitting mid-line would corrupt the source map.
		const end = Math.min(endLine + 1, totalLines);
		const text = lines.slice(startLine, end).join("\n");

		if (text.trim().length > 0) {
			chunks.push({
				filePath,
				lineStart: startLine + 1,
				lineEnd: end,
				content: text,
			});
		}

		if (end >= totalLines) break;

		// Next chunk starts back by the overlap so the boundary text is embedded
		// in both chunks. The overlap sits at the *front* of the next chunk's
		// window, so it survives the model's context limit.
		const overlapStartTokens = Math.max(0, endTokens - tokenOverlap);
		let nextStart = lineForTokens(overlapStartTokens);
		if (nextStart <= startLine) nextStart = startLine + 1;
		startLine = Math.min(nextStart, totalLines);
	}

	return chunks;
}

/**
 * Chunk a file from disk, skipping binary/secret files and files exceeding the size limit.
 *
 * @param {string} filePath - Absolute path to the file
 * @param {object} [options] - Chunking options
 * @param {number} [options.tokenBudget] - Maximum tokens per chunk
 * @param {number} [options.tokenOverlap] - Overlap tokens between chunks
 * @param {number} [options.maxFileSize] - Maximum file size in bytes (default: `vector.maxFileSize`)
 * @param {Function} [options.tokenizer] - Tokenizer callable (injected for tests)
 * @returns {Promise<Array<{filePath: string, lineStart: number, lineEnd: number, content: string}>>}
 */
export async function chunkFile(filePath, options = {}) {
	const {
		tokenBudget = DEFAULT_TOKEN_BUDGET,
		tokenOverlap = DEFAULT_TOKEN_OVERLAP,
		maxFileSize = getDefaultMaxFileSize(),
		tokenizer,
	} = options;

	if (isBinaryPath(filePath) || isSecretFile(filePath)) {
		return [];
	}

	try {
		const stats = await stat(filePath);
		if (stats.size > maxFileSize) {
			return [];
		}
	} catch (err) {
		// File missing or unreadable — skip it, but log so the failure is not silent.
		logger.debug(`Failed to stat ${filePath}: ${err.message}`);
		return [];
	}

	let content;
	try {
		content = await readFile(filePath, "utf-8");
	} catch (err) {
		// File missing or unreadable — skip it, but log so the failure is not silent.
		logger.debug(`Failed to read ${filePath}: ${err.message}`);
		return [];
	}

	if (hasNullBytes(content)) {
		return [];
	}

	return chunkContentTokens(filePath, content, { tokenBudget, tokenOverlap, tokenizer });
}
