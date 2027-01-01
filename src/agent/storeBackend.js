import { InMemoryStore } from "@langchain/langgraph";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { logger } from "../shared/logger.js";

/**
 * Default store file location, relative to the application root.
 * @type {string}
 */
const DEFAULT_STORE_PATH = "memory/store/store.json";

/**
 * A durable LangGraph store backed by a JSON file.
 *
 * Extends `InMemoryStore` so all store semantics (batch, search, namespaces)
 * are inherited unchanged. Adds file durability: the store hydrates from the
 * JSON file at construction and persists atomically (temp file + rename)
 * after every mutating batch, so items survive process restarts.
 */
export class PersistentStore extends InMemoryStore {
	/**
	 * @param {string} filePath - Absolute path to the JSON store file.
	 * @param {Record<string, { readOnly: boolean }>} [readOnlyNamespaces={}] - Per-namespace read-only config.
	 */
	constructor(filePath, readOnlyNamespaces = {}) {
		super();
		this.filePath = filePath;
		this.#readOnlyNamespaces = readOnlyNamespaces;
		this.#hydrate();
	}

	/** @type {Record<string, { readOnly: boolean }>} */
	#readOnlyNamespaces;

	/**
	 * Load previously persisted items from the store file. A missing file
	 * yields an empty store; a corrupt file is logged and ignored rather
	 * than crashing startup.
	 */
	#hydrate() {
		if (!existsSync(this.filePath)) return;
		try {
			const raw = JSON.parse(readFileSync(this.filePath, "utf-8"));
			if (!raw || typeof raw !== "object" || !Array.isArray(raw.items)) return;
			// Route through the inherited batch put operation directly (not
			// the async put wrapper) so hydration stays synchronous and does
			// not trigger a redundant persist.
			const operations = raw.items
				.filter((item) => item && Array.isArray(item.namespace) && typeof item.key === "string")
				.map((item) => ({ namespace: item.namespace, key: item.key, value: item.value ?? {} }));
			if (operations.length > 0) {
				void super.batch(operations);
			}
		} catch (err) {
			logger.warn(
				{ error: err.message, path: this.filePath },
				"[store] Corrupt store file ignored; starting with an empty store",
			);
		}
	}

	/**
	 * Persist the store contents to the JSON file atomically.
	 * Serializes all items across all namespaces into a flat list.
	 */
	async #persist() {
		try {
			const items = await this.#collectItems();
			const dir = dirname(this.filePath);
			if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
			const tmp = `${this.filePath}.tmp`;
			writeFileSync(tmp, JSON.stringify({ version: 1, items }, null, 2));
			renameSync(tmp, this.filePath);
		} catch (err) {
			logger.warn(
				{ error: err.message, path: this.filePath },
				"[store] Failed to persist store file",
			);
		}
	}

	/**
	 * Collect all items from the store via the public API surface.
	 * @returns {Promise<Array<{ namespace: string[], key: string, value: Record<string, unknown>, createdAt?: string, updatedAt?: string }>>}
	 */
	async #collectItems() {
		const items = [];
		const namespaces = await this.listNamespaces({ limit: Number.MAX_SAFE_INTEGER });
		for (const namespace of namespaces) {
			const results = await this.search(namespace, { limit: Number.MAX_SAFE_INTEGER });
			for (const item of results) {
				items.push({
					namespace: item.namespace,
					key: item.key,
					value: item.value,
					createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
					updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
				});
			}
		}
		return items;
	}

	/**
	 * Check if a namespace is read-only based on the first segment.
	 * @param {string[]} namespace - The namespace array to check.
	 * @returns {boolean} True if the namespace is read-only.
	 */
	#isReadOnly(namespace) {
		const keys = Object.keys(this.#readOnlyNamespaces);
		if (keys.length === 0) return false;
		const firstSegment = namespace[0];
		if (!firstSegment) return false;
		const entry = this.#readOnlyNamespaces[firstSegment];
		return entry?.readOnly === true;
	}

	/**
	 * Execute store operations, persisting to disk when any operation mutates.
	 * Rejects mutation operations targeting read-only namespaces.
	 * @param {readonly object[]} operations - LangGraph store operations.
	 * @returns {Promise<object[]>} Operation results.
	 */
	async batch(operations) {
		// Enforce read-only namespace restrictions on mutations.
		const hasReadOnly = Object.keys(this.#readOnlyNamespaces).length > 0;
		if (hasReadOnly) {
			for (const op of operations) {
				if (op && "value" in op && Array.isArray(op.namespace)) {
					if (this.#isReadOnly(op.namespace)) {
						throw new Error(
							`Namespace "${op.namespace.join("/")}" is read-only. ` +
								`Write to your own namespace instead.`,
						);
					}
				}
			}
		}
		const results = await super.batch(operations);
		const mutates = operations.some((op) => op && "value" in op);
		if (mutates) await this.#persist();
		return results;
	}
}

/**
 * Resolve the absolute store file path from config.
 * @param {object} config - Full application config (uses `agent.memory.storePath` and `appPath`).
 * @returns {string} Absolute path to the store JSON file.
 */
function resolveStorePath(config) {
	const configured = config?.agent?.memory?.storePath;
	const appPath = config?.appPath || process.cwd();
	const relative = configured || DEFAULT_STORE_PATH;
	return isAbsolute(relative) ? relative : resolve(appPath, relative);
}

/**
 * Create the persistent store for the agent's store channel.
 *
 * Returns `null` when persistent memory is disabled (`agent.memory.enabled`
 * false), signalling the caller to fall back to an ephemeral `InMemoryStore`.
 * When enabled, returns a {@link PersistentStore} hydrated from (and
 * persisted to) the configured store path.
 *
 * @param {object} config - Full application config containing `agent.memory`.
 * @returns {PersistentStore|null} The persistent store, or null when disabled.
 */
export function createPersistentStore(config) {
	const memory = config?.agent?.memory;
	if (!memory?.enabled) {
		return null;
	}
	const filePath = resolveStorePath(config);
	const dir = dirname(filePath);
	if (!existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
	}
	return new PersistentStore(filePath, memory.readOnlyNamespaces || {});
}

/**
 * Build a namespace factory for the deepagents StoreBackend from the
 * configured namespace strategy.
 *
 * Strategies:
 * - `"thread"` — `["memories", thread_id]` from the runnable config's
 *   `configurable.thread_id` (falls back to `"default"`).
 * - `"assistant"` — `["memories", assistant_id]` from the backend context's
 *   `assistantId` or config metadata (falls back to `"default"`).
 * - `"static"` — `["memories"]`, shared across all sessions.
 *
 * @param {"thread"|"assistant"|"static"} strategy - The configured namespace strategy.
 * @returns {(context?: { config?: { configurable?: Record<string, unknown>, metadata?: Record<string, unknown> }, assistantId?: string }) => string[]}
 *   A namespace factory suitable for `StoreBackendOptions.namespace`.
 */
export function createNamespaceFactory(strategy) {
	switch (strategy) {
		case "assistant":
			return (context = {}) => {
				const assistantId =
					context.assistantId ||
					context.config?.metadata?.assistant_id ||
					context.config?.configurable?.assistant_id ||
					"default";
				return ["memories", String(assistantId)];
			};
		case "static":
			return () => ["memories"];
		case "thread":
		default:
			return (context = {}) => {
				const threadId = context.config?.configurable?.thread_id || "default";
				return ["memories", String(threadId)];
			};
	}
}
