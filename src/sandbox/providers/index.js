/**
 * Cloud sandbox provider registry and factory.
 *
 * Provides a unified interface for creating sandbox backends from
 * configuration. Each provider is lazily imported to avoid requiring
 * all SDKs at startup.
 */

import { logger } from "../../shared/logger.js";

/**
 * Map of provider identifiers to their module paths and class names.
 * @type {Record<string, { module: string, class: string }>}
 */
const PROVIDER_REGISTRY = {
	e2b: { module: "./e2b.js", class: "E2BBackend" },
	daytona: { module: "./daytona.js", class: "DaytonaBackend" },
};

/**
 * List of supported provider identifiers.
 * @type {string[]}
 */
export const SUPPORTED_PROVIDERS = Object.keys(PROVIDER_REGISTRY);

/**
 * Create a sandbox backend instance for the given configuration.
 *
 * @param {import("./base.js").CloudSandboxConfig} config - Sandbox configuration
 * @returns {Promise<SandboxBackend>} The initialized backend instance
 * @throws {Error} When the provider is not supported
 */
export async function createSandboxBackend(config) {
	const entry = PROVIDER_REGISTRY[config.provider];
	if (!entry) {
		throw new Error(
			`Unsupported sandbox provider: "${config.provider}". ` +
				`Supported providers: ${SUPPORTED_PROVIDERS.join(", ")}`,
		);
	}

	const module = await import(entry.module);
	const BackendClass = module[entry.class];

	if (!BackendClass) {
		throw new Error(`Provider module "${entry.module}" does not export "${entry.class}"`);
	}

	const backend = new BackendClass(config);
	await backend.create();

	logger.info(
		{ provider: config.provider, sandboxId: backend.sandboxId },
		"[sandbox] Backend created",
	);

	return backend;
}

/**
 * Resolve the sandbox backend from the application config.
 *
 * Reads `config.sandbox.cloud` and creates the appropriate backend.
 * Returns null when cloud sandbox is not configured (disabled by default).
 *
 * @param {Object} config - The resolved application config
 * @returns {Promise<SandboxBackend|null>} The backend or null
 */
export async function resolveSandboxBackend(config) {
	const cloud = config?.sandbox?.cloud;
	if (!cloud?.enabled) return null;

	if (!cloud.provider) {
		throw new Error("sandbox.cloud.enabled is true but no provider is configured");
	}

	return createSandboxBackend(cloud);
}

export { SandboxBackend } from "./base.js";
export { E2BBackend } from "./e2b.js";
export { DaytonaBackend } from "./daytona.js";
