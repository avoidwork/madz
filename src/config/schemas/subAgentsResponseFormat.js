import { z } from "zod";

/**
 * Zod schema for the `subAgentsResponseFormat` config section.
 * Maps agent names to their responseFormat configurations.
 * @type {z.ZodObject}
 */
export const SubAgentsResponseFormatSchema = z.record(
	z.object({
		fields: z.record(
			z.object({
				type: z.enum(["string", "number", "boolean", "object", "array"]),
				description: z.string().max(10000).optional(),
				required: z.boolean().default(true),
				maxLength: z.number().int().positive().max(10000).optional(),
				minLength: z.number().int().nonnegative().optional(),
				minimum: z.number().optional(),
				maximum: z.number().optional(),
				items: z
					.lazy(() =>
						z.object({
							type: z.enum(["string", "number", "boolean", "object", "array"]),
							description: z.string().max(10000).optional(),
							required: z.boolean().default(true),
							maxLength: z.number().int().positive().max(10000).optional(),
							minLength: z.number().int().nonnegative().optional(),
							minimum: z.number().optional(),
							maximum: z.number().optional(),
						}),
					)
					.optional(),
				properties: z
					.record(
						z.lazy(() =>
							z.object({
								type: z.enum(["string", "number", "boolean", "object", "array"]),
								description: z.string().max(10000).optional(),
								required: z.boolean().default(true),
								maxLength: z.number().int().positive().max(10000).optional(),
								minLength: z.number().int().nonnegative().optional(),
								minimum: z.number().optional(),
								maximum: z.number().optional(),
							}),
						),
					)
					.optional(),
			}),
		),
		strict: z.boolean().default(true),
	}),
);
