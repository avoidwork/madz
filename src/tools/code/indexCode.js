import { z } from "zod";
import { Piscina } from "piscina";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { loadConfig } from "../../config/loader.js";

const config = loadConfig();
const vectorConfig = config.vector || {};

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Piscina worker pool for the indexCode tool.
 *
 * Runs the indexing work (scan, chunk, embed, store) off the main event loop.
 * The worker entry file (`src/vector/indexerWorker.js`) accepts plain project
 * config and creates the vector store + embedder internally, since those
 * instances wrap native handles that are not structured-cloneable across
 * worker threads.
 */
export const pool = new Piscina({
	filename: join(__dirname, "../../vector/indexerWorker.js"),
});

/**
 * Index project source code for vector search.
 *
 * Scans, chunks, embeds, and stores source files for one or all configured
 * projects. Runs incrementally — only processes changed files unless force is set.
 * The indexing work is dispatched to a Piscina worker pool to avoid blocking the
 * main event loop. Independent projects are indexed concurrently, since each
 * writes to its own database; the worker still serializes jobs per dbPath.
 *
 * @param {z.infer<typeof CodeIndexSchema>} input - The tool input
 * @param {object} [options] - Runtime options for test injection
 * @param {object} [options.vector] - Vector config override (for testing)
 * @returns {Promise<{ok: boolean, results?: Array<object>, error?: string}>} Structured indexing results
 */
export async function indexCodeImpl(input, options = {}) {
	const cfg = options.vector || vectorConfig;
	const projects = cfg.projects || {};

	if (Object.keys(projects).length === 0) {
		return {
			ok: false,
			error: "No vector projects configured in config.yaml under vector.projects.",
		};
	}

	const projectNames = input.project ? [input.project] : Object.keys(projects);

	// Index projects concurrently — different databases, no contention. Per-project
	// errors are captured so one failure does not block the others.
	const results = await Promise.all(
		projectNames.map(async (name) => {
			const proj = projects[name];
			if (!proj) {
				return { name, error: `Project "${name}" not found in config.` };
			}

			const started = Date.now();
			try {
				const result = await pool.run({
					// Resolve against the original working directory, not process.cwd(), which
					// the TUI changes when switching projects.
					dbPath: resolve(config.cwd, proj.dbPath),
					rootDir: resolve(config.cwd, proj.rootDir || "."),
					include: proj.include || ["src/**/*.js", "src/**/*.mjs", "src/**/*.cjs"],
					exclude: proj.exclude || [
						"node_modules/**",
						".git/**",
						".worktrees/**",
						"coverage/**",
						"dist/**",
						".venv/**",
						".cache/**",
						".next/**",
						".turbo/**",
					],
					maxFileSize: proj.maxFileSize || cfg.maxFileSize,
					tokenBudget: proj.tokenBudget ?? 384,
					tokenOverlap: proj.tokenOverlap ?? 32,
					force: input.force || false,
					model: cfg.model || "local",
					openaiApiKey: cfg.openaiApiKey || options.openaiApiKey,
					fulltext: cfg.fulltext !== false,
					ftsTokenize: cfg.ftsTokenize || "porter unicode61",
				});

				return {
					name,
					indexed: result.indexed,
					skipped: result.skipped,
					errors: result.errors,
					removed: result.removed ?? 0,
					skippedByExclude: result.skippedByExclude ?? 0,
					elapsedMs: Date.now() - started,
				};
			} catch (err) {
				return { name, error: err.message, elapsedMs: Date.now() - started };
			}
		}),
	);

	return { ok: true, results };
}

/**
 * Zod schema for the `code` tool's `index` action.
 *
 * @type {z.ZodObject}
 */
export const CodeIndexSchema = z.object({
	action: z.literal("index").describe("Index project source code for vector search"),
	project: z
		.string()
		.optional()
		.describe(
			"Project name to index (as configured in vector.projects). Indexes all projects if omitted.",
		),
	force: z
		.boolean()
		.default(false)
		.describe("Force re-index all files, ignoring the stored content hashes and stat snapshots"),
});
