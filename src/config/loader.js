import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { ConfigSchema, _setResolvedConfig } from "./config.js";
import { _setRteLateInjection } from "./rte.js";
import { applyDotPathMutation, assignPath } from "./patch.js";
import { parseValue } from "./parse.js";

const _require = createRequire(import.meta.url);
import { load, dump } from "js-yaml";

const PROJECT_ROOT = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(PROJECT_ROOT, "../../config.yaml");

// These container keys should not appear in the env var name.
// Must be kept in sync with the DROPPED_KEYS list in _resolveEnvRecursively.
const DROPPED_KEYS = ["providers", "credentials", "ratelimit", "timeout", "search", "sql", "nosql"];

// Environment variable holding a base64-encoded JSON alias map that remaps
// externally-supplied env var names onto the env var names madz derives for
// config paths. Supplied entirely through the environment; config.yaml is
// never edited, mounted, or overridden for it.
export const ENV_ALIAS_MAP_VAR = "MADZ_ENV_ALIAS_MAP";

// Cache for the schema-driven reverse map (built once)
let _reverseMapCache = null;

/// -- Convert camelCase or kebab-case to SNAKE_CASE ---

/**
 * @param {string} str - Config key like "maxConcurrent" or "openai"
 * @returns {string}
 */
function _toUpperSnake(str) {
	// Convert hyphens to underscores before the camelCase → SNAKE_CASE conversion
	// so agent names like "code-review" produce CODE_REVIEW env vars
	str = str.replace(/-/g, "_");
	// Insert underscore before each uppercase letter preceded by lowercase
	return str
		.split("")
		.reduce((acc, ch) => {
			if (/[A-Z]/.test(ch)) {
				return acc + "_" + ch;
			}
			return acc + ch;
		}, "")
		.replace(/^_/, "")
		.toUpperCase();
}

/// -- applyDotPath: materialize intermediate objects/arrays ---

/**
 * Materialize a value at a dot-path in an object, creating intermediate
 * objects and arrays as needed. Numeric segments create/extend arrays.
 * Never overwrites existing values (idempotent).
 * @param {Object} obj - Target object to mutate
 * @param {string} dotPath - Dot-separated path (e.g., "a.b.0.c")
 * @param {unknown} value - Value to set at the leaf
 * @returns {boolean} True if the value was set (path was missing), false if already existed
 */
export function applyDotPath(obj, dotPath, value) {
	const keys = dotPath.split(".");
	let current = obj;

	for (let i = 0; i < keys.length - 1; i++) {
		const key = keys[i];
		const nextKey = keys[i + 1];
		const isNextNumeric = /^\d+$/.test(nextKey);

		// If the current key is numeric, ensure we're working with an array
		if (/^\d+$/.test(key)) {
			const idx = Number(key);
			if (!Array.isArray(current)) {
				return false; // Can't index into non-array
			}
			// Fill gaps with null
			while (current.length <= idx) {
				current.push(null);
			}
			if (current[idx] === null || current[idx] === undefined) {
				current[idx] = isNextNumeric ? [] : {};
			}
			current = current[idx];
		} else {
			// Object key
			if (current[key] === undefined || current[key] === null) {
				current[key] = isNextNumeric ? [] : {};
			}
			if (typeof current[key] !== "object" || current[key] === null) {
				return false; // Can't descend into non-object
			}
			current = current[key];
		}
	}

	// Set the leaf value — but only if it doesn't already exist (idempotent)
	const lastKey = keys[keys.length - 1];
	if (/^\d+$/.test(lastKey)) {
		const idx = Number(lastKey);
		if (!Array.isArray(current)) {
			return false;
		}
		while (current.length <= idx) {
			current.push(null);
		}
		if (current[idx] === undefined || current[idx] === null) {
			current[idx] = value;
			return true;
		}
		return false; // Already exists
	}

	if (current[lastKey] === undefined || current[lastKey] === null || current[lastKey] === "") {
		current[lastKey] = value;
		return true;
	}
	return false; // Already exists (idempotent)
}

/// -- Schema-driven reverse mapping ---

/**
 * Get the inner type name from a Zod schema, unwrapping optional/default wrappers.
 * In Zod v4, type names are lowercase strings (e.g., "object", "string", "array").
 * @param {import("zod").ZodType} schema
 * @returns {import("zod").ZodType|null}
 */
