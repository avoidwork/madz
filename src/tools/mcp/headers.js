/**
 * Normalize and validate MCP server HTTP header names.
 *
 * The config loader materializes `MCP_<SERVER>_HEADERS_<HEADER>` environment
 * variables into `mcp.<server>.headers.<header>`. Because environment variable
 * names cannot contain hyphens, a header like `X-Api-Key` is encoded as
 * `MCP_<SERVER>_HEADERS_X_API_KEY` and materializes as the config key
 * `X_API_KEY` (underscore, not hyphen). This module normalizes those
 * env-derived header names back to hyphenated HTTP header names and validates
 * them against the RFC 7230 `token` production to guard against header/CRLF
 * injection.
 *
 * YAML-configured headers that already use hyphens pass through unchanged
 * (no underscore present, so no transformation is applied).
 */

/**
 * RFC 7230 `token` production: `tchar` characters only.
 * A header name must match this to be a valid HTTP header name.
 * @type {RegExp}
 */
const TOKEN_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/**
 * Normalize a single header name derived from an environment variable.
 *
 * Replaces underscores with hyphens (so `X_API_KEY` → `X-API-KEY`) and
 * validates the result against the RFC 7230 token rules. Returns `null` when
 * the name is not a valid token (e.g. contains a space, CR, or LF), so the
 * caller can drop it rather than send an invalid header.
 *
 * @param {string} name - The header name to normalize.
 * @returns {string|null} The normalized header name, or `null` if invalid.
 */
export function normalizeHeaderName(name) {
	if (typeof name !== "string" || name.length === 0) return null;
	const normalized = name.replace(/_/g, "-");
	return TOKEN_RE.test(normalized) ? normalized : null;
}

/**
 * Normalize and validate a headers record.
 *
 * Applies `normalizeHeaderName` to each key, dropping any header whose name is
 * not a valid RFC 7230 token. Header values are passed through unchanged.
 *
 * @param {Record<string, string>} [headers] - The headers record to normalize.
 * @returns {Record<string, string>} A new record with normalized header names.
 */
export function normalizeHeaders(headers) {
	if (!headers || typeof headers !== "object") return {};
	const result = {};
	for (const [name, value] of Object.entries(headers)) {
		const normalized = normalizeHeaderName(name);
		if (normalized !== null) {
			result[normalized] = value;
		}
	}
	return result;
}
