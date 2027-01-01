/**
 * Projection registry for TUI state channel visualization.
 *
 * Maps state channel keys to renderer functions. Built-in renderers are
 * registered at module load for `todos`, `reports`, and `sandbox`. Config-driven
 * projections use the default JSON renderer.
 */

import { sanitizeForTerminal } from "./sanitize.js";

// ---------------------------------------------------------------------------
// Safe JSON serialization with cycle detection
// ---------------------------------------------------------------------------

/**
 * Serialize a value to JSON with cycle detection and truncation.
 * @param {unknown} value - Value to serialize.
 * @param {number} [maxLen=10240] - Maximum output length in bytes.
 * @returns {string} Serialized JSON or truncation indicator.
 */
export function safeStringify(value, maxLen = 10240) {
	const seen = new WeakSet();
	/** @param {unknown} obj @returns {string} */
	function serialize(obj) {
		if (obj === null || obj === undefined) return "null";
		if (typeof obj === "string") return JSON.stringify(obj);
		if (typeof obj === "number" || typeof obj === "boolean") return String(obj);
		if (typeof obj === "function") return "[Function]";
		if (typeof obj !== "object") return String(obj);
		if (seen.has(obj)) return "[Circular]";
		seen.add(obj);
		if (Array.isArray(obj)) {
			const items = obj.map(serialize).join(", ");
			return `[${items}]`;
		}
		const entries = Object.entries(obj).map(
			([k, v]) => `${JSON.stringify(k)}:${serialize(v)}`,
		);
		return `{${entries.join(",")}}`;
	}

	const raw = serialize(value);
	if (raw.length > maxLen) {
		return raw.slice(0, maxLen) + "\n[...truncated]";
	}
	return raw;
}

/**
 * Pretty-print JSON with 2-space indentation and cycle detection.
 * @param {unknown} value - Value to format.
 * @param {number} [maxLen=10240] - Maximum output length.
 * @returns {string} Formatted JSON string.
 */
export function formatJson(value, maxLen = 10240) {
	if (value === null || value === undefined) return "";
	try {
		const json = JSON.stringify(value, getCycleReplacer(), 2);
		if (json === undefined) return "";
		if (json.length > maxLen) {
			return json.slice(0, maxLen) + "\n[...truncated]";
		}
		return json;
	} catch {
		// Fallback to safeStringify for circular refs
		const raw = safeStringify(value, maxLen);
		return raw;
	}
}

/**
 * Create a replacer that detects circular references.
 * @returns {Function} JSON.stringify replacer.
 */
function getCycleReplacer() {
	const seen = new WeakSet();
	return (_key, value) => {
		if (typeof value === "object" && value !== null) {
			if (seen.has(value)) return "[Circular]";
			seen.add(value);
		}
		return value;
	};
}

// ---------------------------------------------------------------------------
// Deny list for sensitive keys
// ---------------------------------------------------------------------------

const DEFAULT_DENY_LIST = ["credentials", "secrets", "apiKey", "token", "password"];

/** @type {Set<string>} */
let denyListSet = new Set(DEFAULT_DENY_LIST);

/**
 * Update the deny list from config.
 * @param {string[]} [extra] - Additional keys to deny.
 */
export function setDenyList(extra) {
	denyListSet = new Set([...DEFAULT_DENY_LIST, ...(extra || [])]);
}

/**
 * Check if a key is in the deny list.
 * @param {string} key
 * @returns {boolean}
 */
export function isDenied(key) {
	return denyListSet.has(key);
}

// ---------------------------------------------------------------------------
// Default JSON renderer
// ---------------------------------------------------------------------------

/**
 * Default renderer: formatted JSON with sanitization and deny-list redaction.
 * @param {unknown} value - The state value to render.
 * @param {object} [options] - Options.
 * @param {number} [options.maxLen] - Max output length.
 * @returns {string[]} Lines of rendered content.
 */
export function defaultRenderer(value, options = {}) {
	if (value === null || value === undefined) return ["No data"];
	const { maxLen = 10240 } = options;

	// Redact denied keys at the top level
	let processed = value;
	if (typeof value === "object" && value !== null && !Array.isArray(value)) {
		processed = {};
		for (const [k, v] of Object.entries(value)) {
			processed[k] = isDenied(k) ? "[REDACTED]" : v;
		}
	}

	const formatted = formatJson(processed, maxLen);
	if (!formatted) return ["No data"];
	return formatted.split("\n").map((line) => sanitizeForTerminal(line));
}

