import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { InMemoryStore } from "@langchain/langgraph-checkpoint";
import { logger } from "../shared/logger.js";

/**
 * A persistent key-value store backed by a JSON file on disk.
 * Implements the BaseStore interface expected by deepagents' StoreBackend.
 *
 * Data is stored as a flat JSON object keyed by `namespace.join(":") + ":" + key`.
 * The file is created on first write and loaded on construction. Corrupt files
 * produce a clear error rather than a silent empty store.
 */
export class JsonFileStore {
	/** @type {Map<string, Map<string, {value: unknown, createdAt: Date, updatedAt: Date}>>} */
	#data = new Map();
	/** @type {string} */
	#filePath;
	/** @type {boolean} */
	#dirty = false;

	/**
	 * @param {string} filePath - Absolute path to the JSON store file
	 */
	constructor(filePath) {
		this.#filePath = filePath;
		this.#load();
	}

	/** Load the store from disk. Throws on corrupt data. */
	#load() {
		if (!existsSync(this.#filePath)) return;
		let raw;
		try {
			raw = readFileSync(this.#filePath, "utf-8");
		} catch (err) {
			throw new Error(`StoreBackend: cannot read store file '${this.#filePath}': ${err.message}`);
		}
		if (!raw.trim()) return;
		let parsed;
		try {
			parsed = JSON.parse(raw);
		} catch (err) {
			throw new Error(
				`StoreBackend: store file '${this.#filePath}' is corrupt (invalid JSON): ${err.message}`,
			);
		}
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
			throw new Error(
				`StoreBackend: store file '${this.#filePath}' has invalid structure (expected object)`,
			);
		}
		for (const [nsKey, items] of Object.entries(parsed)) {
			const nsMap = new Map();
			for (const [key, item] of Object.entries(items)) {
				nsMap.set(key, {
					value: item.value,
					createdAt: new Date(item.createdAt),
					updatedAt: new Date(item.updatedAt),
				});
			}
			this.#data.set(nsKey, nsMap);
		}
	}

	/** Persist the store to disk. */
	#flush() {
		if (!this.#dirty) return;
		const obj = {};
		for (const [nsKey, nsMap] of this.#data) {
			const items = {};
			for (const [key, item] of nsMap) {
				items[key] = {
					value: item.value,
					createdAt: item.createdAt.toISOString(),
					updatedAt: item.updatedAt.toISOString(),
				};
			}
			obj[nsKey] = items;
		}
		const dir = dirname(this.#filePath);
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
		writeFileSync(this.#filePath, JSON.stringify(obj, null, 2), "utf-8");
		this.#dirty = false;
	}

	/**
	 * Put a value into the store.
	 * @param {string[]} namespace - Namespace path segments
	 * @param {string} key - Item key
	 * @param {unknown} value - Value to store
	 */
	async put(namespace, key, value) {
		const nsKey = namespace.join(":");
		if (!this.#data.has(nsKey)) this.#data.set(nsKey, new Map());
		const nsMap = this.#data.get(nsKey);
		const now = new Date();
		if (nsMap.has(key)) {
			const item = nsMap.get(key);
			item.value = value;
			item.updatedAt = now;
		} else {
			nsMap.set(key, { value, createdAt: now, updatedAt: now });
		}
		this.#dirty = true;
		this.#flush();
	}

	/**
	 * Get a value from the store.
	 * @param {string[]} namespace - Namespace path segments
	 * @param {string} key - Item key
	 * @returns {unknown | null} The stored value, or null if not found
	 */
	async get(namespace, key) {
		const nsKey = namespace.join(":");
		const nsMap = this.#data.get(nsKey);
		if (!nsMap) return null;
		const item = nsMap.get(key);
		return item ? item.value : null;
	}

	/**
	 * Search items in a namespace prefix.
	 * @param {string[]} namespacePrefix - Namespace prefix to search
	 * @param {object} [options] - Search options
	 * @param {number} [options.limit=10] - Max results
	 * @returns {Array<{key: string, value: unknown, namespace: string[], createdAt: Date, updatedAt: Date}>}
	 */
	async search(namespacePrefix, options = {}) {
		const prefix = namespacePrefix.join(":");
		const limit = options.limit ?? 10;
		const results = [];
		for (const [nsKey, nsMap] of this.#data) {
			if (prefix === "" || nsKey === prefix || nsKey.startsWith(prefix + ":")) {
				for (const [key, item] of nsMap) {
					results.push({
						key,
						value: item.value,
						namespace: nsKey.split(":"),
						createdAt: item.createdAt,
						updatedAt: item.updatedAt,
					});
					if (results.length >= limit) return results;
				}
			}
		}
		return results;
	}

	/**
	 * Delete an item from the store.
	 * @param {string[]} namespace - Namespace path segments
	 * @param {string} key - Item key
	 */
	async delete(namespace, key) {
		const nsKey = namespace.join(":");
		const nsMap = this.#data.get(nsKey);
		if (nsMap) {
			nsMap.delete(key);
			this.#dirty = true;
			this.#flush();
		}
	}

	/** Flush any pending writes to disk. Called on shutdown. */
	flush() {
		this.#flush();
	}
}

/**
 * Resolve the namespace array for a given strategy and runtime context.
 * @param {"thread" | "assistant" | "static"} strategy - The namespace strategy
 * @param {object} context - Runtime context
 * @param {string} [context.threadId] - Current thread ID
 * @param {string} [context.assistantId] - Current assistant ID
 * @returns {string[]} The resolved namespace array
 */
export function resolveNamespace(strategy, context = {}) {
	switch (strategy) {
		case "thread":
			return ["madz", "thread", context.threadId || "default"];
		case "assistant":
			return ["madz", "assistant", context.assistantId || "default"];
		case "static":
			return ["madz", "static"];
		default:
			return ["madz", "thread", context.threadId || "default"];
	}
}

/**
 * Create the appropriate store instance based on configuration.
 * Returns an InMemoryStore when disabled, or a JsonFileStore when enabled.
 *
 * @param {object} config - The resolved config object
 * @param {string} config.appPath - Application root path
 * @param {object} [config.agent] - Agent config section
 * @param {object} [config.agent.memory] - Store backend config
 * @param {boolean} [config.agent.memory.enabled] - Whether persistent memory is enabled
 * @param {string} [config.agent.memory.storePath] - Relative path to the store file
 * @returns {{ store: InMemoryStore | JsonFileStore, persistent: boolean }}
 */
export function createStore(config) {
	const memoryConfig = config.agent?.memory;
	if (!memoryConfig?.enabled) {
		return { store: new InMemoryStore(), persistent: false };
	}

	const storePath = resolve(config.appPath || ".", memoryConfig.storePath);
	try {
		const store = new JsonFileStore(storePath);
		logger.info({ storePath }, "[store] Persistent memory store enabled");
		return { store, persistent: true };
	} catch (err) {
		logger.error(
			{ error: err.message, storePath },
			"[store] Failed to initialize persistent store; falling back to in-memory",
		);
		return { store: new InMemoryStore(), persistent: false };
	}
}
