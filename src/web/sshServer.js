import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WebSocketServer } from "ws";
import { woodland } from "woodland";
import * as ptyModule from "node-pty";
import { sandboxBus, FILE_EVENTS } from "./sandboxEvents.js";
import { createSandboxApi } from "./sandboxApi.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// The static frontend lives at the project root under `web/`.
const WEB_DIR = join(__dirname, "..", "..", "web");

/**
 * Check whether an Origin header value is in the allowed origins list.
 * This is the primary defense against cross-site WebSocket hijacking (CSWSH).
 * @param {string | undefined} origin - The request Origin header value.
 * @param {string[]} allowedOrigins - The configured allowed origins.
 * @returns {boolean} True when the origin is allowed.
 */
export function isOriginAllowed(origin, allowedOrigins) {
	return allowedOrigins.includes(origin);
}

// PTY dimension bounds. Ceilings are sized for a 4K render (3840px at
// ~7.5px per cell ≈ 512 cols; 2160px at ~17px per cell ≈ 128 rows); floors
// keep the terminal usable and prevent zero-size PTYs. Querystring values
// are attacker-controllable input, so they are clamped, not rejected.
const COLS_MIN = 20;
const COLS_MAX = 512;
const ROWS_MIN = 5;
const ROWS_MAX = 128;
const COLS_DEFAULT = 80;
const ROWS_DEFAULT = 24;

/**
 * Parse terminal dimensions from WebSocket upgrade querystring parameters.
 * Values are coerced to integers and clamped to safe PTY bounds; missing or
 * non-numeric values fall back to the 80x24 defaults.
 * @param {URLSearchParams} searchParams - The upgrade request's query parameters.
 * @returns {{ cols: number, rows: number }} The clamped terminal dimensions.
 */
export function parseTerminalSize(searchParams) {
	const clamp = (raw, min, max, fallback) => {
		if (raw == null) return fallback;
		const n = parseInt(raw, 10);
		if (!Number.isFinite(n)) return fallback;
		return Math.min(max, Math.max(min, n));
	};
	return {
		cols: clamp(searchParams.get("cols"), COLS_MIN, COLS_MAX, COLS_DEFAULT),
		rows: clamp(searchParams.get("rows"), ROWS_MIN, ROWS_MAX, ROWS_DEFAULT),
	};
}

/**
 * Create the consolidated woodland-based web server.
 *
 * Woodland serves the static terminal frontend (air-gapped: the assets are
 * bundled locally under `web/`, no CDN). A WebSocket relay at `GET /ws` opens
 * a local PTY (the container's shell) and pipes bytes bidirectionally. Origin
 * validation on every upgrade is the primary defense against cross-site
 * WebSocket hijacking (CSWSH).
 *
 * Optional route families mount on the same port when their config toggles
 * are enabled: the AG-UI routes (`config.webRelay.agui.enabled`) and the
 * Agent Protocol routes (`config.webRelay.agentProtocol.enabled`). Both need
 * agent-engine dependencies, so they are injected by the caller (index.js)
 * rather than imported here.
 *
 * @param {Object} opts
 * @param {Object} opts.config - The resolved config (uses `config.webRelay`).
 * @param {Object} [opts.pty] - node-pty module (injectable for tests).
 * @param {Function} [opts.aguiHandler] - AG-UI route handler from
 *   `createAguiHandler` (mounted when `webRelay.agui.enabled`).
 * @param {Function} [opts.agentProtocolHandler] - Agent Protocol route handler
 *   from `createAgentProtocolHandler` (mounted when
 *   `webRelay.agentProtocol.enabled`).
 * @param {Function} [opts.acpHandler] - ACP route handler from
 *   `createAcpHttpHandler` (mounted when `acp.enabled` and
 *   `acp.transport === "http"`).
 * @returns {{ server: import("node:http").Server, wss: import("ws").WebSocketServer, close: () => Promise<void> }}
 */
