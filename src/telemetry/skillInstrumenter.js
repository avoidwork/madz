import { context, trace, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { redactAttributes } from "./redaction.js";

/**
 * Open a create-and-hold skill execution span inside the ambient OpenTelemetry
 * context. The caller ends the returned handle when the operation completes;
 * the span nests under the ambient parent and carries a real SpanKind.
 * A missing or non-zero exit status is reported as an error.
 * @param {Object} options - Execution details
 * @param {string} options.skillName - The skill name
 * @param {number} [options.exitStatus] - Process exit code (non-zero or missing = error)
 * @param {import("@opentelemetry/api").Tracer} [options.tracer] - Tracer (defaults to harness tracer)
 * @returns {{span: import("@opentelemetry/api").Span, name: string, attributes: Object, end: Function}} The open span, its name and attributes, and a handle that ends it
 */
export function instrumentSkillExecution({ skillName, exitStatus, tracer }) {
	const ok = exitStatus === 0;
	const name = `skill:${skillName}`;
	const attributes = redactAttributes({
		"mz.skill.name": skillName,
		"mz.skill.status": ok ? "ok" : "error",
		"mz.skill.exit_code": exitStatus,
	});

	const span = (tracer ?? trace.getTracer("madz-harness")).startSpan(name, {
		kind: SpanKind.INTERNAL,
		attributes,
	});
	const end = (code) => {
		span.setStatus({ code: code ?? (ok ? SpanStatusCode.OK : SpanStatusCode.ERROR) });
		span.end();
	};
	return { span, name, attributes, end };
}

/**
 * Run a skill execution inside a create-and-hold span opened in the ambient
 * context. The span is ended when the operation settles, with its status
 * reflecting success or failure.
 * @param {Object} options - Execution details
 * @param {string} options.skillName - The skill name
 * @param {Function} options.fn - The async operation to run inside the span
 * @param {import("@opentelemetry/api").Tracer} [options.tracer] - Tracer (defaults to harness tracer)
 * @returns {Promise<{result: *, name: string, attributes: Object}>} The operation result and its span data
 */
export async function withSkillExecutionSpan(options) {
	const { skillName, fn, tracer } = options;
	const activeTracer = tracer ?? trace.getTracer("madz-harness");
	const handle = instrumentSkillExecution({ skillName, tracer: activeTracer });
	return context.with(trace.setSpan(context.active(), handle.span), async () => {
		try {
			const result = await fn();
			handle.end(SpanStatusCode.OK);
			return { result, name: handle.name, attributes: handle.attributes };
		} catch (err) {
			handle.span.recordException(err);
			handle.end(SpanStatusCode.ERROR);
			throw err;
		}
	});
}
