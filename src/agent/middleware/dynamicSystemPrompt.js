import { createMiddleware } from "langchain";

/**
 * Create a middleware that rebuilds the system prompt before each model call
 * from current run state, with input-declared caching.
 *
 * The builder must be pure with respect to the run: it reads state, it does
 * not mutate it. The middleware caches the rendered prompt and rebuilds only
 * when a declared input changes (shallow equality on each key).
 *
 * @param {Object} options - Middleware options
 * @param {Function} options.build - Pure function `(state, runtime) => string` that
 *   returns the system prompt. Must return a non-empty string.
 * @param {string[]} options.inputs - State keys the builder depends on. The
 *   middleware compares these with `===` between calls to decide whether to
 *   rebuild.
 * @returns {Object} A langchain middleware instance
 */
export function createDynamicSystemPromptMiddleware({ build, inputs = [] }) {
	if (typeof build !== "function") {
		throw new Error("createDynamicSystemPromptMiddleware: `build` must be a function");
	}

	let cachedPrompt = null;
	let cachedFingerprint = null;

	return createMiddleware({
		name: "DynamicSystemPromptMiddleware",
		async wrapModelCall(request, handler) {
			const state = request.state ?? {};

			// Compute a shallow-equality fingerprint of declared inputs
			const fingerprint = inputs.map((key) => state[key]);

			// Check if inputs changed
			const unchanged =
				cachedFingerprint !== null &&
				fingerprint.length === cachedFingerprint.length &&
				fingerprint.every((val, i) => val === cachedFingerprint[i]);

			if (unchanged) {
				return handler({
					...request,
					systemMessage: request.systemMessage.concat(cachedPrompt),
				});
			}

			// Rebuild
			const prompt = await build(state, request.runtime);

			// Validate
			if (typeof prompt !== "string") {
				throw new Error(
					`dynamicSystemPromptMiddleware: builder must return a string, got ${typeof prompt}`,
				);
			}
			if (prompt.trim().length === 0) {
				throw new Error("dynamicSystemPromptMiddleware: builder must not return an empty string");
			}

			// Cache only on success
			cachedPrompt = prompt;
			cachedFingerprint = fingerprint;

			return handler({
				...request,
				systemMessage: request.systemMessage.concat(prompt),
			});
		},
	});
}
