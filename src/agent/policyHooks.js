/**
 * Backend policy hooks — programmatic allow/deny validation of filesystem
 * backend operations (issue #2868).
 *
 * Declarative sandbox permissions are static glob rules; policy hooks add
 * content-aware, stateful, and auditable access control. Hooks are local
 * functions evaluated in-process and referenced from configuration by
 * registry name only — config is data, not code.
 *
 * Hook contract: `fn({ operation, path, content?, agent? })` returns
 * `{ allowed: boolean, reason?: string }`, synchronously or as a promise.
 * Evaluation is fail-closed: a hook that throws or returns a malformed
 * response denies the operation.
 */

import { logger } from "../shared/logger.js";

/** Operations intercepted by the backend wrapper. */
export const POLICY_OPERATIONS = ["read", "readRaw", "write", "edit", "delete"];

/** Write-class operations carry content; read-class operations do not. */
const WRITE_OPERATIONS = new Set(["write", "edit"]);

const registry = new Map();

/**
 * Register a policy hook under a unique name.
 * @param {string} name - Registry name (e.g. "quota")
 * @param {(ctx: { operation: string, path: string, content?: string, agent?: string }) =>
 *   ({ allowed: boolean, reason?: string } | Promise<{ allowed: boolean, reason?: string }>)} fn - Hook function
 * @returns {void}
 */
export function registerPolicyHook(name, fn) {
	if (typeof name !== "string" || name === "") {
		throw new Error("Policy hook name must be a non-empty string");
	}
	if (typeof fn !== "function") {
		throw new Error(`Policy hook "${name}" must be a function`);
	}
	registry.set(name, fn);
}

/**
 * Look up a registered policy hook.
 * @param {string} name - Registry name
 * @returns {Function | undefined} The hook function, or undefined
 */
export function getPolicyHook(name) {
	return registry.get(name);
}

/**
 * List all registered policy hook names.
 * @returns {string[]} Registered hook names
 */
export function listPolicyHooks() {
	return [...registry.keys()];
}

/**
 * Built-in hook factory: cumulative write-byte budget per runner instance.
 * Denies any write whose content would push cumulative allowed write bytes
 * above `maxBytes`. Overwrites are not netted (documented semantics).
 * @param {{ maxBytes: number }} options - `maxBytes` budget in bytes
 * @returns {(ctx: { operation: string, path: string, content?: string }) =>
 *   { allowed: boolean, reason?: string }} Hook function
 */
export function createQuotaHook({ maxBytes }) {
	if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
		throw new Error("quota hook requires a positive maxBytes option");
	}
	let used = 0;
	return ({ operation, path, content }) => {
		if (!WRITE_OPERATIONS.has(operation)) return { allowed: true };
		const size = typeof content === "string" ? Buffer.byteLength(content) : 0;
		if (used + size > maxBytes) {
			return {
				allowed: false,
				reason: `quota exceeded for ${path}: ${used + size} bytes would exceed budget of ${maxBytes}`,
			};
		}
		used += size;
		return { allowed: true };
	};
}

/**
 * Built-in hook factory: deny writes whose content contains any literal
 * deny pattern.
 * @param {{ denyPatterns: string[] }} options - Literal patterns to deny
 * @returns {(ctx: { operation: string, path: string, content?: string }) =>
 *   { allowed: boolean, reason?: string }} Hook function
 */
export function createContentFilterHook({ denyPatterns }) {
	if (!Array.isArray(denyPatterns) || denyPatterns.length === 0) {
		throw new Error("contentFilter hook requires a non-empty denyPatterns option");
	}
	return ({ operation, path, content }) => {
		if (!WRITE_OPERATIONS.has(operation)) return { allowed: true };
		if (typeof content !== "string") return { allowed: true };
		for (const pattern of denyPatterns) {
			if (content.includes(pattern)) {
				return {
					allowed: false,
					reason: `content filter denied write to ${path}: matched deny pattern`,
				};
			}
		}
		return { allowed: true };
	};
}

/**
 * Built-in hook: log every intercepted operation's metadata and always allow.
 * Never logs file content (secrets may be present).
 * @returns {(ctx: { operation: string, path: string, allowed?: boolean, reason?: string }) =>
 *   { allowed: boolean }} Hook function
 */
export function createAuditLogHook() {
	return ({ operation, path }) => {
		logger.info({ operation, path }, "[policyHooks] operation evaluated");
		return { allowed: true };
	};
}

// Register built-ins at module load. `quota` and `contentFilter` are
// factories: the runner binds their options at chain-construction time.
registerPolicyHook("quota", createQuotaHook);
registerPolicyHook("contentFilter", createContentFilterHook);
registerPolicyHook("auditLog", createAuditLogHook);

