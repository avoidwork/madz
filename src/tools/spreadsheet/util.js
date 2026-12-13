/**
 * Shared utilities for spreadsheet computation.
 * @module spreadsheet/util
 */

/**
 * Safely convert a value to a number.
 * @param {*} v - Value to convert
 * @returns {number} Numeric value, or 0 if not convertible
 */
export function safeNumber(v) {
	if (typeof v === "number") return v;
	if (typeof v === "string") {
		const n = Number(v);
		return isNaN(n) ? 0 : n;
	}
	if (v instanceof Date) return v.getTime();
	return 0;
}
