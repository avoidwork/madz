import { z } from "zod";

const MemoryGcSchema = z.object({
	enabled: z.boolean().default(true),
	idleTimeoutMs: z.number().int().positive().default(300000),
	maxGcPerHour: z.number().int().positive().default(4),
});

/**
 * A memory namespace declaration: a path relative to the memory directory and
 * whether writes into it are refused.
 * @type {z.ZodObject}
 */
const MemoryNamespaceSchema = z.object({
	path: z.string().min(1),
	readOnly: z.boolean(),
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
	namespaces: z.array(MemoryNamespaceSchema).default([]),
});