/** Hook names that are option factories rather than plain hook functions. */
const FACTORY_HOOKS = new Set(["quota", "contentFilter", "auditLog"]);

/**
 * Validate a hook definition against the registry.
 * @param {{ name?: string, hook?: string, operations?: string[], options?: object }} definition - Raw config definition
 * @returns {{ name: string, hook: string, operations: string[] | null, options: object } | null}
 *   Normalized definition, or null when the hook name is unknown
 */
export function resolvePolicyDefinition(definition) {
	const hook = registry.get(definition?.hook);
	if (!hook) return null;
	const operations = Array.isArray(definition.operations)
		? definition.operations.filter((op) => POLICY_OPERATIONS.includes(op))
		: null;
	return {
		name: definition.name ?? definition.hook,
		hook: definition.hook,
		operations,
		options: definition.options ?? {},
	};
}

/**
 * Create a policy hook runner from configured definitions.
 * Hooks execute in definition order; the first denial short-circuits.
 * Fail-closed: a hook that throws or returns a malformed response denies.
 * @param {Array<{ name?: string, hook: string, operations?: string[], options?: object }>} definitions - Configured hook definitions
 * @returns {{ check: (operation: string, ctx: { path: string, content?: string, agent?: string }) =>
 *   Promise<{ allowed: boolean, reason?: string }>, size: number }} Runner
 */
export function createPolicyHookRunner(definitions = []) {
	const chain = [];
	for (const definition of definitions) {
		const resolved = resolvePolicyDefinition(definition);
		if (!resolved) {
			logger.warn({ hook: definition?.hook }, "[policyHooks] unknown hook name skipped");
			continue;
		}
		const fn = registry.get(resolved.hook);
		// Factory-style built-ins (quota, contentFilter) receive their options
		// here; plain hooks are used as-is.
		const bound = FACTORY_HOOKS.has(resolved.hook) ? fn(resolved.options) : fn;
		chain.push({ name: resolved.name, operations: resolved.operations, fn: bound });
	}

	return {
		size: chain.length,
		async check(operation, ctx) {
			for (const entry of chain) {
				if (entry.operations && !entry.operations.includes(operation)) continue;
				let result;
				try {
					result = await entry.fn({ operation, ...ctx });
				} catch (err) {
					logger.error(
						{ hook: entry.name, error: err.message },
						"[policyHooks] hook threw; denying",
					);
					return { allowed: false, reason: `policy hook "${entry.name}" failed: ${err.message}` };
				}
				if (!result || typeof result !== "object" || typeof result.allowed !== "boolean") {
					logger.error({ hook: entry.name }, "[policyHooks] malformed hook response; denying");
					return {
						allowed: false,
						reason: `policy hook "${entry.name}" returned a malformed response`,
					};
				}
				if (!result.allowed) {
					return {
						allowed: false,
						reason: result.reason ?? `denied by policy hook "${entry.name}"`,
					};
				}
			}
			return { allowed: true };
		},
	};
}

/**
 * Wrap a BackendProtocolV2-shaped backend so configured policy hooks
 * intercept `read`, `readRaw`, `write`, `edit`, and `delete` before
 * delegation. Denied operations return a structured error result without
 * invoking the backend. Unknown methods are forwarded unchanged.
 * @param {object} backend - Backend to wrap (e.g. CompositeBackend)
 * @param {{ check: (operation: string, ctx: object) => Promise<{ allowed: boolean, reason?: string }> }} runner - Policy runner
 * @returns {object} Wrapped backend
 */
export function withPolicyHooks(backend, runner) {
	const denial = (operation, reason) => ({ error: `policy denied (${operation}): ${reason}` });
	return new Proxy(backend, {
		get(target, prop, receiver) {
			const value = Reflect.get(target, prop, receiver);
			if (typeof value !== "function") return value;
			if (!POLICY_OPERATIONS.includes(prop) || typeof target[prop] !== "function") {
				return value.bind(target);
			}
			return async function (...args) {
				const [filePath, content] =
					prop === "write" ? args : prop === "edit" ? [args[0], args[2]] : [args[0], undefined];
				const ctx = { path: filePath };
				if (content !== undefined) ctx.content = content;
				const decision = await runner.check(prop, ctx);
				if (!decision.allowed) {
					logger.warn(
						{ operation: prop, path: filePath, reason: decision.reason },
						"[policyHooks] operation denied",
					);
					return denial(prop, decision.reason);
				}
				return value.apply(target, args);
			};
		},
	});
}
