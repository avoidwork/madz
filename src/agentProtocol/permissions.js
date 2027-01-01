// ---------------------------------------------------------------------------
// Agent Protocol — per-user permission override resolution
// ---------------------------------------------------------------------------
// Resolves a user's permission profile by shallow-merging a per-user override
// profile over a defaults profile. Keys that could pollute an object prototype
// are ignored. This is the integration point for per-user sandbox permission
// overrides; wiring it into sandbox tool execution is a separate concern.

/** Keys never copied from an override profile. */
const FORBIDDEN_KEYS = Object.freeze(["__proto__", "constructor", "prototype"]);

/**
 * Resolve a user's permission profile.
 *
 * Shallow-merges the user's override profile (from `perUser[userId]`) over the
 * `defaults` profile. Override keys win; defaults fill gaps. Users without an
 * override receive the defaults unchanged. Prototype-pollution keys in an
 * override profile are ignored.
 *
 * @param {object} defaults - The default permission profile.
 * @param {Object<string, object>} [perUser] - Per-user override profiles keyed by user id.
 * @param {string|null} userId - The user id to resolve, or null for the defaults.
 * @returns {object} The resolved permission profile.
 */
export function resolveUserPermissions(defaults, perUser = {}, userId = null) {
	const result = { ...defaults };
	if (!userId) return result;
	const override = perUser[userId];
	if (!override || typeof override !== "object") return result;
	for (const key of Object.keys(override)) {
		if (FORBIDDEN_KEYS.includes(key)) continue;
		result[key] = override[key];
	}
	return result;
}
