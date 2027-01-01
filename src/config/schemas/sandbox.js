import { z } from "zod";
import { CloudSandboxSchema } from "./cloudSandbox.js";
import { listPolicyHooks } from "../../agent/policyHooks.js";

/** A positive integer byte count. */
const bytes = (n) => z.number().int().positive().default(n);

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
	// --- File transfer settings for remote sandbox environments ---
	fileTransfer: z
		.object({
			/** Maximum file size for upload/download operations (default: 10 MB). */
			maxFileSize: bytes(10485760),
			/** Default upload path mappings (host path → sandbox path). */
			uploadMappings: z.record(z.string()).default({}),
			/** Default download path mappings (sandbox path → host path). */
			downloadMappings: z.record(z.string()).default({}),
		})
		.prefault({}),
	// Cloud sandbox provider configuration (opt-in)
	cloud: CloudSandboxSchema.prefault({}),
	// --- Backend policy hooks (programmatic access control) ---
	/**
	 * Policy hook definitions evaluated before backend operations. Each entry
	 * references a registered hook by name — config is data, not code.
	 */
	policyHooks: z
		.array(
			z.object({
				/** Unique name for this hook definition. */
				name: z.string().min(1),
				/** Registered hook name (validated against the registry). */
				hook: z.enum(["quota", "contentFilter", "auditLog"], {
					error: `unknown policy hook; registered hooks: ${listPolicyHooks().join(", ")}`,
				}),
				/** Optional restriction to a subset of read|readRaw|write|edit|delete. */
				operations: z.array(z.string()).optional(),
				/** Hook-specific options (e.g. { maxBytes } for quota). */
				options: z.record(z.unknown()).optional(),
			}),
		)
		.default([]),
});
