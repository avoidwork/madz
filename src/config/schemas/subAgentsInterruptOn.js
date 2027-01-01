import { z } from "zod";

/**
 * A single tool's interrupt configuration: either a boolean gate or an
 * InterruptOnConfig object. Kept permissive (design decision 5) so the full
 * langchain InterruptOnConfig shape — including fields future issues add,
 * such as `allowedDecisions` (#2872) — is accepted without re-declaring
 * library types.
 * @type {z.ZodUnion}
 */
export const InterruptOnConfigSchema = z.union([
	z.boolean(),
	z
		.object({
			allowedDecisions: z.array(z.string()).optional(),
			description: z.string().optional(),
		})
		.passthrough(),
]);

/**
 * The `subAgentsInterruptOn` config section: per-subagent interrupt-policy
 * overrides keyed by subagent name. Each value maps tool names to
 * `boolean | InterruptOnConfig` entries.
 *
 * An explicit empty object disables interrupts for that subagent; an absent
 * key means the subagent inherits the orchestrator's configuration. Defaults
 * to `{}` so the feature is off unless explicitly configured.
 * @type {z.ZodRecord}
 */
export const SubAgentsInterruptOnSchema = z
	.record(z.string(), z.record(z.string(), InterruptOnConfigSchema))
	.default({});