function _getInnerType(schema) {
	if (!schema || !schema._def) return null;
	let inner = schema;
	// Unwrap optional/default wrappers (Zod v4 uses lowercase type names)
	while (
		inner._def &&
		(inner._def.type === "optional" ||
			inner._def.type === "default" ||
			inner._def.type === "nullable")
	) {
		inner = inner._def.innerType;
		if (!inner || !inner._def) return null;
	}
	return inner;
}

/**
 * Walk a Zod object schema recursively to enumerate all valid leaf paths
 * and build a reverse map from env-var name → dot-path.
 *
 * This accounts for DROPPED_KEYS containers implicitly because the schema
 * already encodes the full path (e.g., providers.openai.credentials.apiKey).
 *
 * For record types (z.record()), the map stores a special marker entry
 * with the key `__record__:<envPrefix>` → `<dotPrefix>` so that syncEnv()
 * can match dynamic keys at runtime.
 *
 * @param {import("zod").ZodObject} schema - Zod schema to introspect
 * @param {string[]} [path] - Current path segments (internal recursion)
 * @param {Map<string, string>} [map] - Accumulator map (internal recursion)
 * @returns {Map<string, string>} env-var name → dot-path
 */
export function buildReverseMap(schema, path = [], map = new Map()) {
	const shape = schema?._def?.shape;
	if (!shape || typeof shape !== "object") return map;

	for (const [key, fieldSchema] of Object.entries(shape)) {
		const currentPath = [...path, key];
		const inner = _getInnerType(fieldSchema);
		if (!inner || !inner._def) continue;

		const typeName = inner._def.type;

		if (typeName === "object") {
			// Recurse into nested objects
			buildReverseMap(inner, currentPath, map);
		} else if (typeName === "array") {
			// Arrays: register the path without index (env vars use _0, _1, etc.)
			const elementSchema = inner._def.element;
			const elementType = _getInnerType(elementSchema);
			if (elementType && elementType._def && elementType._def.type === "object") {
				buildReverseMap(elementType, currentPath, map);
			} else {
				// Primitive array — register the path
				const envName = _pathToEnvName(currentPath);
				map.set(envName, currentPath.join("."));
			}
		} else if (typeName === "record") {
			// Records (e.g., z.record(VectorProjectSchema)): register a pattern marker
			// so syncEnv() can match dynamic keys at runtime.
			const envPrefix = _pathToEnvName(currentPath);
			const dotPrefix = currentPath.join(".");
			map.set(`__record__:${envPrefix}`, dotPrefix);

			// Recurse into the value schema to register static sub-path templates.
			// These are stored as __subpath__:<envPrefix> → <dotSuffix> entries
			// so syncEnv() can reconstruct the full dot-path for dynamic keys.
			// The value schema may be a plain object or a discriminated union
			// (e.g. mcp servers), so recurse into each object option.
			const valueSchema = _getInnerType(inner._def.valueType);
			if (valueSchema && valueSchema._def) {
				const subMap = new Map();
				if (valueSchema._def.type === "object") {
					buildReverseMap(valueSchema, [], subMap);
				} else if (valueSchema._def.type === "union" || valueSchema._def.type === "effects") {
					const options =
						valueSchema._def.options ||
						(valueSchema._def.type === "effects" ? [valueSchema._def.schema] : []);
					for (const opt of options) {
						const optInner = _getInnerType(opt);
						if (optInner && optInner._def && optInner._def.type === "object") {
							buildReverseMap(optInner, [], subMap);
						}
					}
				}
				for (const [subEnvName, subDotPath] of subMap) {
					if (subEnvName.startsWith("__record__:")) {
						// A nested record field (e.g. stdio `env`) — mark it so
						// syncEnv() knows the remaining parts form a flat key.
						const recordField = subEnvName.slice("__record__:".length);
						map.set(`__record_subpath__:${envPrefix}:${recordField}`, subDotPath);
					} else {
						// Store the sub-path template relative to the record
						map.set(`__subpath__:${envPrefix}:${subEnvName}`, subDotPath);
					}
				}
			}
		} else if (typeName === "enum") {
			const envName = _pathToEnvName(currentPath);
			map.set(envName, currentPath.join("."));
		} else if (typeName === "string" || typeName === "number" || typeName === "boolean") {
			const envName = _pathToEnvName(currentPath);
			map.set(envName, currentPath.join("."));
		} else if (typeName === "literal") {
			const envName = _pathToEnvName(currentPath);
			map.set(envName, currentPath.join("."));
		} else if (typeName === "union" || typeName === "effects") {
			// Unions and effects: try to extract inner types
			const options = inner._def.options || (typeName === "effects" ? [inner._def.schema] : []);
			if (options) {
				let hasObject = false;
				for (const opt of options) {
					const optInner = _getInnerType(opt);
					if (optInner && optInner._def && optInner._def.type === "object") {
						hasObject = true;
						buildReverseMap(optInner, currentPath, map);
					}
				}
				// Scalar unions (e.g. `z.union([z.literal(""), z.string().url()])`)
				// have no object members; register the leaf path so env-var
				// materialization still resolves the config value.
				if (!hasObject) {
					const envName = _pathToEnvName(currentPath);
					map.set(envName, currentPath.join("."));
				}
			}
		}
	}

	return map;
}

