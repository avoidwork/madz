import { z } from "zod";

/**
 * Compiled-graph subagent configuration. Each entry describes a pre-compiled
 * LangGraph graph the orchestrator may delegate to as a deepagents
 * `CompiledSubAgent` (#2869). `path` is a project-local module file path
 * (validated at load time against the project root — bare package specifiers
 * and built-in module specifiers are rejected); `name` is the exported graph
 * variable. The remaining fields are optional. Defaults to empty so the
 * feature is off unless explicitly configured.
 *
 * Security note: allowlisted module files execute at import time. Only point
 * `path` at trusted project-local files.
 */
export const CompiledGraphsSchema = z
	.record(
		z.string().min(1),
		z.object({
			path: z.string().min(1),
			name: z.string().min(1),
			description: z.string().optional(),
			tools: z.array(z.string().min(1)).optional(),
			mode: z.enum(["isolated", "fork"]).optional(),
		}),
	)
	.default({});
