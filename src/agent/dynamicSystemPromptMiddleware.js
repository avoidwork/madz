import { dynamicSystemPromptMiddleware } from "langchain";
import { logger } from "../shared/logger.js";

/** Maximum entries retained in the per-run section cache (FIFO eviction). */
const CACHE_LIMIT = 64;

/** Maximum length of a user-derived value after sanitization. */
const USER_VALUE_MAX_CHARS = 200;

/**
 * Context keys the template is allowed to see. Mirrors the `contextSchema`
 * allowlist in `src/agent/deepAgents.js`; anything else is projected away so
 * the template surface stays fixed even if the schema grows.
 * @type {readonly string[]}
 */
const WHITELISTED_CONTEXT_KEYS = Object.freeze([
	"userId",
	"sessionId",
	"featureFlags",
	"model",
	"cwd",
]);

/**
 * Secret and PII patterns a rendered dynamic section must not match. A match
 * drops the whole section — partial redaction of an unknown secret shape is
 * less safe than dropping it.
 * @type {readonly {name: string, pattern: RegExp}[]}
 */
const SECRET_PATTERNS = Object.freeze([
	{
		name: "api-key",
		pattern: /\b(?:sk|pk|rk|key|tok|ghp|gho|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{12,}\b/i,
	},
	{ name: "long-secret", pattern: /\b[A-Za-z0-9+/]{40,}={0,2}\b/ },
	{ name: "bearer-token", pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/i },
	{ name: "email", pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
	{ name: "ssn", pattern: /\b\d{3}-\d{2}-\d{4}\b/ },
]);

/**
 * Sanitize a user-derived value so instruction-like content cannot form
 * directive structure in the prompt: collapse newlines and control characters
 * to spaces and cap the length.
 * @param {unknown} value - The user-derived value (string expected)
 * @returns {string} The sanitized, length-capped string (empty for non-strings)
 */
export function sanitizeUserValue(value) {
	if (typeof value !== "string") return "";
	// oxlint-disable-next-line no-control-regex -- intentional: stripping control characters is the point
	return value
		.replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ")
		.trim()
		.slice(0, USER_VALUE_MAX_CHARS);
}

/**
 * Project the runtime context onto the whitelisted keys, sanitizing
 * user-derived string values.
 * @param {Object} [context] - The raw runtime context (may be undefined)
 * @returns {Object} The whitelisted, sanitized context projection
 */
export function projectContext(context) {
	const source = context && typeof context === "object" ? context : {};
	const projected = {};
	for (const key of WHITELISTED_CONTEXT_KEYS) {
		const value = source[key];
		if (value === undefined) continue;
		if (key === "featureFlags") {
			projected.featureFlags = value && typeof value === "object" ? { ...value } : undefined;
			continue;
		}
		projected[key] = sanitizeUserValue(value);
	}
	return projected;
}

/**
 * Find the first secret/PII pattern a section matches.
 * @param {string} section - The rendered section text
 * @returns {{name: string} | null} The matched pattern name, or null when clean
 */
export function findSecretMatch(section) {
	for (const { name, pattern } of SECRET_PATTERNS) {
		if (pattern.test(section)) return { name };
	}
	return null;
}

/**
 * Normalize a template result into an array of non-empty trimmed strings.
 * @param {string | string[] | null | undefined} result - The template output
 * @returns {string[]} The normalized sections
 */
function normalizeSections(result) {
	const list = Array.isArray(result) ? result : [result];
	return list
		.filter((item) => typeof item === "string" && item.trim().length > 0)
		.map((item) => item.trim());
}

/**
 * Evaluate the config fragments against the run's feature flags, in config
 * order.
 * @param {Object[]} fragments - The `dynamicPrompt.fragments` config array
 * @param {Object} context - The whitelisted context projection
 * @returns {string[]} The matching fragment texts, in config order
 */
function evaluateFragments(fragments, context) {
	const flags = context.featureFlags ?? {};
	const matched = [];
	for (const fragment of fragments) {
		const flagName = fragment?.when?.featureFlag;
		if (typeof flagName === "string" && flags[flagName] === true) {
			matched.push(fragment.text.trim());
		}
	}
	return matched;
}

/**
 * Compute the dynamic prompt sections for one run: config fragments (config
 * order) followed by template sections (return order), each validated against
 * the secret/PII patterns and the size cap.
 * @param {Object} options - Computation options
 * @param {Object} options.context - The whitelisted context projection
 * @param {Object[]} [options.fragments] - Config fragments to evaluate
 * @param {Function} [options.template] - `(context) => sections` function
 * @param {number} [options.maxSectionChars] - Per-section character cap
 * @returns {Promise<string[]>} The accepted sections, in deterministic order
 */
export async function computeSections({
	context,
	fragments = [],
	template,
	maxSectionChars = 8000,
}) {
	const candidates = evaluateFragments(fragments, context);
	if (typeof template === "function") {
		try {
			const result = await template(context);
			candidates.push(...normalizeSections(result));
		} catch (err) {
			logger.warn(
				{ error: err?.message },
				"[dynamicSystemPrompt] Template failed; proceeding without dynamic sections",
			);
		}
	}

	const accepted = [];
	for (const section of candidates) {
		if (section.length > maxSectionChars) {
			logger.warn(
				{ chars: section.length, maxSectionChars },
				"[dynamicSystemPrompt] Dropping oversized dynamic section",
			);
			continue;
		}
		const match = findSecretMatch(section);
		if (match) {
			logger.warn(
				{ pattern: match.name },
				"[dynamicSystemPrompt] Dropping dynamic section matching secret/PII pattern",
			);
			continue;
		}
		accepted.push(section);
	}
	return accepted;
}

/**
 * Derive a per-run cache key from the model-call request. Prefers the
 * thread id when the runtime carries one; otherwise hashes the whitelisted
 * context so identical contexts within a run share the cache entry while a
 * context change (a new run) re-evaluates.
 * @param {Object} request - The `wrapModelCall` request
 * @param {Object} context - The whitelisted context projection
 * @returns {string} The cache key for this run
 */
function runCacheKey(request, context) {
	const threadId = request?.runtime?.thread_id ?? request?.runtime?.threadId;
	if (typeof threadId === "string" && threadId.length > 0) return `thread:${threadId}`;
	return `ctx:${JSON.stringify(context)}`;
}

/**
 * Create the dynamic system prompt middleware (issue #2865).
 *
 * Wraps langchain's `dynamicSystemPromptMiddleware`, which appends the
 * returned sections to the system message before every model call. Sections
 * are computed from config fragments (gated on runtime feature flags) and an
 * optional template function receiving the whitelisted runtime context, then
 * cached per-run so multiple model calls within one turn compute once.
 *
 * @param {Object} options - Middleware options
 * @param {Function} [options.template] - `(context) => string | string[] | Promise<...>`
 *   receiving the whitelisted context projection
 * @param {Object[]} [options.fragments] - `dynamicPrompt.fragments` config array
 * @param {number} [options.maxSectionChars] - Per-section character cap
 *   (defaults to `dynamicPrompt.maxSectionChars`, 8000)
 * @returns {Object} The langchain middleware instance
 */
export function createDynamicSystemPromptMiddleware(options = {}) {
	const fragments = Array.isArray(options.fragments) ? options.fragments : [];
	const template = typeof options.template === "function" ? options.template : undefined;
	const maxSectionChars =
		Number.isFinite(options.maxSectionChars) && options.maxSectionChars > 0
			? options.maxSectionChars
			: 8000;

	// Per-run cache: run key -> computed sections string. Bounded with FIFO
	// eviction; keyed by thread identity (or context hash) so a new run with
	// different context re-evaluates.
	const cache = new Map();

	/**
	 * Get the cached sections string for a run, computing it on first use.
	 * @param {string} key - The run cache key
	 * @param {Object} context - The whitelisted context projection
	 * @returns {Promise<string>} The sections string (empty when none)
	 */
	async function sectionsForRun(key, context) {
		if (cache.has(key)) return cache.get(key);
		const sections = await computeSections({ context, fragments, template, maxSectionChars });
		const joined = sections.join("\n\n");
		if (cache.size >= CACHE_LIMIT) {
			const oldest = cache.keys().next().value;
			cache.delete(oldest);
		}
		cache.set(key, joined);
		return joined;
	}

	return dynamicSystemPromptMiddleware(async (_state, runtime) => {
		const context = projectContext(runtime?.context);
		const key = runCacheKey(runtime, context);
		return sectionsForRun(key, context);
	});
}
