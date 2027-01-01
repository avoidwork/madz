/**
 * Sandbox provider registry: validates, stores, and resolves execution
 * backends. Each provider must implement the four-method interface:
 * exec, read, write, destroy.
 */

const REQUIRED_METHODS = Object.freeze(["exec", "read", "write", "destroy"]);

/**
 * Error thrown when a provider registration or resolution fails.
 */
export class SandboxProviderError extends Error {
	/**
	 * @param {string} message - Description of the failure
	 */
	constructor(message) {
		super(message);
		this.name = "SandboxProviderError";
		this.code = "EPROVIDER";
	}
}

/**
 * Validate that a provider object implements the required interface.
 * @param {string} name - Provider name (for error messages)
 * @param {object} provider - The provider instance
 * @throws {SandboxProviderError} When a required method is missing
 */
function validateProvider(name, provider) {
	if (!provider || typeof provider !== "object") {
		throw new SandboxProviderError(`Provider "${name}": must be an object`);
	}
	for (const method of REQUIRED_METHODS) {
		if (typeof provider[method] !== "function") {
			throw new SandboxProviderError(
				`Provider "${name}": missing required method "${method}"`,
			);
		}
	}
}

/**
 * Registry of sandbox execution providers.
 */
export class SandboxProviderRegistry {
	constructor() {
		/** @type {Map<string, object>} */
		this.#providers = new Map();
	}

	#providers;

	/**
	 * Register a provider. Validates the interface and rejects duplicates.
	 * @param {string} name - Unique provider name
	 * @param {object} provider - Provider instance implementing exec/read/write/destroy
	 * @throws {SandboxProviderError} On duplicate name or missing methods
	 */
	register(name, provider) {
		if (this.#providers.has(name)) {
			throw new SandboxProviderError(`Provider "${name}": already registered`);
		}
		validateProvider(name, provider);
		this.#providers.set(name, provider);
	}

	/**
	 * Get a registered provider by name.
	 * @param {string} name - Provider name
	 * @returns {object | null} The provider instance, or null if not found
	 */
	get(name) {
		return this.#providers.get(name) ?? null;
	}

	/**
	 * Check if a provider is registered.
	 * @param {string} name - Provider name
	 * @returns {boolean}
	 */
	has(name) {
		return this.#providers.has(name);
	}

	/**
	 * Resolve the default provider by name.
	 * @param {string} name - The default provider name from config
	 * @returns {object} The provider instance
	 * @throws {SandboxProviderError} When the provider is not registered
	 */
	resolveDefault(name) {
		const provider = this.#providers.get(name);
		if (!provider) {
			throw new SandboxProviderError(
				`Default sandbox provider "${name}" is not registered`,
			);
		}
		return provider;
	}
}