/**
 * Convert a config path (array of segments) to an env-var name,
 * applying the same DROPPED_KEYS filtering as _resolveEnvRecursively.
 * @param {string[]} path
 * @returns {string}
 */
function _pathToEnvName(path) {
	const filtered = path.filter((p) => !DROPPED_KEYS.includes(p.toLowerCase()));
	return filtered.map(_toUpperSnake).join("_");
}

/// -- env-name → dot-path resolution (shared by syncEnv and applyEnvAliasMap) ---

/**
 * Resolve an environment variable name to a config dot-path.
 *
 * Resolution order:
 * 1. Direct lookup in the schema-driven reverse map.
 * 2. Indexed array env vars (e.g., POPPY_REDIRECT_URIS_0): strip a trailing
 *    numeric segment, look up the base path, append the index.
 * 3. Record patterns: match the env name against `__record__:<envPrefix>`
 *    markers so dynamic record keys (e.g. `MCP_<SERVER>_URL` →
 *    `mcp.<server>.url`) resolve at runtime. Sub-path templates
 *    (`__subpath__:`) and nested record fields (`__record_subpath__:`) are
 *    consulted for the remaining segments.
 * 4. Heuristic derivation from the env name (`_derivePathFromEnvName`),
 *    only when `allowHeuristic` is true.
 *
 * Returns `null` when no strategy resolves the name.
 *
 * @param {string} envName - Environment variable name (e.g., "MCP_DOCS_URL")
 * @param {Map<string, string>} reverseMap - Schema-driven reverse map
 * @param {string[]} knownSections - Top-level config section names
 * @param {boolean} [allowHeuristic=true] - Whether the heuristic fallback may run
 * @returns {string|null} Dot-path or null if resolution failed
 */
