import { z } from "zod";

/**
 * AG-UI endpoint configuration schema.
 *
 * Controls the AG-UI protocol HTTP server that exposes typed event streams
 * to AG-UI-compatible frontends.
 */
export const AguiSchema = z.object({
	/** Whether the AG-UI endpoint is enabled. Default: false. */
	enabled: z.boolean().default(false),
	/** Port to listen on. Default: 3001. */
	port: z.number().int().min(1).max(65535).default(3001),
	/** Host to bind to. Default: "127.0.0.1". */
	host: z.string().default("127.0.0.1"),
	/** Allowed CORS origins. Default: ["http://localhost:3000"]. */
	allowedOrigins: z.array(z.string()).default(["http://localhost:3000"]),
	/** Maximum concurrent SSE connections. Default: 10. */
	maxConnections: z.number().int().min(1).max(100).default(10),
	/** Whether the LangGraph-protocol stream channel (`POST /agui/stream`) is
	 * enabled. Default: true. */
	streamEnabled: z.boolean().default(true),
});
