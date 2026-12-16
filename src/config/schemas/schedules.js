import { z } from "zod";

/**
 * Scheduled jobs configuration section.
 * @type {z.ZodObject}
 */
export const SchedulesSchema = z.object({
	syncOnInit: z.boolean().default(true),
	logPath: z.string().optional(),
});
