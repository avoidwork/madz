/**
 * Compiled-graph subagent support (#2869).
 *
 * Loads pre-compiled LangGraph graphs from the `compiledGraphs` config
 * section, wraps each as a deepagents `CompiledSubAgent` definition
 * (`{ name, description, runnable, mode? }`), and hands them to the
 * orchestrator alongside the declarative and async subagent definitions.
 *
 * Security: import paths are validated against the project root before the
 * dynamic import — traversal, absolute escapes, bare package specifiers, and
 * built-in module specifiers are rejected (OWASP arbitrary-code-execution
 * defense). Per-graph failures are logged and skipped; startup never crashes
 * because of one bad entry.
 */

import { isAbsolute, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { realpathSync } from "node:fs";
import { logger } from "../shared/logger.js";

// File extensions accepted for graph modules. Directory-index resolution is
// deliberately not supported — the path must name a concrete module file.
const ALLOWED_EXTENSIONS = [".js", ".mjs"];

/**
 * Validate a configured graph import path and resolve it to an absolute file
 * URL inside the project root.
 *
 * Rejection rules:
 * - `node:`-prefixed and other bare specifiers (no path separator, no `./`
 *   or `../` prefix) are rejected — only project-local files are importable.
 * - The resolved path must end in an allowed extension (`.js`, `.mjs`).
 * - The real (symlink-resolved) path must stay inside the project root.
 *
 * @param {string} graphPath - The configured `path` value from a
 *   `compiledGraphs` entry
 * @param {string} projectRoot - Absolute path of the project root
 * @returns {{ ok: true, url: string } | { ok: false, reason: string }}
 *   The importable file URL, or a rejection reason for logging
 */
export function validateGraphPath(graphPath, projectRoot) {
	if (typeof graphPath !== "string" || graphPath.length === 0) {
		return { ok: false, reason: "path is empty" };
	}
	if (graphPath.startsWith("node:")) {
		return { ok: false, reason: "built-in module specifiers are not allowed" };
	}
	const isRelative = graphPath.startsWith("./") || graphPath.startsWith("../");
	const hasSeparator = graphPath.includes("/");
	if (!isRelative && !hasSeparator) {
		return {
			ok: false,
			reason: "bare package specifiers are not allowed — use a project-local file path",
		};
	}
	if (!ALLOWED_EXTENSIONS.some((ext) => graphPath.endsWith(ext))) {
		return {
			ok: false,
			reason: `path must end in one of: ${ALLOWED_EXTENSIONS.join(", ")}`,
		};
	}

	const root = resolve(projectRoot);
	const candidate = isAbsolute(graphPath) ? resolve(graphPath) : resolve(root, graphPath);
	// Symlink containment: resolve the real path before the containment check
	// so a symlinked path pointing outside the root is rejected.
	let realCandidate;
	try {
		realCandidate = realpathSync(candidate);
	} catch {
		return { ok: false, reason: `path does not exist: ${graphPath}` };
	}
	const realRoot = realpathSync(root);
	if (realCandidate !== realRoot && !realCandidate.startsWith(realRoot + sep)) {
		return { ok: false, reason: "path resolves outside the project root" };
	}

	return { ok: true, url: pathToFileURL(realCandidate).href };
}

/**
 * Load and compile the graphs configured in the `compiledGraphs` section.
 *
 * For each entry: validate the import path, dynamically import the module,
 * resolve the named export, and compile it. A LangGraph state graph (an
 * export exposing `.compile()`) is compiled; an already-compiled runnable
 * (an export exposing `.invoke()`) is accepted as-is. Any per-graph failure
 * — invalid path, missing module, missing export, compile error — is logged
 * as a warning and the entry is skipped.
 *
 * @param {Object} config - Resolved config object (reads `compiledGraphs`
 *   and `appPath`)
 * @returns {Promise<Array<{ name: string, entry: Object, runnable: Object }>>}
 *   Successfully loaded graphs, each paired with its config entry
 */
export async function loadCompiledGraphs(config) {
	const entries = config?.compiledGraphs ?? {};
	const projectRoot = resolve(config?.appPath || process.cwd());
	const loaded = [];

	for (const [name, entry] of Object.entries(entries)) {
		const validation = validateGraphPath(entry.path, projectRoot);
		if (!validation.ok) {
			logger.warn(
				{ compiledGraph: name, path: entry.path, reason: validation.reason },
				`[compiledGraphs] Skipping "${name}": ${validation.reason}`,
			);
			continue;
		}

		let mod;
		try {
			mod = await import(validation.url);
		} catch (err) {
			logger.warn(
				{ compiledGraph: name, path: entry.path, error: err.message },
				`[compiledGraphs] Skipping "${name}": failed to import module`,
			);
			continue;
		}

		const exported = mod?.[entry.name];
		if (exported === undefined || exported === null) {
			logger.warn(
				{ compiledGraph: name, path: entry.path, export: entry.name },
				`[compiledGraphs] Skipping "${name}": module does not export "${entry.name}"`,
			);
			continue;
		}

		let runnable;
		try {
			// Duck-typed compile: a LangGraph state graph exposes `.compile()`;
			// an already-compiled runnable exposes `.invoke()` and is used as-is.
			if (typeof exported.compile === "function") {
				runnable = exported.compile();
			} else if (typeof exported.invoke === "function") {
				runnable = exported;
			} else {
				logger.warn(
					{ compiledGraph: name, path: entry.path, export: entry.name },
					`[compiledGraphs] Skipping "${name}": export "${entry.name}" is neither a state graph nor a compiled runnable`,
				);
				continue;
			}
		} catch (err) {
			logger.warn(
				{ compiledGraph: name, path: entry.path, error: err.message },
				`[compiledGraphs] Skipping "${name}": graph compilation failed`,
			);
			continue;
		}

		logger.info(
			{ compiledGraph: name, path: entry.path },
			`[compiledGraphs] Loaded graph "${name}"`,
		);
		loaded.push({ name, entry, runnable });
	}

	return loaded;
}

/**
 * Build deepagents `CompiledSubAgent` definitions from loaded graphs.
 *
 * Each definition carries the entry's name, a description (configured or
 * generated), the compiled runnable, and the optional `mode`. When the entry
 * configures a `tools` allowlist, the names are validated against the built
 * tool set — unknown names are logged and omitted — and the valid names are
 * surfaced in the description with the same `Tools: ...` convention the
 * declarative subagents use.
 *
 * @param {Array<{ name: string, entry: Object, runnable: Object }>} loaded -
 *   Graphs returned by `loadCompiledGraphs`
 * @param {Object[]} [allTools] - Built tool instances; used to validate the
 *   per-entry `tools` allowlist
 * @returns {Array<{ name: string, description: string, runnable: Object, mode?: string }>}
 *   Compiled subagent definitions (empty when no graphs loaded)
 */
export function createCompiledSubagentDefinitions(loaded, allTools = []) {
	const toolNames = new Set(allTools.map((tool) => tool?.name).filter(Boolean));

	return loaded.map(({ name, entry, runnable }) => {
		let description = entry.description ?? `Compiled graph subagent ${name}`;

		if (Array.isArray(entry.tools) && entry.tools.length > 0) {
			const validTools = [];
			for (const toolName of entry.tools) {
				if (toolNames.has(toolName)) {
					validTools.push(toolName);
				} else {
					logger.warn(
						{ compiledGraph: name, tool: toolName },
						`[compiledGraphs] "${name}": tool "${toolName}" is not in the built tool set — omitted`,
					);
				}
			}
			if (validTools.length > 0) {
				description = `${description} Tools: ${validTools.join(", ")}`;
			}
		}

		const definition = { name, description, runnable };
		if (entry.mode !== undefined) {
			definition.mode = entry.mode;
		}
		return definition;
	});
}
