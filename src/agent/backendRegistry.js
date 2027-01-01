import { existsSync, statSync } from "node:fs";
import { isAbsolute, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { logger } from "../shared/logger.js";

/**
 * Domain error for backend registry failures (path validation, import,
 * protocol validation). Extends Error per AGENTS.md §3.3.
 */
export class BackendRegistryError extends Error {
	/**
	 * @param {string} message - Human-readable error description.
	 * @param {object} [details={}] - Structured context (backend name, path, violations).
	 */
	constructor(message, details = {}) {
		super(message);
		this.name = "BackendRegistryError";
		this.details = details;
	}
}

/**
 * Required BackendProtocolV2 methods a custom backend must implement.
 * `delete` is optional per the protocol and intentionally absent.
 * @type {readonly string[]}
 */
export const REQUIRED_BACKEND_METHODS = Object.freeze([
	"ls",
	"read",
	"readRaw",
	"write",
	"edit",
	"grep",
	"glob",
]);

/**
 * Probe path prefix used for the write/read smoke round trip. Namespaced so
 * it never collides with real backend content.
 * @type {string}
 */
const PROBE_PREFIX = "/__madz_probe__/";

/**
 * Validate a backend module path against an allowlist of directories.
 * Relative paths resolve against each allowed directory; absolute paths must
 * fall inside one. The resolved path must be an existing file. Directory
 * traversal outside the allowlist is rejected.
 * @param {string} modulePath - Configured module path (relative or absolute).
 * @param {string[]} allowedDirs - Directories the module may live in.
 * @returns {string} The resolved absolute path to the module file.
 * @throws {BackendRegistryError} When the path escapes the allowlist, is not
 *   an existing file, or the allowlist is empty.
 */
export function validateBackendPath(modulePath, allowedDirs) {
	if (typeof modulePath !== "string" || modulePath.length === 0) {
		throw new BackendRegistryError("Backend module path must be a non-empty string", {
			modulePath,
		});
	}
	if (!Array.isArray(allowedDirs) || allowedDirs.length === 0) {
		throw new BackendRegistryError("Backend path allowlist is empty", { modulePath });
	}

	const candidates = [];
	if (isAbsolute(modulePath)) {
		candidates.push(resolve(modulePath));
	} else {
		for (const dir of allowedDirs) {
			candidates.push(resolve(dir, modulePath));
		}
	}

	for (const candidate of candidates) {
		if (!isInsideAllowlist(candidate, allowedDirs)) continue;
		if (existsSync(candidate) && statSync(candidate).isFile()) {
			return candidate;
		}
	}

	throw new BackendRegistryError(
		`Backend module path "${modulePath}" is not an existing file inside the allowed directories`,
		{ modulePath, allowedDirs },
	);
}

/**
 * Check whether an absolute path falls inside one of the allowed directories.
 * @param {string} absolutePath - Resolved absolute path to check.
 * @param {string[]} allowedDirs - Allowed directories (resolved).
 * @returns {boolean} True when the path is inside an allowed directory.
 */
function isInsideAllowlist(absolutePath, allowedDirs) {
	return allowedDirs.some((dir) => {
		const root = resolve(dir);
		return absolutePath === root || absolutePath.startsWith(root + sep);
	});
}

/**
 * Validate that a backend object conforms to BackendProtocolV2: every required
 * method exists and is a function, and a write/read smoke round trip returns
 * structured result objects. All violations are collected and returned together.
 * @param {object} backend - The loaded backend instance.
 * @param {string} name - Backend name (for error reporting).
 * @returns {Promise<string[]>} List of violation descriptions; empty when valid.
 */
export async function validateBackendProtocol(backend, name) {
	const violations = [];

	if (!backend || typeof backend !== "object") {
		return [`backend "${name}" is not an object`];
	}

	for (const method of REQUIRED_BACKEND_METHODS) {
		if (typeof backend[method] !== "function") {
			violations.push(`backend "${name}" is missing required method "${method}"`);
		}
	}

	if (backend.delete !== undefined && typeof backend.delete !== "function") {
		violations.push(`backend "${name}" has a non-function "delete" property`);
	}

	if (violations.length > 0) return violations;

	// Smoke round trip on a namespaced probe path. Only the structured result
	// shape is checked; a thrown or rejected operation becomes a violation.
	const probePath = `${PROBE_PREFIX}${randomUUID()}.txt`;
	try {
		const writeResult = await backend.write(probePath, "madz-backend-probe");
		if (!writeResult || typeof writeResult !== "object") {
			violations.push(`backend "${name}" write() did not return a structured result object`);
		}
	} catch (err) {
		violations.push(`backend "${name}" write() threw: ${err.message}`);
	}

	try {
		const readResult = await backend.read(probePath);
		if (!readResult || typeof readResult !== "object") {
			violations.push(`backend "${name}" read() did not return a structured result object`);
		}
	} catch (err) {
		violations.push(`backend "${name}" read() threw: ${err.message}`);
	}

	return violations;
}

/**
 * Normalize a route prefix to a trailing-slash form (e.g. "/mine" → "/mine/").
 * @param {string} route - Route prefix from config.
 * @returns {string} The normalized route.
 */
function normalizeRoute(route) {
	return route.endsWith("/") ? route : `${route}/`;
}

/**
 * Load one configured backend entry: validate its path, import the module,
 * resolve the backend instance, and validate protocol conformance.
 * @param {string} name - Backend name (config record key).
 * @param {{ module: string, route: string }} entry - The config entry.
 * @param {string[]} allowedDirs - Directories the module may live in.
 * @returns {Promise<object>} The validated backend instance.
 * @throws {BackendRegistryError} On any validation, import, or protocol failure.
 */
async function loadBackendEntry(name, entry, allowedDirs) {
	const resolvedPath = validateBackendPath(entry.module, allowedDirs);

	let mod;
	try {
		mod = await import(pathToFileURL(resolvedPath).href);
	} catch (err) {
		throw new BackendRegistryError(
			`Backend "${name}" module failed to import: ${err.message}`,
			{ backend: name, path: resolvedPath },
		);
	}

	let backend;
	if (typeof mod.createBackend === "function") {
		backend = await mod.createBackend(entry);
	} else if (mod.default && typeof mod.default === "object") {
		backend = mod.default;
	} else {
		throw new BackendRegistryError(
			`Backend "${name}" module must export createBackend() or a default backend instance`,
			{ backend: name, path: resolvedPath },
		);
	}

	const violations = await validateBackendProtocol(backend, name);
	if (violations.length > 0) {
		throw new BackendRegistryError(
			`Backend "${name}" failed protocol validation: ${violations.join("; ")}`,
			{ backend: name, violations },
		);
	}

	return backend;
}

// In-flight load promise, keyed by the config object identity, so concurrent
// callers share a single load. Cleared when the load settles.
let inFlightLoad = null;
let inFlightKey = null;

/**
 * Load all enabled custom backends from config and return a routing map from
 * normalized route prefixes to backend instances. Invalid backends are logged
 * and skipped; this function never throws for an individual bad backend.
 * Concurrent calls with the same config share a single in-flight load.
 * @param {object} config - The resolved application config (uses `backends` and `cwd`).
 * @returns {Promise<Record<string, object>>} Routes map keyed by normalized route.
 */
export async function loadCustomBackends(config) {
	const backends = config?.backends ?? {};
	const names = Object.keys(backends);

	if (names.length === 0) return {};

	// Serialize concurrent loads for the same config identity.
	if (inFlightLoad && inFlightKey === config) {
		return inFlightLoad;
	}

	const load = (async () => {
		const allowedDirs = [config.cwd || process.cwd()];
		const routes = {};
		const reserved = new Set(["/memories/"]);

		for (const [name, entry] of Object.entries(backends)) {
			if (entry.enabled === false) continue;
			try {
				const route = normalizeRoute(entry.route);
				if (reserved.has(route)) {
					logger.warn(
						{ backend: name, route },
						"[backendRegistry] Custom route collides with a built-in route; skipping",
					);
					continue;
				}
				if (routes[route]) {
					logger.warn(
						{ backend: name, route },
						"[backendRegistry] Duplicate custom route; skipping",
					);
					continue;
				}
				const backend = await loadBackendEntry(name, entry, allowedDirs);
				routes[route] = backend;
				logger.info({ backend: name, route }, "[backendRegistry] Custom backend registered");
			} catch (err) {
				logger.warn(
					{ backend: name, error: err.message },
					"[backendRegistry] Custom backend skipped",
				);
			}
		}
		return routes;
	})();

	inFlightLoad = load;
	inFlightKey = config;
	try {
		return await load;
	} finally {
		inFlightLoad = null;
		inFlightKey = null;
	}
}