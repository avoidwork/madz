import { z } from "zod";

/**
 * A single fallback model spec: `provider:model`.
 *
 * The provider segment must be non-empty and contain no colon or whitespace;
 * the first colon is the separator and the model segment (which may itself
 * contain colons, e.g. `openai:gpt-4o:latest`) must be non-empty.
 * @type {z.ZodString}
 */
export const FallbackModelSpecSchema = z
	.string()
	.regex(/^[^:\s]+:.+$/, 'expected "provider:model" format with non-empty segments');

/**
 * The `fallbackModels` config section: an ordered list of `provider:model`
 * strings forming the fallback chain. The first entry is tried first. An
 * empty list (the default) disables model fallback.
 * @type {z.ZodArray}
 */
export const FallbackModelsSchema = z.array(FallbackModelSpecSchema).default([]);
