import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// Agent Protocol — thread registry & key-value store
// ---------------------------------------------------------------------------
// The thread registry owns thread lifecycle (create/get/patch/delete) and maps
// protocol thread ids to LangGraph `thread_id` config. Durable state lives in
// the checkpointer (wired by the server); the registry itself is process-local.
// The store is a process-local key-value Map shaped for a future durable
// backend.

/**
 * Create a thread registry.
 * @returns {{
 *   create: (metadata?: object, owner?: string|null) => object,
 *   get: (threadId: string) => object|undefined,
 *   patch: (threadId: string, patch: object) => object|undefined,
 *   remove: (threadId: string) => boolean,
 *   list: () => object[],
 * }}
 */
export function createThreadRegistry() {
	/** @type {Map<string, {thread_id: string, status: string, owner: string|null, metadata: object, created_at: string, updated_at: string}>} */
	const threads = new Map();

	/**
	 * Create a new thread with a generated id.
	 * @param {object} [metadata] - Optional initial metadata.
	 * @param {string|null} [owner] - Optional owning user id for multi-tenancy.
	 * @returns {object} The created thread.
	 */
	function create(metadata = {}, owner = null) {
		const threadId = randomUUID();
		const now = new Date().toISOString();
		const thread = {
			thread_id: threadId,
			status: "idle",
			owner: owner ?? null,
			metadata,
			created_at: now,
			updated_at: now,
		};
		threads.set(threadId, thread);
		return { ...thread };
	}

	/**
	 * Get a thread by id.
	 * @param {string} threadId - The thread id.
	 * @returns {object|undefined} A copy of the thread, or undefined.
	 */
	function get(threadId) {
		const thread = threads.get(threadId);
		return thread ? { ...thread } : undefined;
	}

	/**
	 * Patch a thread's metadata and/or status.
	 * @param {string} threadId - The thread id.
	 * @param {object} patch - Fields to update (`metadata`, `status`).
	 * @returns {object|undefined} The updated thread, or undefined when missing.
	 */
	function patch(threadId, patch) {
		const thread = threads.get(threadId);
		if (!thread) return undefined;
		if (patch.metadata !== undefined) thread.metadata = { ...thread.metadata, ...patch.metadata };
		if (patch.status !== undefined) thread.status = patch.status;
		thread.updated_at = new Date().toISOString();
		return { ...thread };
	}

	/**
	 * Remove a thread from the registry.
	 * @param {string} threadId - The thread id.
	 * @returns {boolean} True when a thread was removed.
	 */
	function remove(threadId) {
		return threads.delete(threadId);
	}

	/**
	 * List all threads.
	 * @returns {object[]} Copies of every thread.
	 */
	function list() {
		return [...threads.values()].map((thread) => ({ ...thread }));
	}

	return { create, get, patch, remove, list };
}

/**
 * Create a process-local key-value store for the `/store/items` endpoints.
 * @returns {{
 *   put: (namespace: string[], key: string, value: any) => object,
 *   search: (namespace: string[], options?: {limit?: number, offset?: number}) => object[],
 * }}
 */
export function createStore() {
	/** @type {Map<string, Map<string, {key: string, value: any, created_at: string, updated_at: string}>>} */
	const namespaces = new Map();

	/**
	 * Serialize a namespace path into a map key.
	 * @param {string[]} namespace - The namespace path.
	 * @returns {string} The serialized key.
	 */
	function nsKey(namespace) {
		return namespace.join("\u0000");
	}

	/**
	 * Upsert an item under a (namespace, key) pair.
	 * @param {string[]} namespace - The namespace path.
	 * @param {string} key - The item key.
	 * @param {any} value - The item value.
	 * @returns {object} The stored item.
	 */
	function put(namespace, key, value) {
		const ns = nsKey(namespace);
		if (!namespaces.has(ns)) namespaces.set(ns, new Map());
		const items = namespaces.get(ns);
		const now = new Date().toISOString();
		const existing = items.get(key);
		const item = {
			key,
			value,
			created_at: existing ? existing.created_at : now,
			updated_at: now,
		};
		items.set(key, item);
		return { ...item };
	}

	/**
	 * Search items within a namespace.
	 * @param {string[]} namespace - The namespace path.
	 * @param {Object} [options]
	 * @param {number} [options.limit] - Maximum items to return.
	 * @param {number} [options.offset] - Items to skip.
	 * @returns {object[]} The matching items.
	 */
	function search(namespace, options = {}) {
		const items = [...(namespaces.get(nsKey(namespace))?.values() ?? [])].map((item) => ({
			...item,
		}));
		const offset = options.offset ?? 0;
		const limit = options.limit ?? items.length;
		return items.slice(offset, offset + limit);
	}

	return { put, search };
}
