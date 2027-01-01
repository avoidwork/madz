import { z } from "zod";

const MemoryGcSchema = z.object({
	enabled: z.boolean().default(true),
	idleTimeoutMs: z.number().int().positive().default(300000),
	maxGcPerHour: z.number().int().positive().default(4),
});

/**
 * Background memory consolidation (dreaming pattern) configuration.
 * @type {z.ZodObject}
 */
export const MemoryConsolidationSchema = z.object({
	enabled: z.boolean().default(false),
	cron: z.string().default("0 3 * * *"),
	retentionDays: z.number().int().min(0).default(90),
	promotionWindowDays: z.number().int().positive().default(7),
	notify: z.boolean().default(false),
});

/**
 * Memory storage configuration section.
 * @type {z.ZodObject}
 */
export const MemorySchema = z.object({
	directory: z.string().default("memory/"),
	contextDir: z.string().default("memory/context/"),
	schedulesDir: z.string().default("memory/schedules/"),
	sessionsDir: z.string().default("memory/sessions/"),
	screenshotsDir: z.string().default("memory/screenshots/"),
	checkpointsDir: z.string().default("memory/checkpoints/"),
	toolsDir: z.string().default("memory/tools/"),
	ephemeralLimit: z.number().int().positive().default(5),
	maxEntries: z.number().int().positive().default(100),
	maxTodos: z.number().int().positive().default(100),
	gc: MemoryGcSchema.default({ enabled: true, idleTimeoutMs: 300000, maxGcPerHour: 4 }),
	consolidation: MemoryConsolidationSchema.default({
		enabled: false,
		cron: "0 3 * * *",
		retentionDays: 90,
		promotionWindowDays: 7,
		notify: false,
	}),
});