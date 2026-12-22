import { z } from "zod";

/**
 * Configuration for the browser-based SSH terminal relay served from the
 * container. The web layer is a transport over the existing container shell /
 * Ink TUI, not a new UI. No login, no user system — the primary defense is
 * Origin validation on every WebSocket upgrade.
 *
 * The section is `webRelay` so the logical opt-in env var is `WEB_RELAY_ENABLED`
 * (mapped automatically by the config loader's schema-driven reverse map).
 */
export const WebRelaySchema = z.object({
	/** Whether the web SSH terminal server is enabled. Opt-in via WEB_RELAY_ENABLED=true. */
	enabled: z.boolean().default(false),
	/** Bind address. Must be 0.0.0.0 to be reachable from outside the container. */
	host: z.string().default("0.0.0.0"),
	/** Web server port. */
	port: z.number().int().positive().default(3000),
	/**
	 * Allowed Origin values for WebSocket upgrades. Primary CSWSH defense.
	 *
	 * PWA note: Chrome's install flow requires a secure context (HTTPS or
	 * localhost). When the relay is fronted by TLS and installed as a PWA,
	 * the installed origin must be added here or the WebSocket upgrade is
	 * rejected with 403.
	 */
	allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
	/** Max concurrent terminal sessions. */
	maxSessions: z.number().int().positive().default(5),
});
