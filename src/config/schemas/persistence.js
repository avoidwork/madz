import { z } from "zod";

/**
 * Checkpointer persistence configuration section.
 * @type {z.ZodObject}
 */
export const PersistenceSchema = z.object({
	mode: z.enum(["memory", "sqlite"]).default("sqlite"),
});
