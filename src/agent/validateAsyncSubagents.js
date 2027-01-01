import { filterUrl } from "../sandbox/urlFilter.js";
import { logger } from "../shared/logger.js";

const VALID_MODES = new Set(["isolated", "fork"]);
const CREDENTIAL_PATTERN = /^(?:Bearer|Basic)\s|^(?:sk|pk|key|token|secret|api[_-]?key)[-_:=]/i;

/**
 * Validate async subagent config entries at startup.
 *
 * Checks each entry's URL (scheme and parseability via the existing urlFilter),
 * mode (must be "isolated" or "fork"), and headers (advisory credential warning).
 * Invalid entries are logged and skipped; valid entries pass through.
 *
 * @param {Record<string, object>} entries - The subAgentsAsync config entries
 * @returns {{ valid: Array<[string, object]>, skipped: Array<{ name: string, reason: string }> }}
 */
export function validateAsyncSubagents(entries) {
	const valid = [];
	const skipped = [];

	for (const [name, entry] of Object.entries(entries)) {
		const reason = validateEntry(name, entry);
		if (reason) {
			logger.warn(`[validateAsyncSubagents] Skipping entry "${name}": ${reason}`);
			skipped.push({ name, reason });
		} else {
			warnCredentialHeaders(name, entry);
			valid.push([name, entry]);
		}
	}

	return { valid, skipped };
}

/**
 * Validate a single async subagent entry. Returns null if valid, or a
 * rejection reason string if invalid.
 * @param {string} name - The entry name
 * @param {object} entry - The entry config
 * @returns {string | null} Rejection reason, or null when valid
 */
function validateEntry(name, entry) {
	// graphId must be present and non-empty (defensive re-check)
	if (!entry.graphId || typeof entry.graphId !== "string" || entry.graphId.trim() === "") {
		return "missing or empty graphId";
	}

	// URL validation when present
	if (entry.url !== undefined) {
		if (typeof entry.url !== "string" || entry.url.trim() === "") {
			return "url is present but empty or not a string";
		}
		const result = filterUrl(entry.url, []);
		if (!result.allowed) {
			return `url rejected: ${result.reason}`;
		}
	}

	// Mode validation when present (defensive — Zod enum already enforces this)
	if (entry.mode !== undefined) {
		if (!VALID_MODES.has(entry.mode)) {
			return `invalid mode "${entry.mode}" (must be "isolated" or "fork")`;
		}
	}

	return null;
}

/**
 * Log an advisory warning when header values look like credentials.
 * Never echoes the header value itself.
 * @param {string} name - The entry name
 * @param {object} entry - The entry config
 */
function warnCredentialHeaders(name, entry) {
	if (!entry.headers || typeof entry.headers !== "object") return;
	for (const [key, value] of Object.entries(entry.headers)) {
		if (typeof value === "string" && CREDENTIAL_PATTERN.test(value)) {
			logger.warn(
				`[validateAsyncSubagents] Entry "${name}" header "${key}" appears to contain a credential value`,
			);
		}
	}
}
