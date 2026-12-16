import { z } from "zod";

const TelemetryExporterSchema = z.object({
	protocol: z.enum(["console", "http", "grpc"]).default("console"),
	endpoint: z.string().url().default("http://localhost:4318"),
	timeoutMs: z.number().int().positive().default(10000),
});

/**
 * Telemetry (OpenTelemetry) configuration section.
 * @type {z.ZodObject}
 */
export const TelemetrySchema = z.object({
	enabled: z.boolean().default(false),
	exporter: TelemetryExporterSchema.default({
		protocol: "console",
		endpoint: "http://localhost:4318",
		timeoutMs: 10000,
	}),
	// The harness is an interactive CLI: sampling would discard agent traces.
	// 1.0 is the correct default (see src/telemetry/sampler.js).
	sampling: z
		.object({
			ratio: z.number().min(0).max(1).default(1.0),
		})
		.default({ ratio: 1.0 }),
});