// ---------------------------------------------------------------------------
// Built-in renderers
// ---------------------------------------------------------------------------

/**
 * Render todos state as a checklist.
 * @param {unknown} value
 * @returns {string[]}
 */
export function todosRenderer(value) {
	if (!value || !Array.isArray(value) || value.length === 0) return ["No todos"];
	return value.map((item) => {
		const status = item.status === "completed" || item.complete ? "✓" : "○";
		const content = sanitizeForTerminal(item.content || item.title || JSON.stringify(item));
		return `${status} ${content}`;
	});
}

/**
 * Render reports state as a summary list.
 * @param {unknown} value
 * @returns {string[]}
 */
export function reportsRenderer(value) {
	if (!value || !Array.isArray(value) || value.length === 0) return ["No reports"];
	return value.map((report) => {
		const title = sanitizeForTerminal(report.title || report.name || "Untitled");
		const status = sanitizeForTerminal(report.status || "unknown");
		const ts = report.timestamp || report.created_at || "";
		const timeStr = ts ? ` (${sanitizeForTerminal(String(ts))})` : "";
		return `• ${title} [${status}]${timeStr}`;
	});
}

/**
 * Render sandbox state.
 * @param {unknown} value
 * @returns {string[]}
 */
export function sandboxRenderer(value) {
	if (!value || typeof value !== "object") return ["No sandbox data"];
	const lines = [];
	const status = value.status || value.state || "unknown";
	lines.push(`Status: ${sanitizeForTerminal(String(status))}`);
	if (value.resources) {
		lines.push("Resources:");
		if (typeof value.resources === "object") {
			for (const [k, v] of Object.entries(value.resources)) {
				lines.push(`  ${sanitizeForTerminal(k)}: ${sanitizeForTerminal(String(v))}`);
			}
		}
	}
	if (value.url) lines.push(`URL: ${sanitizeForTerminal(String(value.url))}`);
	return lines;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** @type {Map<string, {renderer: Function, label: string, builtin: boolean}>} */
const registry = new Map();

// Register built-in projections
registry.set("todos", { renderer: todosRenderer, label: "Todos", builtin: true });
registry.set("reports", { renderer: reportsRenderer, label: "Reports", builtin: true });
registry.set("sandbox", { renderer: sandboxRenderer, label: "Sandbox", builtin: true });

/**
 * Get the projection entry for a state key.
 * @param {string} key - The state channel key.
 * @returns {{renderer: Function, label: string, builtin: boolean}|null}
 */
export function getProjection(key) {
	return registry.get(key) || null;
}

/**
 * Register a projection for a state key.
 * Built-in projections cannot be overridden.
 * @param {string} key - The state channel key.
 * @param {Function} renderer - The renderer function.
 * @param {object} [options] - Options.
 * @param {string} [options.label] - Display label.
 * @param {boolean} [options.builtin=false] - Whether this is a built-in projection.
 * @returns {boolean} Whether the registration succeeded.
 */
export function registerProjection(key, renderer, options = {}) {
	const existing = registry.get(key);
	if (existing && existing.builtin) return false;
	registry.set(key, {
		renderer,
		label: options.label || key,
		builtin: options.builtin || false,
	});
	return true;
}

/**
 * Get all registered projections.
 * @returns {Array<{key: string, renderer: Function, label: string, builtin: boolean}>}
 */
export function getAllProjections() {
	return Array.from(registry.entries()).map(([key, entry]) => ({
		key,
		...entry,
	}));
}

/**
 * Merge config-driven projections into the registry.
 * Built-in projections take precedence. Invalid entries are skipped.
 * @param {Array<{key: string, label?: string}>} configProjections
 * @returns {number} Number of projections registered.
 */
export function mergeConfigProjections(configProjections) {
	if (!Array.isArray(configProjections)) return 0;
	let count = 0;
	const max = 10;
	for (const entry of configProjections) {
		if (count >= max) break;
		if (!entry || typeof entry.key !== "string" || !entry.key) continue;
		const existing = registry.get(entry.key);
		if (existing && existing.builtin) continue;
		registry.set(entry.key, {
			renderer: defaultRenderer,
			label: entry.label || entry.key,
			builtin: false,
		});
		count++;
	}
	return count;
}