import { trace } from "@opentelemetry/api";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { TelemetrySchema } from "../config/schemas/telemetry.js";
import { isSchemeAllowed } from "../sandbox/urlFilter.js";
import { LogSpanExporter } from "./logSpanExporter.js";
import { loadSampler } from "./sampler.js";
import { redactAttributes } from "./redaction.js";

let sdk = null;

/**
 * A SpanProcessor that redacts PII from every span's attributes before the
 * span reaches the wrapped exporter. Auto-instrumented HTTP/undici spans
 * capture URLs and headers; per AGENTS.md §1.2 those must be stripped before
 * any remote export, not only on harness-created spans.
 */
export class RedactingSpanProcessor {
	/**
	 * @param {Object} delegate - The underlying span processor to wrap
	 */
	constructor(delegate) {
		this.delegate = delegate;
	}

	/**
	 * Redact the span attributes, then delegate.
	 * @param {Object} span - The finished span
	 * @returns {void}
	 */
	onEnd(span) {
		if (span.attributes) {
			span.attributes = redactAttributes(span.attributes);
		}
		this.delegate.onEnd(span);
	}

	/**
	 * Start hook — nothing to do.
	 * @param {Object} span - The starting span
	 * @returns {void}
	 */
	onStart(span) {
		this.delegate.onStart?.(span);
	}

	/**
	 * Flush the delegate.
	 * @returns {Promise<void>}
	 */
	async forceFlush() {
		return this.delegate.forceFlush?.();
	}

	/**
	 * Shut down the delegate.
	 * @returns {Promise<void>}
	 */
	async shutdown() {
		return this.delegate.shutdown?.();
	}
}

/**
 * Build the OTLP exporters for the configured protocol.
 * @param {{protocol: string, endpoint: string, timeoutMs: number}} exporter - Exporter config
 * @returns {Promise<{spanExporter: Object, metricExporter: Object|null}>} Exporters
 */
async function buildExporters(exporter) {
	if (exporter.protocol === "console") {
		return { spanExporter: new LogSpanExporter(), metricExporter: null };
	}
	if (!isSchemeAllowed(exporter.endpoint)) {
		throw new Error(`telemetry exporter endpoint has a disallowed scheme: ${exporter.endpoint}`);
	}
	const timeoutMillis = exporter.timeoutMs;
	if (exporter.protocol === "grpc") {
		const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-grpc");
		const { OTLPMetricExporter } = await import("@opentelemetry/exporter-metrics-otlp-grpc");
		const options = { url: exporter.endpoint, timeoutMillis };
		return {
			spanExporter: new OTLPTraceExporter(options),
			metricExporter: new OTLPMetricExporter(options),
		};
	}
	const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-http");
	const { OTLPMetricExporter } = await import("@opentelemetry/exporter-metrics-otlp-http");
	const base = exporter.endpoint.replace(/\/+$/, "").replace(/\/v1\/(traces|metrics)$/, "");
	return {
		spanExporter: new OTLPTraceExporter({ url: `${base}/v1/traces`, timeoutMillis }),
		metricExporter: new OTLPMetricExporter({ url: `${base}/v1/metrics`, timeoutMillis }),
	};
}

/**
 * Initialize OpenTelemetry provider with configurable exporter. Idempotent:
 * a second call returns the already-running SDK.
 * @param {Object} config - The telemetry config section from loadConfig()
 * @returns {Promise<NodeSDK | null>} The configured SDK or null if disabled
 */
export async function initTelemetry(config = {}) {
	if (!config || !config.enabled) {
		return null;
	}
	if (sdk) {
		return sdk;
	}

	const parsed = TelemetrySchema.parse(config);
	const { spanExporter, metricExporter } = await buildExporters(parsed.exporter);

	const spanProcessor = new BatchSpanProcessor({
		exporter: spanExporter,
	});
	// Wrap the OTLP exporters in a redacting processor so the path that
	// actually exports remotely is PII-redacted (AGENTS.md §1.2).
	const redactingProcessor = new RedactingSpanProcessor(spanProcessor);

	const next = new NodeSDK({
		sampler: loadSampler(parsed),
		spanProcessors: [redactingProcessor],
		metricReaders: metricExporter
			? [new PeriodicExportingMetricReader({ exporter: metricExporter })]
			: [],
		// Explicit log record processors: an absent value makes NodeSDK fall
		// through to configureLoggerProviderFromEnv, which defaults
		// OTEL_LOGS_EXPORTER to "otlp" and POSTs logs to an endpoint the user
		// never configured. An empty array disables log export explicitly.
		logRecordProcessors: [],
		serviceName: "madz-harness",
		resourceAttributes: {
			"service.name": "madz-harness",
		},
		instrumentations: [getNodeAutoInstrumentations()],
	});

	await next.start();
	sdk = next;
	return sdk;
}

/**
 * Get the OTEL tracer for the harness (no-op tracer until the SDK starts).
 * @returns {import("@opentelemetry/api").Tracer} The tracer
 */
export function getTracer() {
	return trace.getTracer("madz-harness");
}

/**
 * Shut down the telemetry SDK, flushing all pending spans and metrics.
 * @returns {Promise<void>}
 */
export async function shutdownTelemetry() {
	if (!sdk) return;
	const current = sdk;
	sdk = null;
	await current.shutdown();
}

/**
 * Check if telemetry is active.
 * @returns {boolean} True when the SDK is running
 */
export function isTelemetryEnabled() {
	return sdk !== null;
}
