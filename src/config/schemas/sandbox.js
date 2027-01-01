import { z } from "zod";

/** A positive integer byte count. */
const bytes = (n) => z.number().int().positive().default(n);

/**
 * Cloud sandbox provider credential schemas.
 * Each provider declares its own credential fields; all are optional
 * (a provider that is configured but has empty credentials will fail
 * at initialization, not at schema validation).
 */
const E2bProviderSchema = z.object({
	apiKey: z.string().default(""),
	template: z.string().default("base"),
});

const DaytonaProviderSchema = z.object({
	apiKey: z.string().default(""),
	image: z.string().default("python"),
});

const ModalProviderSchema = z.object({
	tokenId: z.string().default(""),
	tokenSecret: z.string().default(""),
});

/**
 * Sandbox provider selection and credentials.
 * @type {z.ZodObject}
 */
export const SandboxProvidersSchema = z.object({
	default: z.string().default("local"),
	e2b: E2bProviderSchema.prefault({}),
	daytona: DaytonaProviderSchema.prefault({}),
	modal: ModalProviderSchema.prefault({}),
});

/**
 * Sandbox scope configuration section.
 * @type {z.ZodObject}
 */
export const SandboxScopeSchema = z.object({
	paths: z.array(z.string()).default(["./", "!node_modules/", "/tmp"]),
	permissions: z.array(z.string()).default([]),
	// Process execution mode: true = load restrictedProcess (sandboxed), false = load process (unrestricted).
	// Default true — a user must opt in to looser security by setting this to false.
	restrictedProcess: z.boolean().default(true),
	// Skill discovery settings
	skillScanPaths: z.array(z.string()).default([".skills/", "skills/"]),
	// --- Size limits, in bytes ---
	/** Max size of a file read whole by `file` (read), `agents` and `audio`. */
	maxReadSize: bytes(1048576),
	/** Whole-file cap for `file` reads that use offset/limit pagination. */
	maxPaginatedReadSize: bytes(52428800),
	/** Max content size accepted by `file` write/append. */
	maxWriteSize: bytes(512000),
	/** Max stdout buffer for the `git diff` that `file` runs. */
	maxDiffBuffer: bytes(16777216),
	git: z.object({ maxBuffer: bytes(67108864) }).prefault({}),
	pdf: z.object({ maxFileSize: bytes(52428800) }).prefault({}),
	audio: z.object({ maxFileSize: bytes(26214400) }).prefault({}),
	// --- Policy hooks ---
	/** Bindings that associate registered policy hooks with operations. */
	policyHooks: z
		.array(
			z.object({
				name: z.string(),
				hook: z.string(),
				operations: z.array(z.string()).min(1),
				options: z.record(z.unknown()).optional(),
			}),
		)
		.default([]),
	providers: SandboxProvidersSchema.default({ default: "local" }),
});
