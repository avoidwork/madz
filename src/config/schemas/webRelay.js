import { z } from "zod";

/**
 * AG-UI route configuration, nested under `webRelay`. The AG-UI endpoint is
 * a route family on the consolidated woodland-based web server — it has no
 * host or port of its own; it uses the webRelay host and port.
 */
export const WebRelayAguiSchema = z.object({
	/** Whether the AG-UI route family is mounted. Default: false. */
	enabled: z.boolean().default(false),
	/** Allowed CORS origins for the AG-UI routes. */
	allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
	/** Maximum concurrent SSE connections. Default: 10. */
	maxConnections: z.number().int().min(1).max(100).default(10),
	/** Whether the LangGraph-protocol stream channel (`POST /agui/stream`)
	 * is enabled. Default: true. */
	streamEnabled: z.boolean().default(true),
});

/**
 * Agent Protocol route configuration, nested under `webRelay`. The Agent
 * Protocol routes are a route family on the consolidated woodland-based web
 * server — they have no host or port of their own. Authentication is fully
 * modeled here: `auth.apiKey` (legacy single key), `auth.apiKeys`
 * (`userId:secret[:role];...` multi-user entries), and `auth.jwtSecret`
 * (HS256). Secret values may reference environment variables via the
 * loader's env-interpolation (e.g. `${AGENT_PROTOCOL_JWT_SECRET}`) so raw
 * secrets never need to be committed to config.yaml.
 */
export const WebRelayAgentProtocolAuthSchema = z.object({
	/** Legacy single API key (user "default", role "admin"). Empty disables. */
	apiKey: z.string().default(""),
	/** Multi-user API keys: `userId:secret[:role];...` entries. Empty disables. */
	apiKeys: z.string().default(""),
	/** HS256 JWT signing secret. Empty disables JWT auth. */
	jwtSecret: z.string().default(""),
});

export const WebRelayAgentProtocolSchema = z.object({
	/** Whether the Agent Protocol route family is mounted. Default: false. */
	enabled: z.boolean().default(false),
	/** Allowed CORS origins for the Agent Protocol routes. */
	allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
	/** Maximum accepted request body size in bytes. Default: 1 MB. */
	maxBodySize: z.number().int().positive().default(1048576),
	/** Maximum concurrent active runs. Default: 10. */
	maxConcurrentRuns: z.number().int().positive().default(10),
	/** Authentication credentials (modeled in config, env-interpolated). */
	auth: WebRelayAgentProtocolAuthSchema.prefault({}),
});

/**
 * Configuration for the consolidated woodland-based web server: the browser
 * SSH terminal relay, the sandbox IDE UI, and (when their route-family
 * toggles are enabled) the AG-UI and Agent Protocol routes — all on one
 * port with one lifecycle. The web layer is a transport over the existing
 * container shell / Ink TUI, not a new UI. No login, no user system — the
 * primary defense is Origin validation on every WebSocket upgrade.
 *
 * The section is `webRelay` so the logical opt-in env var is `WEB_RELAY_ENABLED`
 * (mapped automatically by the config loader's schema-driven reverse map).
 */
export const WebRelaySchema = z.object({
	/** Whether the consolidated web server is enabled. Opt-in via WEB_RELAY_ENABLED=true. */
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
	/** AG-UI route family (POST /agui, POST /agui/stream, GET /agui/health). */
	agui: WebRelayAguiSchema.prefault({}),
	/** Agent Protocol route family (/runs, /threads, /store, /assistants, /ok). */
	agentProtocol: WebRelayAgentProtocolSchema.prefault({}),
});
