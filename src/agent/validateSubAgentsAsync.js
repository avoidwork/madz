import { filterUrl } from "../sandbox/urlFilter.js";
import { logger } from "../shared/logger.js";

const VALID_MODES = new Set(["isolated", "fork"]);

const CREDENTIAL_PATTERNS = [/bearer\s/i, /basic\s/i, /token=/i, /key=/i, /secret/i, /password/i];

/**
 * Redact query parameters from a URL for safe logging.
 * @param {string} url - The URL to redact
 * @returns {string} URL without query string
 */
function redactUrl(url) {
	try {
		const parsed = new URL(url);
		return `${parsed.origin}${parsed.pathname}`;
	} catch {
		return "[unparseable]";
	}
}

/**
 * Check if a header value contains credential-shaped patterns.
 * @param {string} value - The header value to inspect
 * @returns {boolean} True if the value looks like a credential
 */
function hasCredentialShape(value) {
	if (typeof value !== "string") return false;
	return CREDENTIAL_PATTERNS.some((pattern) => pattern.test(value));
}

/**
 * Validate a single subAgentsAsync entry and return whether it is valid.
 * Logs warnings for invalid entries.
 * @param {string} name - The entry name (config key)
 * @param {Object} entry - The entry to validate
 * @param {string[]} allowlist - The outbound URL allowlist
 * @returns {boolean} True if the entry is valid
 */
function validateEntry(name, entry, allowlist) {
	// 1. graphId must be present and non-empty
	if (!entry.graphId || typeof entry.graphId !== "string" || entry.graphId.trim() === "") {
		logger.warn(
			{ entry: name },
			`[subAgentsAsync] Skipping "${name}": graphId is missing or empty`,
		);
		return false;
	}

	// 2. url (when present) must pass the outbound URL allowlist
	if (entry.url !== undefined) {
		const result = filterUrl(entry.url, allowlist);
		if (!result.allowed) {
			logger.warn(
				{ entry: name, url: redactUrl(entry.url) },
				`[subAgentsAsync] Skipping "${name}": ${result.reason}`,
			);
			return false;
		}
	}

	// 3. mode (when present) must be a valid value
	if (entry.mode !== undefined) {
		if (!VALID_MODES.has(entry.mode)) {
			logger.warn(
				{ entry: name, mode: entry.mode },
				`[subAgentsAsync] Skipping "${name}": invalid mode "${entry.mode}" (must be isolated or fork)`,
			);
			return false;
		}
	}

	// 4. headers (when present) — warn about credential-shaped values
	if (entry.headers !== undefined && typeof entry.headers === "object") {
		for (const [key, value] of Object.entries(entry.headers)) {
			if (hasCredentialShape(value)) {
				logger.warn(
					{ entry: name, header: key },
					`[subAgentsAsync] Warning: "${name}" has credential-shaped header "${key}" (value redacted)`,
				);
				// Warn-only: do not reject the entry
			}
		}
	}

	return true;
}

/**
 * Validate all entries in config.subAgentsAsync at startup.
 *
 * Returns a new config object with `subAgentsAsync` replaced by only the
 * valid entries. Invalid entries are logged and excluded. The function
 * never throws — all errors are caught and logged.
 *
 * @param {Object} config - The resolved config object
 * @returns {Object} A new config object with validated subAgentsAsync entries
 */
export function validateSubAgentsAsync(config) {
	const entries = config?.subAgentsAsync ?? {};
	const allowlist = config?.api?.allowlist ?? [];

	if (Object.keys(entries).length === 0) {
		return config;
	}

	const valid = {};

	for (const [name, entry] of Object.entries(entries)) {
		try {
			if (validateEntry(name, entry, allowlist)) {
				valid[name] = entry;
			}
		} catch (err) {
			logger.warn(
				{ entry: name, error: err.message },
				`[subAgentsAsync] Skipping "${name}": unexpected validation error`,
			);
		}
	}

	return {
		...config,
		subAgentsAsync: valid,
	};
}
