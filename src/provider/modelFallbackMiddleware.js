import { createMiddleware } from "langchain";
import { logger } from "../shared/logger.js";
import { withLlmCallSpan } from "../telemetry/llmInstrumenter.js";

/**
 * HTTP status codes that trigger a fallback to the next model in the chain.
 * These represent provider-side failures (outage, overload, timeout) — not
 * client errors (400, 401, 403, 404) which indicate a malformed request or
 * auth issue that a different model cannot resolve.
 * @type {Set<number>}
 */
const FALLBACK_TRIGGER_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

/**
 * Determine whether an error should trigger a model fallback.
 *
 * Triggers on:
 * - HTTP 408 (Request Timeout)
 * - HTTP 429 (Too Many Requests / rate limit exhausted after retries)
 * - HTTP 500, 502, 503, 504 (server-side errors)
 * - Network/timeout errors with no HTTP status (connection refused, ECONNRESET, etc.)
 *
 * Does NOT trigger on:
 * - HTTP 400 (Bad Request) — malformed input
 * - HTTP 401/403 (Unauthorized/Forbidden) — auth issues
 * - HTTP 404 (Not Found) — model doesn't exist
 * - AbortError — user cancellation
 *
 * @param {Object} err - The caught error
 * @returns {boolean} True if the error should trigger a fallback
 */
export function shouldFallback(err) {
	// User cancellation — never fallback
	if (err?.name === "AbortError" || err?.code === "ABORT_ERR") return false;

	const status = err?.status ?? err?.response?.status;
	if (status !== undefined && status !== null) {
		return FALLBACK_TRIGGER_STATUSES.has(status);
	}

	// No HTTP status: treat as a network/timeout error (connection refused,
	// ECONNRESET, socket hang up, DNS failure, etc.)
	const code = err?.code;
	if (code && NETWORK_ERROR_CODES.has(code)) return true;

	// Generic errors with no status and no recognized code — fallback is safe
	// since the provider is unreachable or returned an unexpected response.
	return true;
}

/**
 * Network-level error codes that indicate provider unavailability.
 * @type {Set<string>}
 */
const NETWORK_ERROR_CODES = new Set([
	"ECONNREFUSED",
	"ECONNRESET",
	"ECONNPIPE",
	"ETIMEDOUT",
	"EPIPE",
	"EAI_AGAIN",
	"ENOTFOUND",
	"UND_ERR_CONNECT_TIMEOUT",
	"UND_ERR_HEADERS_TIMEOUT",
	"UND_ERR_BODY_TIMEOUT",
]);

/**
 * Parse a `provider:model` string into its components.
 *
 * The model portion may itself contain colons (e.g. `openai:gpt-4o:latest`),
 * so only the FIRST colon is treated as the provider/model separator.
 *
 * @param {string} spec - A `provider:model` string (e.g. "azure:gpt-4o")
 * @returns {{provider: string, model: string}} Parsed components
 * @throws {Error} When the spec does not contain a colon
 */
export function parseModelSpec(spec) {
	const colonIdx = spec.indexOf(":");
	if (colonIdx === -1) {
		throw new Error(`Invalid fallback model spec "${spec}": expected "provider:model" format`);
	}
	return {
		provider: spec.slice(0, colonIdx),
		model: spec.slice(colonIdx + 1),
	};
}

/**
 * Create the model fallback middleware.
 *
 * Positioned after the retry middleware in the stack so it only activates
 * after retries are exhausted. On a provider-side failure (500/502/503/504,
 * 429, 408, or network error), transparently switches to the next model in
 * the configured fallback chain.
 *
 * Each fallback model is constructed from the named provider's config in
 * `config.providers[providerName]` with the model name overridden. The
 * factory function `createModel` is injected for testability.
 *
 * Emits a telemetry event (`model.fallback`) and logs a warning when a
 * fallback activates.
 *
 * @param {Object} options - Middleware options
 * @param {string[]} options.fallbackModels - Ordered list of `provider:model` strings
 *   representing the fallback chain. The first entry is tried first.
 * @param {Object} options.config - The full resolved config (for provider lookup)
 * @param {Function} options.createModel - Factory function `(providerConfig, opts) => model`
 *   that creates a chat model instance from a provider config. Injected for testability.
 * @param {Object} [options.modelOptions] - Extra options passed to createModel (e.g. memoryDir)
 * @param {Function} [options.onFallback] - Callback `(info) => void` invoked when a
 *   fallback activates. Receives `{ from, to, error, attempt }`. For telemetry.
 * @returns {Object} The middleware
 */