export function createSshWebServer({
	config,
	pty = ptyModule,
	aguiHandler = null,
	agentProtocolHandler = null,
	acpHandler = null,
}) {
	const web = config?.webRelay ?? {};
	const allowedOrigins = web.allowedOrigins ?? ["http://localhost:3000"];
	const maxSessions = web.maxSessions ?? 5;
	let sessionCount = 0;

	// Route families: only mounted when enabled in config AND a handler was
	// injected. Each handler returns false for paths outside its family.
	const routeHandlers = [];
	if (web.agui?.enabled && aguiHandler) routeHandlers.push(aguiHandler);
	if (web.agentProtocol?.enabled && agentProtocolHandler) {
		routeHandlers.push(agentProtocolHandler);
	}
	if (config?.acp?.enabled && config.acp.transport === "http" && acpHandler) {
		routeHandlers.push(acpHandler);
	}

	// Sandbox API setup
	const sandboxRoot = config?.sandbox?.paths?.[0] ?? process.cwd();
	const sandboxAllowedPaths = config?.sandbox?.paths ?? [process.cwd()];
	const handleSandboxRequest = createSandboxApi({
		sandboxRoot,
		allowedPaths: sandboxAllowedPaths,
	});

	// Woodland serves the static frontend from `web/`. It is the web server.
	const app = woodland({ autoIndex: true });
	app.files("/", WEB_DIR);

	// Wrap the request handler: sandbox API routes first, then the optional
	// AG-UI / Agent Protocol route families, then the static frontend.
	const requestHandler = (req, res) => {
		if (handleSandboxRequest(req, res)) return;
		const dispatch = async () => {
			for (const handler of routeHandlers) {
				// eslint-disable-next-line no-await-in-loop -- sequential route families
				const handled = await handler(req, res);
				if (handled) return;
			}
			app.route(req, res);
		};
		dispatch().catch(() => {
			if (!res.headersSent) {
				res.writeHead(500, { "Content-Type": "application/json" });
			}
			res.end(JSON.stringify({ error: "Internal server error" }));
		});
	};

	const server = createServer(requestHandler);
	const wss = new WebSocketServer({ noServer: true });
	const sandboxWss = new WebSocketServer({ noServer: true });

	server.on("upgrade", (req, socket, head) => {
		const pathname = req.url?.split("?")[0] ?? "";
		const origin = req.headers.origin;

		// Sandbox WebSocket endpoint
		if (pathname === "/ws/sandbox") {
			if (!isOriginAllowed(origin, allowedOrigins)) {
				socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
				socket.destroy();
				return;
			}
			sandboxWss.handleUpgrade(req, socket, head, (ws) => {
				sandboxWss.emit("connection", ws, req);
			});
			return;
		}

		// Terminal WebSocket endpoint
		if (pathname !== "/ws") {
			socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
			socket.destroy();
			return;
		}
		if (!isOriginAllowed(origin, allowedOrigins)) {
			socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
			socket.destroy();
			return;
		}
		if (sessionCount >= maxSessions) {
			socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
			socket.destroy();
			return;
		}
		wss.handleUpgrade(req, socket, head, (ws) => {
			wss.emit("connection", ws, req);
		});
	});

	// Sandbox WebSocket: broadcast file events to all connected clients
	const sandboxClients = new Set();
	sandboxWss.on("connection", (ws) => {
		sandboxClients.add(ws);
		ws.on("close", () => sandboxClients.delete(ws));
		ws.on("error", () => sandboxClients.delete(ws));
	});

	// Subscribe to file events and broadcast to sandbox WebSocket clients
	const broadcastEvent = (event) => {
		const payload = JSON.stringify(event);
		for (const client of sandboxClients) {
			if (client.readyState === 1) {
				client.send(payload);
			}
		}
	};

	const eventTypes = Object.values(FILE_EVENTS);
	for (const eventType of eventTypes) {
		sandboxBus.on(eventType, broadcastEvent);
	}

	wss.on("connection", (ws, req) => {
		sessionCount += 1;
		let session = null;

		// Terminal dimensions come from the upgrade querystring
		// (/ws?cols=<n>&rows=<n>), clamped to safe PTY bounds and defaulting
		// to 80x24 when missing or invalid. Live resize is supported via
		// JSON control frames ({"type":"resize","cols":N,"rows":N}).
		const { cols, rows } = parseTerminalSize(
			new URL(req?.url ?? "/ws", "http://localhost").searchParams,
		);
		// Track the PTY's current dimensions so resize control frames that
		// match them are no-ops (no redundant SIGWINCH on connect).
		let ptyCols = cols;
		let ptyRows = rows;

		const teardown = () => {
			if (session) {
				try {
					session.close();
				} catch {
					// Session already closed.
				}
				session = null;
			}
			sessionCount = Math.max(0, sessionCount - 1);
		};

		ws.on("close", teardown);

		// Open the container's shell as a local PTY and pipe bytes both ways.
		// The shell's message/close handlers are registered last so they take
		// precedence over the idle/teardown handlers.
		//
		// Spawn a login shell (`-l`) so it sources /etc/profile.d/madz-app.sh,
		// which launches the Ink TUI. A bare `/bin/bash` is not a login shell
		// and would give a plain prompt without the app.
		const shell = pty.spawn("/bin/bash", ["-l"], {
			name: "xterm-256color",
			cols,
			rows,
		});
		session = shell;
		// Send shell output as a binary frame. The browser client sets
		// `binaryType = "arraybuffer"` and decodes with `new Uint8Array(...)`,
		// which yields an empty buffer for a text frame — so text frames would
		// render nothing.
		shell.onData((data) => ws.send(Buffer.from(data)));
		shell.onExit(() => ws.close());
		ws.on("message", (data) => {
			const str = data.toString();
			if (str.startsWith("{") && str.includes('"type"')) {
				try {
					const msg = JSON.parse(str);
					if (msg.type === "resize") {
						const { cols: c, rows: r } = parseTerminalSize(
							new URLSearchParams({ cols: String(msg.cols), rows: String(msg.rows) }),
						);
						// No-op guard: skip the resize (and its SIGWINCH) when
						// the frame matches the PTY's current dimensions.
						if (c !== ptyCols || r !== ptyRows) {
							shell.resize(c, r);
							ptyCols = c;
							ptyRows = r;
						}
						return;
					}
				} catch {
					// Not valid JSON — fall through to PTY.
				}
			}
			shell.write(data);
		});
		ws.on("close", () => shell.kill());
	});

	/**
	 * Close the server and all open sessions.
	 * @returns {Promise<void>}
	 */
	const close = () =>
		new Promise((resolve) => {
			// Unsubscribe from file events
			for (const eventType of eventTypes) {
				sandboxBus.off(eventType, broadcastEvent);
			}
			// Close all sandbox WebSocket clients
			for (const client of sandboxClients) {
				client.close();
			}
			sandboxClients.clear();
			sandboxWss.close(() => {
				wss.close(() => {
					server.close(() => resolve());
				});
			});
		});

	return { server, wss, sandboxWss, close };
}
