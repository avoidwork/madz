import { BaseStore } from "@langchain/langgraph-checkpoint";
import { StoreBackend } from "deepagents";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { redactPIIFromObject } from "../shared/logger.js";

/**
 * Namespace root shared by every madz store scope.
 * @type {string[]}
 */
const NAMESPACE_ROOT = Object.freeze(["madz"]);

/**
 * Characters rejected in namespace labels and scope components. Mirrors the
 * underlying store's validation (no `.`, `:`, NUL, empty) plus path traversal.
 * @type {RegExp}
 */
const UNSAFE_LABEL_RE = /[.:\0/\\]/;

/**
 * Serialize store mutations so concurrent writes apply in order and the
 * backing file is never written concurrently. Per-instance: each FileStore
 * chains its own writes.
 * @type {Promise<void>}
 */
const NO_OP = Promise.resolve();

/**
 * Assert a namespace label is safe: non-empty, free of traversal sequences
 * and characters the underlying store rejects.
 * @param {string} label - The namespace label to validate
 * @param {string} field - Human-readable field name for the error message
 * @returns {string} The validated label
 * @throws {Error} When the label is unsafe
 */
function assertSafeLabel(label, field) {
	if (typeof label !== "string" || label.length === 0) {
		throw new Error(`Invalid ${field}: label must be a non-empty string`);
	}
	if (UNSAFE_LABEL_RE.test(label) || label === "..") {
		throw new Error(
			`Invalid ${field}: label "${label}" contains disallowed characters or traversal sequences`,
		);
	}
	return label;
}

/**
 * Validate a full namespace array.
 * @param {string[]} namespace - The namespace to validate
 * @param {string} field - Human-readable field name for the error message
 * @returns {string[]} The validated namespace
 * @throws {Error} When any label is unsafe
 */
function assertSafeNamespace(namespace, field) {
	if (!Array.isArray(namespace) || namespace.length === 0) {
		throw new Error(`Invalid ${field}: namespace must be a non-empty array`);
	}
	return namespace.map((label) => assertSafeLabel(label, field));
}

/**
 * Durable LangGraph store backed by a single JSON document on disk.
 *
 * The whole store is persisted as `{ version, items }` where `items` maps a
 * NUL-joined namespace to a map of key → item. Writes are atomic (temp file +
 * rename) and serialized through an internal promise chain. An absent file is
 * treated as an empty store; a corrupt file raises a clear error naming the
 * path instead of silently returning nothing. String values pass through the
 * shared PII redactor before persisting.
 */
export class FileStore extends BaseStore {
	#storePath;
	#data;
	#loaded;
	#writeChain = NO_OP;

	/**
	 * @param {string} storePath - Absolute path to the JSON store file
	 */
	constructor(storePath) {
		super();
		this.#storePath = resolve(storePath);
		this.#data = new Map();
		this.#loaded = this.#load();
	}

