import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

/**
 * Path to the MCP OAuth token store, keyed by server name. The module owns
 * where the data lives on disk; callers only ever address it by key.
 * @type {string}
 */
const STORE_PATH = join(__dirname, "../../../memory/mcp_auth.json");

/**
 * Read the entire token store from disk.
 * @returns {Promise<Record<string, object>>} The parsed store, or `{}` when the
 *   file is missing or corrupt.
 */
async function readStore() {
	try {
		return JSON.parse(await readFile(STORE_PATH, "utf-8"));
	} catch {
		return {};
	}
}

/**
 * Persist the entire token store to disk.
 * @param {Record<string, object>} store - The store to write.
 * @returns {Promise<void>}
 */
async function writeStore(store) {
	await writeFile(STORE_PATH, JSON.stringify(store, null, 2));
}

/**
 * Read the entry for a server key.
 * @param {string} server - The server name key.
 * @returns {Promise<object|undefined>} The entry, or `undefined` when absent.
 */
export async function get(server) {
	const store = await readStore();
	return store[server];
}

/**
 * Create or update the entry for a server key.
 * @param {string} server - The server name key.
 * @param {object} entry - The entry to store.
 * @returns {Promise<void>}
 */
export async function set(server, entry) {
	const store = await readStore();
	store[server] = entry;
	await writeStore(store);
}

/**
 * Delete the entry for a server key.
 * @param {string} server - The server name key.
 * @returns {Promise<void>}
 */
export async function remove(server) {
	const store = await readStore();
	delete store[server];
	await writeStore(store);
}
