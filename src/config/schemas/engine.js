import { z } from "zod";

/**
 * Configuration for the headless engine's WebSocket transport — the adapter
 * that exposes the engine's interface contract to remote frontends (web UI,
 * native desktop app). Disabled by default; enabling it binds a WebSocket
 * server that routes contract-validated commands to the engine and streams
 * canonical events back.
 *
 * The section is `engine` so the logical opt-in env var is `ENGINE_ENABLED`
 * (mapped automatically by the config loader's schema-driven reverse map).
 */
export const EngineSchema = z.object({
	/** Whether the engine WebSocket transport is enabled. Opt-in via ENGINE_ENABLED=true. */
	enabled: z.boolean().default(false),
	/** Bind address. Must be 0.0.0.0 to be reachable from outside the container. */
	host: z.string().default("0.0.0.0"),
	/** WebSocket server port. */
	port: z.number().int().positive().default(3001),
	/**
	 * Allowed Origin values for WebSocket upgrades. Primary CSWSH defense,
	 * mirroring the webRelay pattern.
	 */
	allowedOrigins: z.array(z.string()).default(["http://localhost:3001"]),
	/** Max concurrent frontend connections. */
	maxSessions: z.number().int().positive().default(5),
	/** Idle timeout in ms; connections idle longer than this are closed. */
	idleTimeoutMs: z.number().int().positive().default(300000),
});
