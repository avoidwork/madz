import { loadConfig } from "../config/loader.js";

/**
 * Module-level registry of named policy hook functions.
 * @type {Map<string, Function>}
 */
const _registry = new Map();

/**
 * Register a named policy hook function.
 * @param {string} name - Unique hook identifier
 * @param {Function} fn - Async hook: (operation) => Promise<{ allowed: boolean, reason?: string }>
 */
export function registerPolicyHook(name, fn) {
	_registry.set(name, fn);
}

/**
 * Retrieve a registered policy hook by name.
 * @param {string} name - Hook identifier
 * @returns {Function | undefined}
 */
export function getPolicyHook(name) {
	return _registry.get(name);
}

/**
 * List all registered policy hook names.
 * @returns {string[]}
 */
export function listPolicyHooks() {
	return [..._registry.keys()];
}

/**
 * Clear all registered hooks (for testing).
 */
export function clearPolicyHooks() {
	_registry.clear();
}

/**
 * Enforce policy hooks on an operation.
 * Reads config.sandbox.policyHooks, filters bindings matching the operation's
 * action, invokes each hook, and returns the first deny or { allowed: true }.
 * Fail-closed: hooks that throw or timeout are treated as deny.
 *
 * @param {{ action: string, path?: string, url?: string, payload?: object }} operation
 * @returns {Promise<{ allowed: boolean, reason?: string }>}
 */
export async function enforcePolicy(operation) {
	const config = loadConfig();
	const bindings = config.sandbox?.policyHooks || [];

	// Filter bindings whose operations include this operation's action
	const matching = bindings.filter((b) => b.operations.includes(operation.action));

	if (matching.length === 0) {
		return { allowed: true };
	}

	for (const binding of matching) {
		const hook = _registry.get(binding.hook);
		if (!hook) {
			// Unknown hook — should have been caught by validatePolicyHooks at startup.
			// Fail closed.
			return {
				allowed: false,
				reason: `unknown hook "${binding.hook}"`,
			};
		}

		const timeoutMs = binding.options?.timeoutMs || 5000;
		let timer;
		try {
			const result = await Promise.race([
				Promise.resolve(hook(operation)),
				new Promise((_, reject) => {
					timer = setTimeout(() => reject(new Error("hook timeout")), timeoutMs);
				}),
			]);

			if (!result || result.allowed !== true) {
				return {
					allowed: false,
					reason: result?.reason || `hook "${binding.hook}" denied`,
				};
			}
		} catch (err) {
			// Fail closed: throw or timeout → deny
			const reason =
				err.message === "hook timeout"
					? `hook "${binding.hook}" timed out`
					: `hook "${binding.hook}" error: ${err.message}`;
			return { allowed: false, reason };
		} finally {
			if (timer) clearTimeout(timer);
		}
	}

	return { allowed: true };
}

/**
 * Validate that all configured hook names exist in the registry.
 * Throws on unknown hook names.
 */
export function validatePolicyHooks() {
	const config = loadConfig();
	const bindings = config.sandbox?.policyHooks || [];

	for (const binding of bindings) {
		if (!_registry.has(binding.hook)) {
			throw new Error(
				`Policy hook "${binding.hook}" (binding "${binding.name}") is not registered`,
			);
		}
	}
}
