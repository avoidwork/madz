import { z } from "zod";

/**
 * Backend protocol schema: the minimal interface a backend factory must
 * satisfy. Extensible — specific backend types may require more fields.
 * @type {z.ZodObject}
 */
export const BackendProtocolSchema = z.object({
	name: z.string().min(1),
	type: z.string().min(1),
	create: z.function(),
});

/** Valid backend name pattern: alphanumeric, hyphens, underscores only. */
const NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

/**
 * Error thrown when a backend registration or resolution fails.
 */
export class BackendRegistryError extends Error {
	/**
	 * @param {string} message - Description of the failure
	 */
	constructor(message) {
		super(message);
		this.name = "BackendRegistryError";
		this.code = "EBACKENDREG";
	}
}

/**
 * Create a new backend registry instance. Useful for testing isolation.
 * @returns {{ register: Function, get: Function, has: Function, resolve: Function }}
 */
export function createRegistry() {
	/** @type {Map<string, Function>} */
	const factories = new Map();

	return {
		/**
		 * Register a backend factory. Validates the name and rejects duplicates.
		 * @param {string} name - Unique backend name
		 * @param {Function} factory - Factory function (config) => backend instance
		 * @throws {BackendRegistryError} On invalid name or duplicate
		 */
		register(name, factory) {
			if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
				throw new BackendRegistryError(
					`Backend name "${name}" is invalid: must match /^[a-zA-Z0-9_-]+$/`,
				);
			}
			if (typeof factory !== "function") {
				throw new BackendRegistryError(
					`Backend "${name}": factory must be a function`,
				);
			}
			if (factories.has(name)) {
				throw new BackendRegistryError(
					`Backend "${name}": already registered`,
				);
			}
			factories.set(name, factory);
		},

		/**
		 * Get a registered factory by name.
		 * @param {string} name - Backend name
		 * @returns {Function | null} The factory, or null
		 */
		get(name) {
			return factories.get(name) ?? null;
		},

		/**
		 * Check if a backend is registered.
		 * @param {string} name - Backend name
		 * @returns {boolean}
		 */
		has(name) {
			return factories.has(name);
		},

		/**
		 * Resolve a backend by invoking its factory with the given config.
		 * @param {string} name - Backend name
		 * @param {object} config - Resolved config to pass to the factory
		 * @returns {object} The backend instance
		 * @throws {BackendRegistryError} When the backend is not registered or the factory throws
		 */
		resolve(name, config) {
			const factory = factories.get(name);
			if (!factory) {
				throw new BackendRegistryError(
					`Backend "${name}" is not registered`,
				);
			}
			try {
				const instance = factory(config);
				// Validate the returned instance against the protocol schema.
				const result = BackendProtocolSchema.safeParse(instance);
				if (!result.success) {
					const fields = result.error.issues
						.map((i) => i.path.join("."))
						.join(", ");
					throw new BackendRegistryError(
						`Backend "${name}": returned instance does not conform to protocol (missing: ${fields})`,
					);
				}
				return result.data;
			} catch (err) {
				if (err instanceof BackendRegistryError) throw err;
				throw new BackendRegistryError(
					`Backend "${name}": factory threw — ${err.message}`,
				);
			}
		},
	};
}

/**
 * Module-level singleton registry. Backends are registered at import time
 * by trusted code.
 */
export const backendRegistry = createRegistry();

/**
 * Register a backend in the singleton registry.
 * @param {string} name - Unique backend name
 * @param {Function} factory - Factory function
 */
export function registerBackend(name, factory) {
	backendRegistry.register(name, factory);
}

/**
 * Get a backend factory from the singleton registry.
 * @param {string} name - Backend name
 * @returns {Function | null}
 */
export function getBackend(name) {
	return backendRegistry.get(name);
}

/**
 * Resolve a backend from the singleton registry.
 * @param {string} name - Backend name
 * @param {object} config - Resolved config
 * @returns {object} Backend instance
 */
export function resolveBackend(name, config) {
	return backendRegistry.resolve(name, config);
}