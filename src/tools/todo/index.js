import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { readFile, writeFile, mkdir, access, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { loadConfig } from "../../config/loader.js";
import { assertSessionId } from "../../session/sessionId.js";

const config = loadConfig();
// Resolve app files against the immutable application root, not the mutable
// process.cwd() that the TUI moves via safeChdir() on a /projects switch.
const cwd = loadConfig().appPath;

const DEFAULT_FILE = join(cwd, config.memory.toolsDir, "todo.json");

/**
 * Resolve the todo storage path for the current invocation.
 *
 * Each session maintains its own independent todo list, so the storage file is
 * namespaced by the session ID carried in the RunnableConfig
 * (`configurable.thread_id`). The session ID is validated with `assertSessionId`
 * before being used in the filename, preventing path traversal. When no session
 * context is available (e.g. direct calls in tests or a single-session run), the
 * tool falls back to the shared `todo.json` so existing behavior is unaffected.
 * @param {object} [runnableConfig] - The LangChain RunnableConfig for this call
 * @returns {string} The todo storage file path
 */
export function resolveTodoFilePath(runnableConfig) {
	const sessionId = runnableConfig?.configurable?.thread_id;
	if (sessionId) {
		try {
			assertSessionId(sessionId);
			return join(cwd, config.memory.toolsDir, `todo-${sessionId}.json`);
		} catch (_err) {
			// Invalid session ID — fall back to the shared file.
			return DEFAULT_FILE;
		}
	}
	return DEFAULT_FILE;
}
const VALID_ACTIONS = ["create", "update", "complete", "delete", "list", "clear"];
const VALID_PRIORITIES = ["low", "medium", "high"];

/**
 * Check if a file path exists.
 * @param {string} filePath - File path to check
 * @returns {Promise<boolean>}
 */
async function pathExists(filePath) {
	try {
		await access(filePath);
		return true;
	} catch (_err) {
		return false;
	}
}

/**
 * Load the todo list from file storage.
 * @param {string} filePath - Path to the todo JSON file
 * @returns {Promise<{ todos: Array<object> }>}
 */
async function loadTodos(filePath) {
	if (!(await pathExists(filePath))) {
		return { todos: [] };
	}
	const content = await readFile(filePath, "utf-8");
	try {
		return JSON.parse(content);
	} catch (_err) {
		// Corrupted file — treat as empty rather than rejecting the call.
		return { todos: [] };
	}
}

/**
 * Mutex that serializes read-modify-write operations on the todo file, so
 * concurrent calls never interleave their load/mutate/save cycles.
 * @type {Promise<void>}
 */
let mutex = Promise.resolve();

/**
 * Run a critical section under the mutex.
 * @param {() => Promise<object>} fn - The critical section to run
 * @returns {Promise<object>} The result of the critical section
 */
async function withLock(fn) {
	const run = mutex.then(fn, fn);
	mutex = run.then(
		() => {},
		() => {},
	);
	return run;
}

/**
 * Save the todo list to file storage. Writes to a temp file then renames it
 * into place, so a reader never observes a partially-written file.
 * @param {string} filePath - Path to the todo JSON file
 * @param {{ todos: Array<object> }} data - Todo data
 * @returns {Promise<void>}
 */
async function saveTodos(filePath, data) {
	await mkdir(dirname(filePath), { recursive: true });
	const tmpPath = filePath + ".tmp";
	await writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
	await rename(tmpPath, filePath);
}

/**
 * Find a todo by its key.
 * @param {{ todos: Array<object> }} data - Todo data
 * @param {string} key - The key to find
 * @returns {{ found: boolean, todo: object | null }}
 */
export function findTodoByKey(data, key) {
	const todo = data.todos.find((t) => t.key === key);
	return { found: !!todo, todo: todo || null };
}

/**
 * Validate that required fields are present in the input.
 * @param {object} input - The tool input object
 * @param {string[]} fields - Array of field names that must be present
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateRequired(input, fields) {
	const missing = fields.filter((f) => input[f] === undefined || input[f] === "");
	if (missing.length > 0) {
		return { valid: false, error: `${missing[0]} missing` };
	}
	return { valid: true, error: null };
}

/**
 * Sort todos by priority (high > medium > low). The sort is stable, so within
 * a priority group the stored array order is preserved. Missing priority
 * defaults to medium.
 * @param {Array<object>} todos - Todos to sort
 * @returns {Array<object>} Sorted todos
 */
function sortTodos(todos) {
	const rank = { high: 0, medium: 1, low: 2 };
	return [...todos].sort((a, b) => {
		const pa = rank[a.priority] ?? 1;
		const pb = rank[b.priority] ?? 1;
		return pa - pb;
	});
}

/**
 * Core todo logic implementing create, update, complete, delete, list, and
 * clear actions.
 * @param {object} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {string} [options.filePath] - Path to the todo JSON file (default: memory/tools/todo.json)
 * @param {number} [options.maxTodos] - Maximum number of todos allowed
 * @returns {Promise<object>} Result of the operation
 */
export async function todoImpl(input, options = {}) {
	const filePath = options.filePath || DEFAULT_FILE;
	const maxTodos = options.maxTodos;
	const { action } = input;

	return withLock(async () => {
		switch (action) {
			case "create": {
				const validation = validateRequired(input, ["key", "content"]);
				if (!validation.valid) {
					return { ok: false, error: `create requires: ${validation.error}` };
				}

				const data = await loadTodos(filePath);

				if (maxTodos && data.todos.length >= maxTodos) {
					return { ok: false, error: `max todos (${maxTodos}) reached` };
				}

				const existing = findTodoByKey(data, input.key);
				if (existing.found) {
					return { ok: false, error: `key '${input.key}' already exists` };
				}

				const now = new Date().toISOString();
				data.todos.push({
					key: input.key,
					content: input.content,
					completed: input.completed || false,
					priority: input.priority || "medium",
					createdAt: now,
					updatedAt: now,
				});

				await saveTodos(filePath, data);
				return { ok: true, key: input.key };
			}

			case "update": {
				const validation = validateRequired(input, ["key"]);
				if (!validation.valid) {
					return { ok: false, error: `update requires: ${validation.error}` };
				}

				const data = await loadTodos(filePath);
				const { found, todo } = findTodoByKey(data, input.key);
				if (!found) {
					return { ok: false, error: `Todo with key '${input.key}' not found` };
				}

				if (input.content !== undefined) {
					todo.content = input.content;
				}
				if (input.completed !== undefined) {
					todo.completed = input.completed;
				}
				if (input.priority !== undefined) {
					todo.priority = input.priority;
				}
				todo.updatedAt = new Date().toISOString();

				await saveTodos(filePath, data);
				return { ok: true, key: input.key };
			}

			case "complete": {
				const validation = validateRequired(input, ["key"]);
				if (!validation.valid) {
					return { ok: false, error: `complete requires: ${validation.error}` };
				}

				const data = await loadTodos(filePath);
				const { found, todo } = findTodoByKey(data, input.key);
				if (!found) {
					return { ok: false, error: `Todo with key '${input.key}' not found` };
				}

				todo.completed = true;
				todo.updatedAt = new Date().toISOString();
				await saveTodos(filePath, data);
				return { ok: true, key: input.key };
			}

			case "delete": {
				const validation = validateRequired(input, ["key"]);
				if (!validation.valid) {
					return { ok: false, error: `delete requires: ${validation.error}` };
				}

				const data = await loadTodos(filePath);
				const index = data.todos.findIndex((t) => t.key === input.key);
				if (index === -1) {
					return { ok: false, error: `Todo with key '${input.key}' not found` };
				}

				data.todos.splice(index, 1);
				await saveTodos(filePath, data);
				return { ok: true, key: input.key };
			}

			case "list": {
				const data = await loadTodos(filePath);
				const filter = input.filter;

				let todos = data.todos;
				if (filter === "pending") {
					todos = data.todos.filter((t) => !t.completed);
				} else if (filter === "completed") {
					todos = data.todos.filter((t) => t.completed);
				}

				todos = sortTodos(todos);
				return { ok: true, todos, total: todos.length };
			}

			case "clear": {
				if (input.confirm !== true) {
					return { ok: false, error: "clear requires confirm: true" };
				}
				await saveTodos(filePath, { todos: [] });
				return { ok: true };
			}

			default:
				return {
					ok: false,
					error: `Unknown action: '${action}'. Valid actions: ${VALID_ACTIONS.join(", ")}`,
				};
		}
	});
}

/**
 * Task management tool with create, update, complete, delete, list, and clear
 * actions. Uses string keys for todo identification and returns structured
 * JSON responses. Todos carry priority (low/medium/high), createdAt, and
 * updatedAt. Persists to memory/tools/todo.json.
 */
export const todo = tool(
	(input, runnableConfig) =>
		todoImpl(input, {
			filePath: resolveTodoFilePath(runnableConfig),
			maxTodos: config.memory.maxTodos,
		}),
	{
		name: "todo",
		description:
			"Task management tool. Actions: create (add a todo by key), update (modify by key), complete (mark done by key), delete (remove by key), list (all or filter by pending/completed), clear (remove all, requires confirm: true). Todos carry priority (low/medium/high), createdAt, and updatedAt. Persists to a session-scoped file (memory/tools/todo-<sessionId>.json), falling back to memory/tools/todo.json when no session context is available.",
		schema: z.object({
			action: z
				.enum(["create", "update", "complete", "delete", "list", "clear"])
				.describe("Action to perform"),
			key: z
				.string()
				.optional()
				.describe("Todo key for create, update, complete, and delete actions."),
			content: z
				.string()
				.optional()
				.describe("Content for create or update action. Free text — non-ASCII preserved."),
			completed: z.boolean().optional().describe("Completion status for create or update action"),
			priority: z
				.enum(VALID_PRIORITIES)
				.optional()
				.describe("Priority for create or update action (low, medium, high)"),
			filter: z
				.enum(["all", "pending", "completed"])
				.optional()
				.describe("Filter for list action (all, pending, completed)"),
			confirm: z.boolean().optional().describe("Set to true to confirm a destructive clear action"),
		}),
	},
);
