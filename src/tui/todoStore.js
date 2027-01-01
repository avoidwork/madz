/**
 * Todo store — folds `todo` tool stream events into renderable state for the
 * TODO panel.
 *
 * The streaming handler forwards `on_tool_start` / `on_tool_end` events whose
 * `name` is `"todo"`. This module provides pure functions to fold those events
 * into a store that the TODO panel renders. Keeping the logic pure makes it
 * trivially testable without a React render, mirroring `subagentStore.js`.
 *
 * Fold semantics:
 * - A `list` result carries a full `todos` array — an authoritative snapshot
 *   that replaces the store's list.
 * - `create` / `update` / `complete` / `delete` results carry the affected
 *   `key`; the matching `on_tool_start` input (which carries `action` and the
 *   mutation fields) is applied to the keyed item.
 * - The most recently mutated non-completed key is tracked as `lastTouchedKey`
 *   so the panel can render it as in-progress.
 * - Malformed or missing payloads are ignored without mutating the store.
 */

/**
 * Create an empty todo store.
 * @returns {{todos: Array<object>, lastTouchedKey: string | null}} An empty store.
 */
export function createTodoStore() {
	return { todos: [], lastTouchedKey: null };
}

/**
 * Parse a tool payload that may arrive as an object or a JSON string.
 * @param {unknown} payload - The raw payload from a tool event.
 * @returns {object | null} The parsed object, or null when unparseable.
 */
function parsePayload(payload) {
	if (payload && typeof payload === "object") return payload;
	if (typeof payload === "string") {
		try {
			const parsed = JSON.parse(payload);
			return parsed && typeof parsed === "object" ? parsed : null;
		} catch (_err) {
			return null;
		}
	}
	return null;
}

/**
 * Apply a targeted mutation (from the `on_tool_start` input) to a todo list.
 * Returns a new list; the input list is never mutated.
 * @param {Array<object>} todos - The current todo list.
 * @param {object} input - The tool input carrying `action` and mutation fields.
 * @returns {Array<object>} The updated list.
 */
function applyMutation(todos, input) {
	const key = typeof input.key === "string" ? input.key : null;
	const now = new Date().toISOString();

	switch (input.action) {
		case "create": {
			if (!key || typeof input.content !== "string") return todos;
			if (todos.some((t) => t.key === key)) return todos;
			return [
				...todos,
				{
					key,
					content: input.content,
					completed: input.completed === true,
					priority: input.priority || "medium",
					createdAt: now,
					updatedAt: now,
				},
			];
		}
		case "update": {
			return todos.map((t) =>
				t.key === key
					? {
							...t,
							...(typeof input.content === "string" ? { content: input.content } : {}),
							...(typeof input.completed === "boolean" ? { completed: input.completed } : {}),
							...(typeof input.priority === "string" ? { priority: input.priority } : {}),
							updatedAt: now,
						}
					: t,
			);
		}
		case "complete": {
			return todos.map((t) => (t.key === key ? { ...t, completed: true, updatedAt: now } : t));
		}
		case "delete": {
			return todos.filter((t) => t.key !== key);
		}
		default:
			return todos;
	}
}

/**
 * Fold a single todo tool event into the store. Returns a new store object so
 * React state updates are immutable. Events that are not `todo` tool events,
 * or that carry malformed payloads, return the store unchanged.
 * @param {{todos: Array<object>, lastTouchedKey: string | null}} store - The current store.
 * @param {object} event - An `on_tool_start` or `on_tool_end` event with `name === "todo"`.
 * @returns {{todos: Array<object>, lastTouchedKey: string | null}} The updated store.
 */
export function updateTodoStore(store, event) {
	if (!event || event.name !== "todo") return store;

	if (event.type === "on_tool_start") {
		// Remember the mutation input so the matching `on_tool_end` can apply it.
		const input = parsePayload(event.data?.input);
		if (!input || typeof input.action !== "string") return store;
		return { ...store, pendingInput: input };
	}

	if (event.type === "on_tool_end") {
		const output = parsePayload(event.data?.output);
		// A failed call changes nothing.
		if (!output || output.ok !== true) return store;

		// Snapshot: a `list` result carries the full todo array.
		if (Array.isArray(output.todos)) {
			return { ...store, todos: output.todos, lastTouchedKey: null, pendingInput: undefined };
		}

		// Targeted mutation: apply the remembered start input when it matches.
		const input = store.pendingInput;
		if (!input) return store;
		const todos = applyMutation(store.todos, input);
		if (todos === store.todos) {
			return { ...store, pendingInput: undefined };
		}
		const key = typeof input.key === "string" ? input.key : null;
		const touched = todos.find((t) => t.key === key && !t.completed);
		return {
			...store,
			todos,
			lastTouchedKey: touched ? key : null,
			pendingInput: undefined,
		};
	}

	return store;
}

/**
 * Derive the display status of a todo item.
 * @param {object} todo - A todo item (`{ key, completed, ... }`).
 * @param {{lastTouchedKey: string | null}} store - The current store.
 * @returns {"completed" | "in_progress" | "pending"} The derived status.
 */
export function deriveTodoStatus(todo, store) {
	if (todo.completed === true) return "completed";
	if (store.lastTouchedKey && todo.key === store.lastTouchedKey) return "in_progress";
	return "pending";
}

/**
 * Compute the aggregate progress summary for a store.
 * @param {{todos: Array<object>}} store - The current store.
 * @returns {{completed: number, total: number, percent: number}} The summary.
 */
export function summarizeTodos(store) {
	const total = store.todos.length;
	const completed = store.todos.filter((t) => t.completed === true).length;
	const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
	return { completed, total, percent };
}
