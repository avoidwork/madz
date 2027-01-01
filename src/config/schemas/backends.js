import { z } from "zod";

/**
 * Schema for a single custom backend entry.
 * Each entry declares the module path to import and the route prefix
 * under which the backend's operations are served.
 */
export const BackendEntrySchema = z.object({
	/** Path to the backend module (relative to the project root or absolute). */
	module: z.string().min(1),
	/** Route prefix for this backend (must start with "/", must not be "/"). */
	route: z
		.string()
		.refine((r) => r.startsWith("/"), { message: "route must start with '/'" })
		.refine((r) => r !== "/", { message: "route '/' is reserved for the default backend" }),
	/** Whether this backend is enabled (default: true). */
	enabled: z.boolean().default(true),
});

/**
 * Schema for the top-level `backends` config section.
 * A record keyed by backend name, where each value is a BackendEntrySchema.
 */
export const BackendsSchema = z.record(BackendEntrySchema).default({});