export function createModelFallbackMiddleware(options) {
	const { fallbackModels, config, createModel, modelOptions = {}, onFallback } = options;

	if (!Array.isArray(fallbackModels) || fallbackModels.length === 0) {
		throw new Error("fallbackModels must be a non-empty array of provider:model strings");
	}

	// Pre-parse and validate all fallback specs at construction time so
	// misconfiguration surfaces at startup, not during an outage.
	const parsedChain = fallbackModels.map((spec) => {
		const { provider, model } = parseModelSpec(spec);
		const providerConfig = config?.providers?.[provider];
		if (!providerConfig) {
			throw new Error(
				`Fallback model "${spec}" references unknown provider "${provider}". ` +
					`Configured providers: ${Object.keys(config?.providers || {}).join(", ")}`,
			);
		}
		return { spec, provider, model, providerConfig };
	});

	// Lazily-instantiated model cache. Models are created on first use to
	// avoid startup cost and credential validation for models that may never
	// be needed.
	const modelCache = new Map();

	function getModel(entry) {
		if (!modelCache.has(entry.spec)) {
			const mergedConfig = {
				...entry.providerConfig,
				type: entry.providerConfig.type,
				model: entry.model,
			};
			modelCache.set(entry.spec, createModel(mergedConfig, modelOptions));
		}
		return modelCache.get(entry.spec);
	}

	return createMiddleware({
		name: "ModelFallback",
		async wrapModelCall(request, handler) {
			// Attempt the primary model first (the request as-is).
			try {
				return await handler(request);
			} catch (primaryErr) {
				if (!shouldFallback(primaryErr)) throw primaryErr;

				logger.warn(
					{
						error: primaryErr?.message,
						status: primaryErr?.status ?? primaryErr?.response?.status,
						fallbackCount: parsedChain.length,
					},
					"[fallback] Primary model failed; attempting fallback chain",
				);

				// Walk the fallback chain in order.
				let lastError = primaryErr;
				for (let i = 0; i < parsedChain.length; i++) {
					const entry = parsedChain[i];

					if (request?.signal?.aborted) throw lastError;

					try {
						const fallbackModel = getModel(entry);

						// Emit telemetry event before the call.
						const fallbackInfo = {
							from: "primary",
							to: entry.spec,
							provider: entry.provider,
							model: entry.model,
							error: lastError?.message,
							attempt: i + 1,
						};
						if (onFallback) onFallback(fallbackInfo);

						logger.warn(
							{
								fallback: entry.spec,
								provider: entry.provider,
								model: entry.model,
								attempt: i + 1,
								previousError: lastError?.message,
							},
							`[fallback] Switching to ${entry.spec}`,
						);

						// Execute the fallback model call within a telemetry span.
						const { result } = await withLlmCallSpan({
							provider: entry.provider,
							model: entry.model,
							fn: () => fallbackModel.invoke(request.messages, request.options),
						});

						// Attach fallback metadata without wrapping the model result.
						if (result && typeof result === "object" && !Array.isArray(result)) {
							return { ...result, _fallbackUsed: entry.spec };
						}
						return result;
					} catch (fallbackErr) {
						// If the fallback itself fails with a non-fallback error,
						// re-throw immediately — no point trying more models.
						if (!shouldFallback(fallbackErr)) throw fallbackErr;
						lastError = fallbackErr;

						logger.warn(
							{
								fallback: entry.spec,
								error: fallbackErr?.message,
								status: fallbackErr?.status ?? fallbackErr?.response?.status,
							},
							`[fallback] ${entry.spec} also failed; trying next`,
						);
					}
				}

				// All fallback models exhausted — throw the last error.
				logger.error(
					{
						fallbackChain: fallbackModels,
						lastError: lastError?.message,
						status: lastError?.status ?? lastError?.response?.status,
					},
					"[fallback] All fallback models exhausted",
				);
				throw lastError;
			}
		},
	});
}
