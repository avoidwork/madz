import { ChatOpenAI } from "@langchain/openai";
import { createAzureChatModel } from "./azure.js";
import { createBedrockChatModel } from "./bedrock.js";
import { resolve } from "node:path";
import { AIMessageChunk } from "@langchain/core/messages";
import { logger } from "../shared/logger.js";
import { createCopilotFetch, base } from "./copilotAuth.js";
import { withLlmCallSpan } from "../telemetry/llmInstrumenter.js";
import { getSharedTokenBudget } from "./shared.js";
import { isRteLateInjection } from "../config/config.js";

let patchWarned = false;

/**
 * Configuration for creating an OpenAI-compatible chat model.
 * @typedef {Object} ProviderConfig
 * @property {string} base_url - The base URL of the OpenAI-compatible API
 * @property {string} model - The model name (e.g., "gpt-4o", "llama3.1")
 * @property {Object} [credentials] - Authentication credentials
 * @property {string} [credentials.apiKey] - The API key for authentication.
 *   Optional: local OpenAI-compatible hosts (vLLM, Ollama) do not require one;
 *   a non-secret placeholder is used when absent.
 * @property {number} [temperature] - Sampling temperature (0-2)
 * @property {number} [maxTokens] - Maximum output tokens
 * @property {boolean} [streaming] - Enable streaming token output
 * @property {Object} [rateLimit] - Rate limit configuration
 * @property {number} [rateLimit.maxRetries] - Maximum retry attempts (0-10, default: 6)
 * @property {number} [rateLimit.maxConcurrency] - Maximum concurrent requests (1+, optional).
 *   Passed through to `ChatOpenAI`, but NOT used by the dispatch path to gate
 *   concurrent model calls — actual concurrency comes from parallel subagents.
 *   The shared token budget is the enforcement point for the tokens-per-minute ceiling.
 * @property {number} [rateLimit.maxTokensMinute] - Rolling tokens-per-minute budget (non-negative int, default: 0 = disabled).
 *   Enforced by the `TokenBudget` middleware (`src/provider/tokenBudgetMiddleware.js`) registered on
 *   `createDeepAgent`, NOT by this model instance — `createChatModel` deliberately does not patch
 *   `invoke`/`stream`, because `ChatOpenAI.bindTools()` constructs a new object and orphans such patches.
 */

/**
 * Create a ChatOpenAI model instance from provider configuration.
 * This is a thin model client factory — it does NOT contain graph or agent logic,
 * and it does NOT enforce `rateLimit.maxTokensMinute` on the returned instance.
 * When `maxTokensMinute > 0` it only ensures the shared token budget exists (so
 * the TUI status bar and the `TokenBudget` middleware observe the same window);
 * enforcement lives in the `TokenBudget` middleware, because `bindTools()`
 * rebuilds the model object and would orphan any `invoke`/`stream` override.
 * @param {ProviderConfig} config - Provider configuration object
 * @param {Object} [options] - Extra options
 * @param {string} [options.memoryDir] - Memory directory holding `auth.json` (Copilot)
 * @returns {ChatOpenAI} A configured ChatOpenAI instance
 */
