import { z } from "zod";

/**
 * Maximum string length allowed in a responseFormat field definition.
 * Prevents unbounded input (DoS prevention).
 * @type {number}
 */
const MAX_STRING_LENGTH = 10000;

/**
 * Maximum array size allowed in a responseFormat field definition.
 * @type {number}
 */
const MAX_ARRAY_SIZE = 100;

/**
 * Zod schema for a single field definition within a responseFormat.
 * Supports primitive types with optional constraints.
 * @type {z.ZodObject}
 */
export const ResponseFormatFieldSchema = z.object({
	type: z.enum(["string", "number", "boolean", "object", "array"]),
	description: z.string().max(MAX_STRING_LENGTH).optional(),
	required: z.boolean().default(true),
	maxLength: z.number().int().positive().max(MAX_STRING_LENGTH).optional(),
	minLength: z.number().int().nonnegative().optional(),
	minimum: z.number().optional(),
	maximum: z.number().optional(),
	items: z.lazy(() => ResponseFormatFieldSchema).optional(),
	properties: z.record(z.lazy(() => ResponseFormatFieldSchema)).optional(),
});

/**
 * Zod schema for the responseFormat configuration on a subagent definition.
 * Defines the expected output structure that subagent results are validated
 * against. Bounded input prevents unbounded consumption.
 * @type {z.ZodObject}
 */
export const ResponseFormatSchema = z.object({
	fields: z
		.record(ResponseFormatFieldSchema)
		.refine((fields) => Object.keys(fields).length <= MAX_ARRAY_SIZE, {
			message: `Maximum ${MAX_ARRAY_SIZE} fields allowed`,
		}),
	strict: z.boolean().default(true),
});

/**
 * Convert a ResponseFormatSchema config object into a Zod schema for runtime
 * validation of subagent output.
 * @param {Object} config - The responseFormat configuration object
 * @param {Object} config.fields - Field definitions keyed by name
 * @param {boolean} [config.strict=true] - Whether to reject unknown keys
 * @returns {z.ZodObject} A Zod schema for validating subagent output
 */
export function buildResponseFormatZodSchema(config) {
	const shape = {};

	for (const [fieldName, fieldDef] of Object.entries(config.fields)) {
		let fieldSchema;

		switch (fieldDef.type) {
			case "string": {
				let s = z.string();
				if (fieldDef.minLength !== undefined) s = s.min(fieldDef.minLength);
				if (fieldDef.maxLength !== undefined) s = s.max(fieldDef.maxLength);
				fieldSchema = s;
				break;
			}
			case "number": {
				let n = z.number();
				if (fieldDef.minimum !== undefined) n = n.min(fieldDef.minimum);
				if (fieldDef.maximum !== undefined) n = n.max(fieldDef.maximum);
				fieldSchema = n;
				break;
			}
			case "boolean":
				fieldSchema = z.boolean();
				break;
			case "array": {
				if (fieldDef.items) {
					const itemSchema = buildFieldSchema(fieldDef.items);
					fieldSchema = z.array(itemSchema).max(MAX_ARRAY_SIZE);
				} else {
					fieldSchema = z.array(z.unknown()).max(MAX_ARRAY_SIZE);
				}
				break;
			}
			case "object": {
				if (fieldDef.properties) {
					fieldSchema = buildResponseFormatZodSchema({
						fields: fieldDef.properties,
						strict: config.strict,
					});
				} else {
					fieldSchema = z.record(z.unknown());
				}
				break;
			}
			default:
				fieldSchema = z.unknown();
		}

		if (!fieldDef.required) {
			fieldSchema = fieldSchema.optional();
		}

		shape[fieldName] = fieldSchema;
	}

	const schema = z.object(shape);
	return config.strict !== false ? schema.strict() : schema;
}

/**
 * Build a Zod schema for a single field (used recursively for nested fields).
 * @param {Object} fieldDef - Field definition object
 * @returns {z.ZodType} Zod schema for the field
 */
function buildFieldSchema(fieldDef) {
	switch (fieldDef.type) {
		case "string": {
			let s = z.string();
			if (fieldDef.minLength !== undefined) s = s.min(fieldDef.minLength);
			if (fieldDef.maxLength !== undefined) s = s.max(fieldDef.maxLength);
			return s;
		}
		case "number": {
			let n = z.number();
			if (fieldDef.minimum !== undefined) n = n.min(fieldDef.minimum);
			if (fieldDef.maximum !== undefined) n = n.max(fieldDef.maximum);
			return n;
		}
		case "boolean":
			return z.boolean();
		case "array":
			if (fieldDef.items) {
				return z.array(buildFieldSchema(fieldDef.items)).max(MAX_ARRAY_SIZE);
			}
			return z.array(z.unknown()).max(MAX_ARRAY_SIZE);
		case "object":
			if (fieldDef.properties) {
				return buildResponseFormatZodSchema({
					fields: fieldDef.properties,
					strict: true,
				});
			}
			return z.record(z.unknown());
		default:
			return z.unknown();
	}
}