function _resolveEnvNameToDotPath(envName, reverseMap, knownSections, allowHeuristic = true) {
	// Look up the env var in the reverse map
	let dotPath = reverseMap.get(envName);

	// Indexed array env vars (e.g., POPPY_REDIRECT_URIS_0): strip a
	// trailing numeric segment and look up the base path in the reverse
	// map, then append the index to materialize the array element.
	if (!dotPath) {
		const indexedMatch = envName.match(/^(.*)_(\d+)$/);
		if (indexedMatch) {
			const basePath = reverseMap.get(indexedMatch[1]);
			if (basePath) {
				dotPath = `${basePath}.${indexedMatch[2]}`;
			}
		}
	}

	// Fallback: check record patterns for dynamic key matching
	if (!dotPath) {
		// Collect record pattern markers for dynamic key matching.
		// __record__:<envPrefix> → <dotPrefix> marks a z.record() container.
		// __subpath__:<envPrefix>:<subEnvName> → <subDotPath> marks sub-paths
		// within the record's value schema.
		// __record_subpath__:<envPrefix>:<recordField> → <dotPrefix> marks a
		// nested record field (e.g. stdio `env`) whose remaining parts form a
		// flat key rather than a nested path.
		const recordPatterns = [];
		const subPathTemplates = new Map();
		const recordSubPathTemplates = new Map();
		for (const [key, value] of reverseMap) {
			if (key.startsWith("__record__:")) {
				recordPatterns.push({
					envPrefix: key.slice("__record__:".length),
					dotPrefix: value,
				});
			} else if (key.startsWith("__record_subpath__:")) {
				// key format: __record_subpath__:<envPrefix>:<recordField>
				const rest = key.slice("__record_subpath__:".length);
				const colonIdx = rest.indexOf(":");
				if (colonIdx > 0) {
					const envPrefix = rest.slice(0, colonIdx);
					const recordField = rest.slice(colonIdx + 1).toLowerCase();
					if (!recordSubPathTemplates.has(envPrefix)) {
						recordSubPathTemplates.set(envPrefix, new Map());
					}
					recordSubPathTemplates.get(envPrefix).set(recordField, value);
				}
			} else if (key.startsWith("__subpath__:")) {
				// key format: __subpath__:<envPrefix>:<subEnvName>
				const rest = key.slice("__subpath__:".length);
				const colonIdx = rest.indexOf(":");
				if (colonIdx > 0) {
					const envPrefix = rest.slice(0, colonIdx);
					const subEnvName = rest.slice(colonIdx + 1);
					if (!subPathTemplates.has(envPrefix)) {
						subPathTemplates.set(envPrefix, new Map());
					}
					subPathTemplates.get(envPrefix).set(subEnvName, value);
				}
			}
		}

		for (const pattern of recordPatterns) {
			if (envName.startsWith(pattern.envPrefix + "_")) {
				// Extract the dynamic key and remaining sub-path
				const suffix = envName.slice(pattern.envPrefix.length + 1);
				const parts = suffix.split("_");

				// The first part is the dynamic record key
				const dynamicKey = parts[0].toLowerCase();
				const restParts = parts.slice(1);

				if (restParts.length === 0) {
					// Just the record key itself — shouldn't normally happen
					dotPath = pattern.dotPrefix + "." + dynamicKey;
				} else {
					// Try to match the remaining parts against sub-path templates
					const subEnvName = restParts.join("_");
					const templates = subPathTemplates.get(pattern.envPrefix);
					if (templates && templates.has(subEnvName)) {
						dotPath = pattern.dotPrefix + "." + dynamicKey + "." + templates.get(subEnvName);
					} else if (templates) {
						// Indexed array sub-path (e.g. AUTH_PROVIDER_SCOPES_0):
						// strip a trailing numeric segment and look up the base
						// template, then append the index to materialize the
						// array element.
						const indexedSubMatch = subEnvName.match(/^(.*)_(\d+)$/);
						if (indexedSubMatch && templates.has(indexedSubMatch[1])) {
							dotPath =
								pattern.dotPrefix +
								"." +
								dynamicKey +
								"." +
								templates.get(indexedSubMatch[1]) +
								"." +
								indexedSubMatch[2];
						}
					}
					if (!dotPath) {
						// Check if the first remaining part is a nested record field
						// (e.g. stdio `env`). If so, the remaining parts form a flat
						// key under that field, not a nested path.
						const recordField = restParts[0].toLowerCase();
						const recordTemplates = recordSubPathTemplates.get(pattern.envPrefix);
						if (recordTemplates && recordTemplates.has(recordField)) {
							const flatKey = restParts.slice(1).join("_");
							// When the env var names the record field itself with no
							// trailing segment (e.g. `MCP_FOO_HEADERS`), set the value
							// at the field directly rather than under an empty key.
							dotPath = flatKey
								? pattern.dotPrefix + "." + dynamicKey + "." + recordField + "." + flatKey
								: pattern.dotPrefix + "." + dynamicKey + "." + recordField;
						} else {
							// Fallback: lowercase all remaining segments
							dotPath =
								pattern.dotPrefix + "." + dynamicKey + "." + restParts.join(".").toLowerCase();
						}
					}
				}
				break;
			}
		}
	}

	// Fallback: derive path heuristically
	if (!dotPath && allowHeuristic) {
		dotPath = _derivePathFromEnvName(envName, knownSections);
	}

	return dotPath || null;
}

/// -- syncEnv: materialize config from environment variables ---

/**
 * Known top-level config sections derived from ConfigSchema.
 * Used as a prefix allowlist to prevent system env vars from leaking in.
 */
export const KNOWN_SECTIONS = Object.keys(ConfigSchema._def?.shape ?? {}).filter(
	(k) => k !== "cwd", // cwd is runtime-only, not a config section
);