export function createChatModel(config, options = {}) {
	// Azure OpenAI is a distinct provider backed by AzureChatOpenAI. Delegate to
	// the dedicated factory so the orchestrator and subagents get the right model
	// without touching call sites. The existing openai/copilot paths are untouched.
	if (config.type === "azure-openai") {
		return createAzureChatModel(config);
	}
	const isCopilot = config.type === "github-copilot";
	const opts = {
		model: config.model,
		temperature: config.temperature,
		streaming: config.streaming !== false,
		configuration: {
			baseURL: config.base_url,
		},
	};

	// GitHub Copilot authenticates via OAuth device flow, not a static apiKey.
	// Inject the bearer token on every request through a custom fetch interceptor
	// that reads the token fresh from the auth file. This survives bindTools()
	// and picks up a re-auth without rebuilding the model.
	// For GHEC (enterpriseUrl), derive the API base from the enterprise host
	// rather than the public default, so model calls hit the right endpoint.
	if (isCopilot) {
		opts.configuration.baseURL = config.enterpriseUrl
			? base(config.enterpriseUrl)
			: config.base_url;
		const memoryDir = options.memoryDir ? resolve(options.memoryDir) : undefined;
		opts.configuration.fetch = createCopilotFetch(memoryDir, opts.configuration.baseURL);
		// The OpenAI SDK v7 client constructor throws `Missing credentials`
		// when no apiKey/workloadIdentity/adminAPIKey is present, even when a
		// custom fetch is supplied. Pass a non-empty placeholder so the
		// credential check passes; the custom fetch interceptor overrides the
		// Authorization header with the real bearer token on every request, so
		// this placeholder is never sent to the API. (Failing fast here would
		// break the first-run device flow, where the model is built before the
		// user has authenticated, so the placeholder is kept.)
		opts.apiKey = "copilot";
	} else {
		const apiKey = config.credentials?.apiKey;
		if (!apiKey) {
			// Under RTE late injection the harness must not enforce credential
			// presence: the RTE decorates the Authorization header on the wire.
			// Pass a placeholder so the SDK's credential check passes and the
			// request goes out bare, mirroring the Copilot placeholder pattern.
			if (isRteLateInjection()) {
				opts.apiKey = "rte-late-injection";
			} else {
				// Local OpenAI-compatible hosts (vLLM, Ollama) do not require an
				// API key. Pass a non-secret placeholder so the SDK's credential
				// check passes; local endpoints ignore the Authorization header.
				opts.apiKey = "not-needed";
			}
		} else {
			opts.apiKey = apiKey;
		}
	}

	// `-1` means unlimited / no cap: omit maxTokens so the model uses its own
	// output-token default rather than sending an invalid -1 to the API.
	if (config.maxTokens !== -1) {
		opts.maxTokens = config.maxTokens;
	}

	if (config.rateLimit) {
		opts.maxRetries = config.rateLimit.maxRetries;
		if (config.rateLimit.maxConcurrency !== undefined) {
			opts.maxConcurrency = config.rateLimit.maxConcurrency;
		}
	}

	// Pass reasoning configuration (effort) for models that support it (o3, o4-mini, etc.)
	//
	// `reasoning_effort` MUST go through `modelKwargs`, not the `reasoning`
	// constructor option. ChatOpenAI's Chat Completions path ignores
	// `opts.reasoning` (that field belongs to the Responses API) and never
	// emits a `reasoning_effort` request param, so reasoning models such as
	// DeepSeek never receive the request to reason and emit no
	// `reasoning_content`. `modelKwargs` is merged verbatim into the request
	// body, which is what the endpoint actually reads.
	if (config.reasoning) {
		opts.modelKwargs = {
			...opts.modelKwargs,
			reasoning_effort: config.reasoning.effort,
		};
	}

	const model = new ChatOpenAI(opts);

	// Ensure the shared token budget exists when a budget is configured, so the
	// TokenBudget middleware and the TUI status bar observe the same rolling window.
	// Enforcement is NOT wired here: patching model.invoke/stream is orphaned by
	// ChatOpenAI.bindTools() -> withConfig(), which builds a new object. See
	// src/provider/tokenBudgetMiddleware.js.
	const maxTokensMinute = config.rateLimit?.maxTokensMinute || 0;
	if (maxTokensMinute > 0) getSharedTokenBudget(maxTokensMinute);

	// Monkey-patch AIMessageChunk to expose a .reasoning getter that reads
	// from additional_kwargs.reasoning_content. LangChain stores reasoning
	// content there, but the streaming handler checks chunk.reasoning.
	if (AIMessageChunk.prototype && !("reasoning" in AIMessageChunk.prototype)) {
		Object.defineProperty(AIMessageChunk.prototype, "reasoning", {
			get() {
				return this.additional_kwargs?.reasoning_content;
			},
			set(value) {
				// Allow assignment (e.g. by constructors/spreads) without throwing.
				if (!this.additional_kwargs) this.additional_kwargs = {};
				this.additional_kwargs.reasoning_content = value;
			},
			enumerable: true,
			configurable: true,
		});
	}

	// Normalize vLLM's 'reasoning' field to OpenAI's 'reasoning_content', and
	// default a roleless stream delta to 'assistant' (Copilot's proxy emits a
	// roleless first delta for reasoning models). LangChain's converter only
	// reads 'reasoning_content', so vLLM's reasoning tokens are silently dropped
	// without this normalization; and a roleless delta maps to a ChatMessageChunk,
	// which fails AgentNode's `isInternalModelResponse` check.
	//
	// These are patched on the PROTOTYPE, not the instance. The agent dispatch
	// path calls `model.bindTools()`, which constructs a NEW ChatOpenAI (and a
	// new ChatOpenAICompletions) via `withConfig()`; an instance-level patch is
	// orphaned and never fires. Patching the prototype survives the rebuild.
	if (!model.completions && !patchWarned) {
		patchWarned = true;
		logger.warn("[provider] ChatOpenAI.completions missing; reasoning/role patches not applied");
	}
	if (model.completions) {
		const completionsProto = Object.getPrototypeOf(model.completions);
		const origDelta = completionsProto._convertCompletionsDeltaToBaseMessageChunk;
		if (
			typeof origDelta !== "function" ||
			typeof completionsProto._convertCompletionsMessageToBaseMessage !== "function"
		) {
			if (!patchWarned) {
				patchWarned = true;
				logger.warn("[provider] LangChain converter internals missing; patches not applied");
			}
		}
		if (typeof origDelta === "function" && !completionsProto.__madzDeltaPatched) {
			completionsProto._convertCompletionsDeltaToBaseMessageChunk = function (
				delta,
				rawResponse,
				defaultRole,
			) {
				if (delta.reasoning !== undefined && delta.reasoning_content === undefined) {
					delta = { ...delta, reasoning_content: delta.reasoning };
				}
				if (delta.role === undefined) {
					delta = { ...delta, role: "assistant" };
				}
				return origDelta.call(this, delta, rawResponse, defaultRole);
			};
			completionsProto.__madzDeltaPatched = true;
		}

		const origMsg = completionsProto._convertCompletionsMessageToBaseMessage;
		if (typeof origMsg === "function" && !completionsProto.__madzMsgPatched) {
			completionsProto._convertCompletionsMessageToBaseMessage = function (message, rawResponse) {
				if (message.reasoning !== undefined && message.reasoning_content === undefined) {
					message = { ...message, reasoning_content: message.reasoning };
				}
				return origMsg.call(this, message, rawResponse);
			};
			completionsProto.__madzMsgPatched = true;
		}
	}

	return model;
}

