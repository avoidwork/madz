import { metrics } from "@opentelemetry/api";

const METER_NAME = "madz-harness";

// A single shared meter for the whole harness. Creating one per factory call
// would spawn a fresh meter (and duplicate instruments) on every invocation.
const meter = metrics.getMeter(METER_NAME);

/**
 * Create a token usage counter backed by an OpenTelemetry counter.
 * @returns {{ record: Function, name: string, kind: string }} Counter wrapper
 */
export function createTokenCounter() {
	const name = "gen_ai.client.token.usage";
	const counter = meter.createCounter(name, { unit: "{token}" });
	return {
		name,
		kind: "counter",
		record: function (inputTokens, outputTokens) {
			if (inputTokens) counter.add(inputTokens, { "gen_ai.token.type": "input" });
			if (outputTokens) counter.add(outputTokens, { "gen_ai.token.type": "output" });
			return {
				inputTokens,
				outputTokens,
				total: (inputTokens || 0) + (outputTokens || 0),
			};
		},
	};
}

/**
 * Create a duration histogram backed by an OpenTelemetry histogram.
 * @returns {{ record: Function, name: string, kind: string }} Histogram wrapper
 */
export function createDurationHistogram() {
	const name = "gen_ai.server.request.duration";
	const histogram = meter.createHistogram(name, { unit: "ms" });
	return {
		name,
		kind: "histogram",
		record: function (durationMs) {
			if (typeof durationMs === "number") histogram.record(durationMs);
			return { duration: durationMs };
		},
	};
}
