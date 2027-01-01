import { z } from "zod";

/**
 * Schema for the per-run runtime context passed to the agent.
 *
 * SECURITY: This schema is an allowlist. No field that holds a secret,
 * credential, or token may be declared here. Unknown fields are rejected
 * by strict mode, which is the primary defense against smuggling sensitive
 * data into the context. Validation fails closed — an invalid context stops
 * the run rather than proceeding with partial data.
 *
 * @type {z.ZodObject}
 */
export const RunContextSchema = z
	.object({
		sessionId: z.string().optional(),
		model: z.string().optional(),
		cwd: z.string(),
		// userId and featureFlags are declared for future use; no producer yet.
		userId: z.string().optional(),
		featureFlags: z.record(z.boolean()).optional(),
	})
	.strict();