/**
 * Create a ChatOpenAI model instance whose invocations are wrapped in an
 * OpenTelemetry LLM call span at the provider boundary. The span nests under
 * the ambient context (the turn root span) and carries provider/model
 * attributes. This is the single LLM provider boundary consumed by the
 * orchestrator and subagents.
 * @param {ProviderConfig} config - Provider configuration object
 * @param {Object} [options] - Extra options
 * @param {string} [options.memoryDir] - Memory directory holding `auth.json` (Copilot)
 * @returns {ChatOpenAI} A configured ChatOpenAI instance with telemetry wiring
 */
export function createInstrumentedChatModel(config, options = {}) {
	// AWS Bedrock is a distinct provider backed by ChatBedrockConverse. It is
	// wired through its own factory and provider path — it is NOT dispatched
	// from the OpenAI factory. Route it here so the orchestrator and subagents
	// get the correct Bedrock model without touching call sites.
	if (config.type === "bedrock") {
		return createBedrockChatModel(config);
	}
	const model = createChatModel(config, options);
	const provider = config.type || "openai";
	const modelName = config.model;
	const origInvoke = model.invoke.bind(model);
	model.invoke = async function (...args) {
		// Unwrap the span envelope: callers of `invoke` expect the model's
		// AIMessage, not the telemetry handle.
		const { result } = await withLlmCallSpan({
			provider,
			model: modelName,
			fn: () => origInvoke(...args),
		});
		return result;
	};
	return model;
}

/**
 * Resolve the effective Copilot model name against the tenant's available
 * models. Enterprise/GHE Copilot deployments expose a tenant-specific model
 * list at `GET {base}/models`; the configured `model` may be a generic alias
 * (e.g. "gpt-4o") that must be mapped to a tenant model that is actually
 * available and pickable.
 *
 * This is best-effort and never throws: on any failure (network error,
 * non-200, empty list, model not found) it returns the configured model string
 * unchanged so the caller falls back gracefully.
 * @param {Object} config - The provider configuration
 * @param {string} config.model - The configured model name
 * @param {string} [config.enterpriseUrl] - The enterprise/GHE URL
 * @param {string} [config.base_url] - The provider base URL
 * @param {Object} [options] - Extra options
 * @param {string} [options.memoryDir] - Memory directory holding `auth.json`
 * @returns {Promise<string>} The resolved model name (configured string on failure)
 */
export async function resolveCopilotModel(config = {}, options = {}) {
	const model = config.model;
	if (!model) return model;

	const baseUrl = config.enterpriseUrl ? base(config.enterpriseUrl) : config.base_url;
	if (!baseUrl) return model;

	try {
		// Copilot's /models endpoint is authenticated. Decorate the request
		// with the same fetch interceptor used for model calls so the token is
		// read fresh from memory/auth.json and 401 re-auth is handled
		// consistently. The interceptor also sets the standard Copilot headers.
		const memoryDir = options.memoryDir ? resolve(options.memoryDir) : undefined;
		const copilotFetch = createCopilotFetch(memoryDir, baseUrl);
		const res = await copilotFetch(`${baseUrl}/models`, {
			headers: { Accept: "application/json" },
		});
		if (!res.ok) return model;
		const data = await res.json();
		const models = Array.isArray(data) ? data : data?.data;
		if (!Array.isArray(models) || models.length === 0) return model;

		// Prefer a tenant model that is pickable (model_picker_enabled), matching
		// opencode's model discovery. Fall back to any model whose id matches the
		// configured name.
		const pickable = models.find((m) => m?.model_picker_enabled === true && m?.id === model);
		if (pickable?.id) return pickable.id;

		const exact = models.find((m) => m?.id === model);
		if (exact?.id) return exact.id;

		return model;
	} catch {
		return model;
	}
}