/**
 * Scan process.env for keys matching known config section prefixes and
 * materialize any missing structure (objects, arrays) into the raw config object.
 *
 * Uses a schema-driven reverse map to resolve env-var names back to config paths,
 * accounting for DROPPED_KEYS containers implicitly.
 *
 * For env vars not found in the reverse map (e.g., dynamic record keys like
 * vector.projects.<name>), pattern markers from the reverse map are used to
 * derive the correct dot-path.
 *
 * Idempotent — never overrides existing YAML keys.
 *
 * @param {Object} raw - Raw config object (mutated in place)
 * @param {string[]} knownSections - Prefix allowlist (top-level config sections)
 * @returns {Object} The mutated raw config (same reference)
 */
export function syncEnv(raw, knownSections = KNOWN_SECTIONS) {
	// Build or retrieve the cached reverse map
	if (!_reverseMapCache) {
		_reverseMapCache = buildReverseMap(ConfigSchema);
	}

	const reverseMap = _reverseMapCache;

	// Build prefix allowlist from known sections (UPPER_SNAKE form)
	const prefixSet = new Set(knownSections.map((s) => _toUpperSnake(s)));

	// Also add prefixes from the reverse map — these account for DROPPED_KEYS
	// where the first env-var segment differs from the section name.
	for (const envName of reverseMap.keys()) {
		if (envName.startsWith("__record__:")) continue;
		prefixSet.add(envName.split("_")[0]);
	}

	for (const [envName, envValue] of Object.entries(process.env)) {
		if (envValue === undefined || envValue === null) continue;

		// Check prefix allowlist
		const firstSegment = envName.split("_")[0];
		if (!prefixSet.has(firstSegment)) continue;

		// Resolve the env var to a config dot-path (reverse map, indexed
		// arrays, record patterns, then heuristic derivation)
		let dotPath = _resolveEnvNameToDotPath(envName, reverseMap, knownSections);

		if (!dotPath) continue;

		// Parse the value
		let parsed = parseValue(envValue);
		// Decode base64-encoded JSON values (e.g. `MCP_<SERVER>_HEADERS`) into
		// objects so structured config can be expressed as a single env var.
		if (typeof parsed === "string") {
			const decoded = decodeBase64Json(parsed);
			if (decoded) parsed = decoded;
		}

		// Materialize the path — applyDotPath is idempotent and won't
		// override existing keys
		applyDotPath(raw, dotPath, parsed);
	}

	return raw;
}

/**
 * Attempt to decode a base64-encoded JSON value into an object.
 *
 * Config values that carry structured data (e.g. `MCP_<SERVER>_HEADERS`) are
 * encoded as base64 JSON so the env-var value is a single, shell-safe token
 * that can express arbitrary HTTP header names (including hyphens) without
 * colliding with the loader's env-var-to-config-path mapping. Returns the
 * parsed object when the value is valid base64 JSON, otherwise `null`.
 * @param {string} value - The raw env-var value.
 * @returns {object|null} The decoded object, or `null` if not base64 JSON.
 */
