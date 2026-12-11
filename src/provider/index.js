/**
 * Provider selection helpers.
 *
 * These functions are provider-agnostic: they operate on `config.providers`
 * and select the active provider by the `enabled` flag. They live here rather
 * than in `openai.js` because they are not specific to any single provider.
 */

/**
 * Get the active provider name from a config object.
 * The active provider is the first provider that is enabled: `enabled` is
 * treated as on when it is `undefined` or `true`. Shared between the
 * orchestrator and the TUI status bar so the selection rule is not duplicated.
 * @param {Object} config - The loaded config object
 * @returns {string} The active provider name, or "" when none is enabled (no
 *   implicit fallback; callers that need a provider must report a clear error)
 */
export function getActiveProviderName(config) {
	const providers = config?.providers || {};
	return (
		Object.keys(providers).find(
			(n) => providers[n]?.enabled === undefined || providers[n]?.enabled === true,
		) ?? ""
	);
}

/**
 * Get the active provider configuration from a config object.
 * See `getActiveProviderName`.
 * @param {Object} config - The loaded config object
 * @returns {Object} The active provider config, or an empty object
 */
export function getActiveProviderConfig(config) {
	const providers = config?.providers || {};
	return providers[getActiveProviderName(config)] || {};
}

/**
 * Get the active provider's model name from a config object.
 * @param {Object} config - The loaded config object
 * @returns {string} The active model name, or empty string if none is configured
 */
export function getActiveModelName(config) {
	return getActiveProviderConfig(config).model || "";
}

/**
 * Make `name` the active provider by flipping the `enabled` flags, using the
 * same first-enabled-wins rule as `getActiveProviderName`.
 *
 * Written as an explicit flip rather than relying on ordering, so the selection
 * does not depend on the alphabetical sort of `config.providers` keys.
 * @param {Object} config - The loaded config object (mutated in place)
 * @param {string} name - Provider key to activate
 * @returns {string} The selected provider name
 * @throws {Error} When `name` is not a configured provider
 */
export function selectProvider(config, name) {
	const providers = config?.providers || {};
	if (!Object.hasOwn(providers, name) || !providers[name]) {
		const known = Object.keys(providers).join(", ") || "none";
		throw new Error(`Unknown provider "${name}". Configured: ${known}`);
	}
	for (const [key, value] of Object.entries(providers)) {
		if (!value || typeof value !== "object") continue;
		value.enabled = key === name;
	}
	return name;
}

export { createAzureChatModel, resolveAzureEndpoint } from "./azure.js";
export { createBedrockChatModel, resolveBedrockRegion } from "./bedrock.js";
