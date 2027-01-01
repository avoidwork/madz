import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WebSocketServer } from "ws";
import { woodland } from "woodland";
import * as ptyModule from "node-pty";
import { sandboxBus, FILE_EVENTS } from "./sandboxEvents.js";
import { registerSandboxRoutes } from "./sandboxApi.js";
import { isOriginAllowed, resolveAllowedOrigins } from "./origins.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// The static frontend lives at the project root under `web/`.
const WEB_DIR = join(__dirname, "..", "..", "web");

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
 * Optional route families register on the same port when their config toggles
 * are enabled: the AG-UI routes (`config.webRelay.agui.enabled`), the Agent
 * Protocol routes (`config.webRelay.agentProtocol.enabled`), and the ACP route
 * (`config.acp.enabled` with `config.acp.transport === "http"`). The AG-UI,
 * Agent Protocol, and ACP routes need agent-engine dependencies, so their
 * registration functions are injected by the caller (index.js) rather than
 * imported here.
 *
 * @param {Object} opts
 * @param {Object} opts.config - The resolved config (uses `config.webRelay`).
 * @param {Object} [opts.pty] - node-pty module (injectable for tests).
 * @param {Function} [opts.registerAguiRoutes] - Registers the AG-UI routes
 *   (called when `webRelay.agui.enabled`).
 * @param {Function} [opts.registerAgentProtocolRoutes] - Registers the Agent
 *   Protocol routes (called when `webRelay.agentProtocol.enabled`).
 * @param {Function} [opts.registerAcpRoutes] - Registers the ACP route (called
 *   when `acp.enabled` and `acp.transport === "http"`).
 * @param {Object} [opts.aguiOptions] - Options forwarded to the AG-UI registrar.
 * @param {Object} [opts.agentProtocolOptions] - Options forwarded to the Agent
 *   Protocol registrar.
 * @param {Object} [opts.acpOptions] - Options forwarded to the ACP registrar.
 * @returns {{ server: import("node:http").Server, wss: import("ws").WebSocketServer, close: () => Promise<void> }}
 */
export function createSshWebServer({
	config,
	pty = ptyModule,
	registerAguiRoutes = null,
	registerAgentProtocolRoutes = null,
	registerAcpRoutes = null,
	aguiOptions = {},
	agentProtocolOptions = {},
	acpOptions = {},
}) {
	const web = config?.webRelay ?? {};
	const allowedOrigins = resolveAllowedOrigins(web);
	const maxSessions = web.maxSessions ?? 5;
	let sessionCount = 0;

	// Sandbox API setup
	const sandboxRoot = config?.sandbox?.paths?.[0] ?? process.cwd();
	const sandboxAllowedPaths = config?.sandbox?.paths ?? [process.cwd()];

	// Woodland is the web server. It owns routing, the Origin allowlist, the
	// Access-Control-* headers, CORS preflight, 404/405 for unregistered paths,
	// and the static frontend from `web/`. Every route family registers discrete
	// routes on it — there is no manual dispatch loop and no hand-rolled CORS.
	//
	// `corsExpose` lists the request headers a cross-origin client may send;
	// woodland echoes it as Access-Control-Allow-Headers on preflight. Without
	// it the Agent Protocol's Authorization header would be rejected.
	const app = woodland({
		autoIndex: true,
		origins: allowedOrigins,
		corsExpose: "Content-Type, Authorization",
	});

	registerSandboxRoutes(app, { sandboxRoot, allowedPaths: sandboxAllowedPaths });
	if (web.agui?.enabled && registerAguiRoutes) registerAguiRoutes(app, aguiOptions);
	if (web.agentProtocol?.enabled && registerAgentProtocolRoutes) {
		registerAgentProtocolRoutes(app, agentProtocolOptions);
	}
	if (config?.acp?.enabled && config.acp.transport === "http" && registerAcpRoutes) {
		registerAcpRoutes(app, acpOptions);
	}

	app.files("/", WEB_DIR);

	const server = createServer(app.route);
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
