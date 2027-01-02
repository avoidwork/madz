import { z } from "zod";

/**
 * Schema for a single vector search project configuration.
 */
const VectorProjectSchema = z.object({
	/** Root directory to scan for source files */
	rootDir: z.string().default("."),
	/** Path to the SQLite vector database file for this project */
	dbPath: z.string(),
	/** Glob patterns for files to include in indexing */
	include: z.array(z.string()).default(["src/**/*.js", "src/**/*.mjs", "src/**/*.cjs"]),
	/** Glob patterns for files to exclude from indexing */
	exclude: z
		.array(z.string())
		.default([
			"node_modules/**",
			".git/**",
			".worktrees/**",
			"coverage/**",
			"dist/**",
			".venv/**",
			".cache/**",
			".next/**",
			".turbo/**",
		]),
	/** Maximum tokens per chunk; sized under the embedding model's 512-token limit */
	tokenBudget: z.number().int().positive().default(384),
	/** Overlap tokens between consecutive chunks, kept inside the embedded window */
	tokenOverlap: z.number().int().min(0).default(32),
	/** Maximum file size in bytes to index; falls back to `vector.maxFileSize` when omitted */
	maxFileSize: z.number().int().positive().optional(),
});

/**
 * Schema for vector search configuration.
 * Top-level embedding model selection, with named project configs
 * each defining their own root directory, database path, and indexing rules.
 */
export const VectorConfigSchema = z.object({
	/** Embedding model provider: "local" (transformers.js) or "openai" */
	model: z.enum(["local", "openai"]).default("local"),
	/** Default search mode: "vector", "fulltext", or "hybrid" */
	searchMode: z.enum(["vector", "fulltext", "hybrid"]).default("hybrid"),
	/** Enable FTS5 full-text indexing (required for fulltext/hybrid search modes) */
	fulltext: z.boolean().default(true),
	/** FTS5 tokenizer configuration (e.g., "porter unicode61", "unicode61", "simple") */
	ftsTokenize: z.string().default("porter unicode61"),
	/** Automatically reindex a project when it is selected from the projects view */
	autoIndexOnSelect: z.boolean().default(false),
	/** Default maximum file size in bytes to index, for projects that don't set their own */
	maxFileSize: z.number().int().positive().default(524288),
	/** Named project configurations */
	projects: z.record(VectorProjectSchema).default({}),
});