	/**
	 * Load (or initialize) the store document from disk.
	 * @returns {Promise<void>}
	 * @throws {Error} When the file exists but is not valid JSON
	 */
	async #load() {
		if (!existsSync(this.#storePath)) return;
		let raw;
		try {
			raw = await readFile(this.#storePath, "utf8");
		} catch (err) {
			throw new Error(`Store file "${this.#storePath}" is unreadable: ${err.message}`);
		}
		let parsed;
		try {
			parsed = JSON.parse(raw);
		} catch {
			throw new Error(
				`Store file "${this.#storePath}" is corrupt (invalid JSON). ` +
					`Fix or remove the file to start a fresh store.`,
			);
		}
		if (parsed === null || typeof parsed !== "object" || typeof parsed.items !== "object") {
			throw new Error(`Store file "${this.#storePath}" is corrupt (unexpected shape).`);
		}
		for (const [nsKey, items] of Object.entries(parsed.items)) {
			this.#data.set(nsKey, new Map(Object.entries(items)));
		}
	}

	/**
	 * Persist the in-memory document to disk atomically.
	 * @returns {Promise<void>}
	 */
	async #persist() {
		const items = {};
		for (const [nsKey, map] of this.#data) {
			items[nsKey] = Object.fromEntries(map);
		}
		const doc = JSON.stringify({ version: 1, items }, null, 2);
		const tmpPath = `${this.#storePath}.tmp`;
		await mkdir(dirname(this.#storePath), { recursive: true });
		await writeFile(tmpPath, doc, "utf8");
		await rename(tmpPath, this.#storePath);
	}

	/**
	 * Run a mutation through the serialized write chain, then persist.
	 * @param {() => void} mutate - Synchronous mutation of the in-memory document
	 * @returns {Promise<void>}
	 */
	async #mutate(mutate) {
		const run = async () => {
			await this.#loaded;
			mutate();
			await this.#persist();
		};
		const next = this.#writeChain.then(run, run);
		this.#writeChain = next.catch(() => {});
		await next;
	}

	/**
	 * Execute a batch of store operations. Supports get, put, and search
	 * operations; list-namespaces operations are not supported.
	 * @param {Object[]} operations - LangGraph store operations
	 * @returns {Promise<any[]>} Results matching the operations
	 */
	async batch(operations) {
		await this.#loaded;
		const results = [];
		const puts = [];
		for (const op of operations) {
			if ("namespace" in op && "key" in op && !("value" in op)) {
				const map = this.#data.get(op.namespace.join("\u0000"));
				results.push(map?.get(op.key) ?? null);
			} else if ("namespacePrefix" in op) {
				results.push(this.#search(op));
			} else if ("value" in op) {
				puts.push(op);
				results.push(null);
			} else {
				throw new Error("FileStore does not support list-namespaces operations");
			}
		}
		if (puts.length > 0) {
			await this.#mutate(() => {
				for (const op of puts) {
					const nsKey = op.namespace.join("\u0000");
					if (!this.#data.has(nsKey)) this.#data.set(nsKey, new Map());
					const map = this.#data.get(nsKey);
					if (op.value === null) {
						map.delete(op.key);
					} else {
						const now = new Date().toISOString();
						const existing = map.get(op.key);
						map.set(op.key, {
							key: op.key,
							namespace: op.namespace,
							value: redactPIIFromObject(op.value),
							createdAt: existing?.createdAt ?? now,
							updatedAt: now,
						});
					}
				}
			});
		}
		return results;
	}

	/**
	 * Search items under a namespace prefix.
	 * @param {{namespacePrefix: string[], filter?: Object, limit?: number, offset?: number}} op - Search operation
	 * @returns {Object[]} Matching items
	 */
	#search(op) {
		const prefix = op.namespacePrefix.join("\u0000");
		const matches = [];
		for (const [nsKey, map] of this.#data) {
			if (prefix !== "" && nsKey !== prefix && !nsKey.startsWith(`${prefix}\u0000`)) continue;
			for (const item of map.values()) {
				if (op.filter && !this.#matchesFilter(item, op.filter)) continue;
				matches.push(item);
			}
		}
		const offset = op.offset ?? 0;
		const limit = op.limit ?? 10;
		return matches.slice(offset, offset + limit);
	}

	/**
	 * Check an item's value against a metadata filter (exact key equality).
	 * @param {Object} item - The store item
	 * @param {Object} filter - The filter document
	 * @returns {boolean} True when every filter key matches
	 */
	#matchesFilter(item, filter) {
		return Object.entries(filter).every(([k, v]) => item.value?.[k] === v);
	}
}

/**
 * Create a deepagents StoreBackend wired to a durable store, scoped by the
 * configured namespace strategy.
 *
 * The namespace is resolved per request from the LangGraph runnable config:
 * - `thread` → `["madz", "thread", <thread_id>]`
 * - `assistant` → `["madz", "assistant", <assistant_id>]`
 * - `static` → `["madz", "static"]`
 *
 * @param {Object} options - Factory options
 * @param {("thread"|"assistant"|"static")} options.strategy - Namespace strategy
 * @param {FileStore} options.store - The durable store to write through
 * @returns {StoreBackend} A StoreBackend scoped by the strategy
 * @throws {Error} When the strategy is unknown or a resolved label is unsafe
 */
export function createStoreBackend({ strategy, store }) {
	if (!["thread", "assistant", "static"].includes(strategy)) {
		throw new Error(`Unknown memory namespace strategy: "${strategy}"`);
	}
	const namespaceFactory = ({ config }) => {
		const configurable = config?.configurable ?? {};
		const metadata = config?.metadata ?? {};
		if (strategy === "static") {
			return assertSafeNamespace([...NAMESPACE_ROOT, "static"], "namespace");
		}
		if (strategy === "thread") {
			const threadId = configurable.thread_id;
			if (typeof threadId !== "string" || threadId.length === 0) {
				throw new Error(
					'Memory namespace strategy "thread" requires a thread_id in the runnable config',
				);
			}
			return assertSafeNamespace([...NAMESPACE_ROOT, "thread", threadId], "namespace");
		}
		const assistantId = metadata.assistant_id ?? configurable.assistant_id;
		if (typeof assistantId !== "string" || assistantId.length === 0) {
			throw new Error(
				'Memory namespace strategy "assistant" requires an assistant_id in the runnable config',
			);
		}
		return assertSafeNamespace([...NAMESPACE_ROOT, "assistant", assistantId], "namespace");
	};
	const backend = new StoreBackend({ store, namespace: namespaceFactory });
	// Expose the factory so callers (and tests) can resolve namespaces
	// directly, outside a LangGraph execution context.
	backend.resolveNamespace = namespaceFactory;
	return backend;
}

/**
 * Resolve and validate the durable store path against the memory directory.
 * The store must live inside the memory directory so it stays within the
 * sandbox path allowlist.
 * @param {string} appPath - Application root path
 * @param {string} memoryDir - Memory directory (relative or absolute)
 * @param {string} storePath - Configured store path (relative to appPath)
 * @returns {string} The resolved absolute store path
 * @throws {Error} When the resolved path escapes the memory directory
 */
export function resolveStorePath(appPath, memoryDir, storePath) {
	const resolved = resolve(appPath || ".", storePath);
	const memoryRoot = resolve(appPath || ".", memoryDir);
	const relative = resolved.startsWith(memoryRoot + sep)
		? resolved.slice(memoryRoot.length + 1)
		: null;
	if (relative === null) {
		throw new Error(
			`Store path "${storePath}" resolves outside the memory directory "${memoryDir}"`,
		);
	}
	return resolved;
}
