/**
 * Shared mutable state for the skills domain tool.
 * @module tools/skills/state
 */

export let cwd = process.cwd();

/**
 * Set the working directory. Used by tests to override cwd.
 * Returns the previous cwd value.
 * @param {string} newCwd - The new working directory
 * @returns {string} The previous cwd value
 */
export function setCwd(newCwd) {
	const prev = cwd;
	cwd = newCwd;
	return prev;
}