function decodeBase64Json(value) {
	if (typeof value !== "string" || value.length === 0) return null;
	try {
		const decoded = Buffer.from(value, "base64").toString("utf-8");
		const parsed = JSON.parse(decoded);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

/// -- Env-var alias map ---

/**
 * Read and validate the environment-only alias map.
 *
 * The map is supplied entirely through the environment as base64-encoded JSON
 * in a single variable (`ENV_ALIAS_MAP_VAR`). It maps externally-supplied env
 * var names onto the env var names madz derives for config paths:
 * `{ [REAL_ENV_VAR]: [DESTINATION_ENV_VAR] }`. Both sides are env var names;
 * the map never carries a value.
 *
 * An unset variable is treated as "no map" and returns an empty object.
 * Invalid base64, non-object JSON, arrays, nested objects, and empty keys or
 * values each throw an error naming the map variable and the defect.
 *
 * @returns {Record<string, string>} The decoded map (empty when unset)
 * @throws {Error} If the map is invalid
 */
export function readEnvAliasMap() {
	const raw = process.env[ENV_ALIAS_MAP_VAR];
	if (raw === undefined || raw === null || raw === "") {
		return {};
	}

	// Validate base64 strictly. Node's base64 decoder is lenient and silently
	// ignores invalid characters, so a round-trip check is required to reject
	// malformed input rather than silently decoding garbage.
	if (!/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) {
		throw new Error(`${ENV_ALIAS_MAP_VAR}: invalid base64 encoding`);
	}
	let decoded;
	try {
		decoded = Buffer.from(raw, "base64").toString("utf-8");
	} catch {
		throw new Error(`${ENV_ALIAS_MAP_VAR}: invalid base64 encoding`);
	}

	let parsed;
	try {
		parsed = JSON.parse(decoded);
	} catch {
		throw new Error(`${ENV_ALIAS_MAP_VAR}: invalid JSON`);
	}

	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error(`${ENV_ALIAS_MAP_VAR}: map must be a JSON object`);
	}

	for (const [key, value] of Object.entries(parsed)) {
		if (key.length === 0) {
			throw new Error(`${ENV_ALIAS_MAP_VAR}: empty key`);
		}
		if (typeof value !== "string" || value.length === 0) {
			throw new Error(`${ENV_ALIAS_MAP_VAR}: value for "${key}" must be a non-empty string`);
		}
	}

	return parsed;
}

/**
 * Apply the environment-only alias map to the resolved config.
 *
 * The map's value (`DESTINATION_ENV_VAR`) is an environment variable name, not
 * a config path. It is resolved to the config dot-path madz already derives for
 * it via the schema-driven reverse map. The value written is the source
 * variable's (`REAL_ENV_VAR`) value, read from the environment at resolution
 * time. The destination is overwritten unconditionally.
 *
 * This is applied as the final step of config-structure work — after `syncEnv`
 * and after `_resolveEnvRecursively` — so no later pass overwrites the mapped
 * value.
 *
 * @param {Object} config - The resolved config object (mutated in place)
 * @returns {Object} The mutated config (same reference)
 */
export function applyEnvAliasMap(config) {
	const map = readEnvAliasMap();
	if (Object.keys(map).length === 0) {
		return config;
	}

	// Build or retrieve the cached reverse map (same as syncEnv)
	if (!_reverseMapCache) {
		_reverseMapCache = buildReverseMap(ConfigSchema);
	}
	const reverseMap = _reverseMapCache;

	for (const [sourceVar, destVar] of Object.entries(map)) {
		const sourceValue = process.env[sourceVar];
		if (sourceValue === undefined || sourceValue === null) {
			continue;
		}

		// Resolve the destination through the same env-name → dot-path
		// resolution syncEnv uses, so record-typed destinations (e.g.
		// `MCP_<SERVER>_URL` → `mcp.<server>.url`) resolve as well. The
		// heuristic fallback is deliberately excluded: the alias map must
		// only write to destinations the schema actually derives, so a
		// genuinely invalid destination still throws.
		const dotPath = _resolveEnvNameToDotPath(destVar, reverseMap, KNOWN_SECTIONS, false);
		if (!dotPath) {
			throw new Error(
				`${ENV_ALIAS_MAP_VAR}: destination "${destVar}" does not resolve to a config path`,
			);
		}

		assignPath(config, dotPath, parseValue(sourceValue));
	}

	return config;
}

/**
 * Derive a config dot-path from an env-var name using heuristics.
 * This is a fallback for env vars not found in the schema-driven reverse map
 * (e.g., passthrough schemas like `providers`).
 *
 * Strategy: Convert env-var segments to lowercase and join with dots.
 * The first segment should match a known section (already validated by prefix allowlist).
 *
 * For env vars whose first segment doesn't match a known section directly
 * (because DROPPED_KEYS were removed), try to find a matching section by
 * checking if the env-var name starts with any known section's UPPER_SNAKE form.
 *
 * @param {string} envName - Environment variable name (e.g., "OPENAI_API_KEY")
 * @param {string[]} knownSections - Top-level config section names
 * @returns {string|null} Dot-path or null if derivation failed
 */
function _derivePathFromEnvName(envName, knownSections) {
	const segments = envName.split("_").map((s) => s.toLowerCase());
	if (segments.length < 2) return null;

	const firstSeg = segments[0];

	// If the first segment is a known section, join with dots
	if (knownSections.includes(firstSeg)) {
		return segments.join(".");
	}

	// Try to find a known section that could produce this env var name.
	// Check if the env var starts with the section's UPPER_SNAKE form.
	for (const section of knownSections) {
		if (envName.startsWith(_toUpperSnake(section) + "_")) {
			return [section, ...segments.slice(1)].join(".");
		}
	}

	// Last resort: join all segments with dots
	return segments.join(".");
}

/// -- Recursive env-var resolver

/**
 * Resolve leaf values from environment variables.
 * Maps config paths to env vars that make sense to users:
 *   providers.openai.credentials.apiKey        → OPENAI_API_KEY
 *   sandbox.timeout.seconds                    → SANDBOX_SECONDS
 * @param {unknown} node - Config node to walk
 * @param {string[]} path - Dot-path segments accumulated during recursion
 * @returns {unknown}
 */
export function _resolveEnvRecursively(node, path) {
	if (Array.isArray(node)) {
		return node.map((item, idx) => {
			return _resolveEnvRecursively(item, [...path, String(idx)]);
		});
	}
	if (typeof node === "object" && node !== null) {
		const result = {};
		for (const [key, value] of Object.entries(node)) {
			const child = [...path, key];
			if (typeof value === "object" && value !== null && !Array.isArray(value)) {
				result[key] = _resolveEnvRecursively(value, child);
				continue;
			}

			// Handle nested arrays — recurse into each element
			if (Array.isArray(value)) {
				result[key] = _resolveEnvRecursively(value, child);
				continue;
			}

			// Drop 'providers', 'credentials', 'rateLimit', and 'timeout' container keys; keep section names
			const envPath = child.filter((p) => !DROPPED_KEYS.includes(p.toLowerCase()));
			const envKey = envPath.map(_toUpperSnake).join("_");

			const envValue = process.env[envKey];
			if (envValue !== undefined) {
				result[key] = parseValue(envValue);
			} else if (typeof value === "string" && value.match(/^\$\{[A-Z_]+\}$/)) {
				const legacy = value.slice(2, -1);
				const legacyValue = process.env[legacy];
				result[key] = legacyValue !== undefined ? legacyValue : value;
			} else {
				result[key] = value;
			}
		}
		return result;
	}
	return node;
}

/// -- Deep merge ---

/**
 * Deep merge source into target (mutates target).
 * @param {Object} target
 * @param {Object} source
 * @returns {Object}
 */
function deepMerge(target, source) {
	for (const [key, value] of Object.entries(source)) {
		if (
			value !== undefined &&
			typeof value === "object" &&
			!Array.isArray(value) &&
			target[key] !== undefined &&
			typeof target[key] === "object"
		) {
			deepMerge(target[key], value);
		} else {
			target[key] = value;
		}
	}
	return target;
}

// Validate raw config object against schema
function validateConfig(raw) {
	return ConfigSchema.parse(raw);
}

/**
 * Recursively remove keys whose value is null or an empty string from a config
 * object. Empty YAML values (e.g. `endpoint:`, `apiKey:`) parse to null, and
 * represent "not set" rather than an explicit null. Stripping them lets users
 * leave a field blank when it does not apply, without the schema rejecting it.
 * @param {unknown} node - Config node to strip in place
 * @returns {unknown} The same node reference
 */
function stripNullValues(node) {
	if (Array.isArray(node)) {
		for (const item of node) stripNullValues(item);
		return node;
	}
	if (node && typeof node === "object") {
		for (const key of Object.keys(node)) {
			const value = node[key];
			if (value === null || value === "") {
				delete node[key];
			} else if (typeof value === "object") {
				stripNullValues(value);
			}
		}
	}
	return node;
}

/**
 * Recursively sort object keys alphabetically (localeCompare) so the resolved
 * config object's key order is deterministic and matches config.yaml, which is
 * maintained in alphabetical order. Arrays are preserved in order; only plain
 * object keys are sorted. Mutates and returns the input.
 * @param {unknown} node - Config node to sort in place
 * @returns {unknown} The same node reference
 */
function sortConfigKeys(node) {
	if (Array.isArray(node)) {
		for (const item of node) sortConfigKeys(item);
		return node;
	}
	if (node && typeof node === "object") {
		for (const value of Object.values(node)) sortConfigKeys(value);
		const sorted = {};
		for (const key of Object.keys(node).sort((a, b) => a.localeCompare(b))) {
			sorted[key] = node[key];
		}
		// Replace the object's own keys in sorted order.
		for (const key of Object.keys(node)) delete node[key];
		Object.assign(node, sorted);
	}
	return node;
}

// Module-level cache for loadConfig
let cachedConfig = null;

/**
 * @internal - Reset the cached config so the next loadConfig() re-reads
 * config.yaml and env vars. Used by tests to control config via env vars.
 */
export function _resetConfigCache() {
	cachedConfig = null;
}

/**
 * Pin the immutable application root (`config.appPath`) to an absolute,
 * existing directory. Called once at bootstrap (before any `process.chdir()`),
 * so app-centric tools resolve their storage paths against a stable root that
 * never drifts when the TUI switches the process working directory.
 *
 * The value is normalized to an absolute, real, existing directory. A
 * non-existent, non-directory, or escaping path throws and leaves
 * `config.appPath` unchanged.
 * @param {string} appPath - The application root directory
 * @returns {Promise<string>} The normalized absolute path
 * @throws {Error} If the path does not exist, is not a directory, or cannot be resolved
 */
export async function setAppPath(appPath) {
	if (typeof appPath !== "string" || appPath.length === 0) {
		throw new Error("setAppPath requires a non-empty string path");
	}
	const candidate = resolve(appPath);
	let real;
	try {
		real = await realpath(candidate);
	} catch (err) {
		throw new Error(`setAppPath: cannot resolve path "${appPath}": ${err.message}`);
	}
	const info = await stat(real);
	if (!info.isDirectory()) {
		throw new Error(`setAppPath: "${appPath}" is not a directory`);
	}
	const config = loadConfig();
	config.appPath = real;
	_setResolvedConfig(config);
	return real;
}

/**
 * Load, parse, validate, merge defaults, and return.
 * Resolves env vars by mapping each config path segment to an
 * environment variable name: providers.openai.credentials.apiKey
 * resolves to OPENAI_API_KEY.
 * Cached after first call — subsequent calls return the same object.
 * @returns {z.infer<typeof ConfigSchema>}
 */
export function loadConfig() {
	if (cachedConfig) {
		return cachedConfig;
	}

	let raw = ConfigSchema.parse({});
	if (existsSync(CONFIG_PATH)) {
		const fileContent = readFileSync(CONFIG_PATH, "utf-8");
		const parsed = load(fileContent);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			raw = deepMerge({}, { ...ConfigSchema.parse({}), ...parsed });
		}
	}
	// Materialize missing config structure from environment variables
	// before resolving env-var overrides. This runs between YAML deepMerge
	// and _resolveEnvRecursively so that env vars can define new config paths
	// that don't exist in config.yaml.
	syncEnv(raw, KNOWN_SECTIONS);
	const resolved = _resolveEnvRecursively(raw, []);
	// Apply the environment-only alias map as the final step of config-structure
	// work — after syncEnv and after _resolveEnvRecursively — so no later pass
	// overwrites the mapped value. The map overrides the destination.
	applyEnvAliasMap(resolved);
	// Strip null / empty-string values so blank YAML fields (e.g. `endpoint:`,
	// `apiKey:`) are treated as "not set" rather than failing validation.
	stripNullValues(resolved);
	// Publish the resolved RTE flag before validation so the schema credential
	// gate (schemas/api.js) sees the value from every source — the
	// RTE_LATE_INJECTION env var, config.yaml, or MADZ_ENV_ALIAS_MAP — rather
	// than reading the raw env var itself.
	_setRteLateInjection(resolved.rteLateInjection === true);
	const config = validateConfig(resolved);
	// Capture the original working directory before any chdir happens
	config.cwd = process.cwd();
	// Sort keys alphabetically so the resolved config object's order is
	// deterministic and matches the alphabetical ordering of config.yaml.
	sortConfigKeys(config);
	cachedConfig = config;
	_setResolvedConfig(config);
	return config;
}

/**
 * Save current config to config.yaml.
 * @param {Object} config
 */
export function saveConfig(config) {
	const dir = dirname(CONFIG_PATH);
	if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
	const yamlContent = dump(config);
	writeFileSync(CONFIG_PATH, yamlContent);
}

/**
 * Runtime mutation: set a dot-path value, validate, and persist.
 * @param {Object} config
 * @param {string} dotPath - Dotted config path
 * @param {string} valueStr - String value to parse and save
 * @returns {boolean} Success
 */
export function setConfigValue(config, dotPath, valueStr) {
	applyDotPathMutation(config, dotPath, valueStr);
	saveConfig(config);
	return true;
}
