import { context, trace, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import {
	ATTR_GEN_AI_PROVIDER_NAME,
	ATTR_GEN_AI_REQUEST_MODEL,
	ATTR_GEN_AI_USAGE_INPUT_TOKENS,
	ATTR_GEN_AI_USAGE_OUTPUT_TOKENS,
} from "@opentelemetry/semantic-conventions/incubating";
import { redactAttributes } from "./redaction.js";

/**
 * Open a create-and-hold LLM call span inside the ambient OpenTelemetry
 * context. The caller ends the returned handle when the operation completes;
 * the span nests under the ambient parent and carries a real SpanKind.
 * Attributes are always PII-redacted before being attached.
 * @param {Object} options - Call details
 * @param {string} options.provider - Provider name (e.g., "openai")
 * @param {string} options.model - Model identifier
 * @param {number} [options.inputTokens] - Input token count
 * @param {number} [options.outputTokens] - Output token count
 * @param {Function} [options.redact] - Extra redaction function applied after the default
 * @param {import("@opentelemetry/api").Tracer} [options.tracer] - Tracer (defaults to harness tracer)
 * @returns {{span: import("@opentelemetry/api").Span, attributes: Object, end: Function}} The open span, its attributes, and a handle that ends it
 */
export function instrumentLlmCall(options) {
	const { provider, model, inputTokens, outputTokens, redact } = options;
	const tracer = options.tracer ?? trace.getTracer("madz-harness");

	const attributes = redactAttributes(
		{
			[ATTR_GEN_AI_PROVIDER_NAME]: provider,
			[ATTR_GEN_AI_REQUEST_MODEL]: model,
			[ATTR_GEN_AI_USAGE_INPUT_TOKENS]: inputTokens || 0,
			[ATTR_GEN_AI_USAGE_OUTPUT_TOKENS]: outputTokens || 0,
		},
		redact,
	);

	const span = tracer.startSpan("llm.call", { kind: SpanKind.CLIENT, attributes });
	const end = (code) => {
		if (code !== undefined) {
			span.setStatus({ code });
		}
		span.end();
	};
	return { span, attributes, end };
}

/**
 * Run an LLM call inside a create-and-hold span opened in the ambient
 * context. The span is ended when the operation settles, with its status
 * reflecting success or failure.
 * @param {Object} options - Call details
 * @param {string} options.provider - Provider name (e.g., "openai")
 * @param {string} options.model - Model identifier
 * @param {Function} options.fn - The async operation to run inside the span
 * @param {Function} [options.redact] - Extra redaction function applied after the default
 * @param {import("@opentelemetry/api").Tracer} [options.tracer] - Tracer (defaults to harness tracer)
 * @returns {Promise<{result: *, attributes: Object}>} The operation result and its span attributes
 */
export async function withLlmCallSpan(options) {
	const { provider, model, fn, redact, tracer } = options;
	const activeTracer = tracer ?? trace.getTracer("madz-harness");
	const handle = instrumentLlmCall({ provider, model, redact, tracer: activeTracer });
	return context.with(trace.setSpan(context.active(), handle.span), async () => {
		try {
			const result = await fn();
			handle.end(SpanStatusCode.OK);
			return { result, attributes: handle.attributes };
		} catch (err) {
			handle.span.recordException(err);
			handle.end(SpanStatusCode.ERROR);
			throw err;
		}
	});
}
