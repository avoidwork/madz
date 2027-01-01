/**
 * Pure rendering logic for the TUI todo dashboard.
 * Separated from the Ink component for testability.
 */

const STATUS_INDICATORS = Object.freeze({
	pending: "○",
	"in-progress": "◐",
	completed: "●",
});

/**
 * Compute the progress ratio from a todo list.
 * @param {Array<{ status: string }>} todos - The todo items
 * @returns {{ complete: number, total: number, percent: number }} Progress summary
 */
export function computeProgress(todos) {
	if (!Array.isArray(todos) || todos.length === 0) {
		return { complete: 0, total: 0, percent: 0 };
	}
	const total = todos.length;
	const complete = todos.filter((t) => t.status === "completed").length;
	const percent = Math.round((complete / total) * 100);
	return { complete, total, percent };
}

/**
 * Render a single todo item as a display string with status indicator.
 * @param {{ key?: string, content?: string, status: string }} todo - A todo item
 * @returns {string} Formatted display line
 */
export function renderTodoItem(todo) {
	const indicator = STATUS_INDICATORS[todo.status] || STATUS_INDICATORS.pending;
	const label = todo.content || todo.key || "(untitled)";
	return `${indicator} ${label}`;
}

/**
 * Render a bounded list of todo items with an overflow indicator.
 * @param {Array<{ status: string, content?: string, key?: string }>} todos - The todo items
 * @param {number} maxRows - Maximum rows to render
 * @returns {string[]} Array of display lines
 */
export function renderTodoList(todos, maxRows) {
	if (!Array.isArray(todos) || todos.length === 0) return [];
	const limit = maxRows > 0 ? maxRows : todos.length;
	const lines = todos.slice(0, limit).map(renderTodoItem);
	if (todos.length > limit) {
		lines.push(`  … ${todos.length - limit} more`);
	}
	return lines;
}
