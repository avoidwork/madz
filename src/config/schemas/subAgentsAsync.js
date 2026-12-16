import { z } from "zod";

/**
 * Per-agent async subagent configuration. Each entry describes a remote
 * Agent Protocol subagent the orchestrator may launch in the background.
 * `graphId` is required; the remaining fields are optional and mirror the
 * deepagents `AsyncSubAgent` shape. Defaults to empty so the feature is off
 * unless explicitly configured (experimental).
 */
export const SubAgentsAsyncSchema = z
	.record(
		z.string(),
		z.object({
			graphId: z.string().min(1),
			url: z.string().optional(),
			headers: z.record(z.string(), z.string()).optional(),
			notifyParent: z.boolean().optional(),
			mode: z.enum(["isolated", "fork"]).optional(),
		}),
	)
	.default({});
