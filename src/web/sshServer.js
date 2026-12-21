import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WebSocketServer } from "ws";
import { woodland } from "woodland";
import * as ptyModule from "node-pty";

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

/**
 * Create the browser-based SSH terminal relay server.
 *
 * Woodland serves the static terminal frontend (air-gapped: the assets are
 * bundled locally under `web/`, no CDN). A WebSocket relay at `GET /ws` opens
 * a local PTY (the container's shell) and pipes bytes bidirectionally. Origin
 * validation on every upgrade is the primary defense against cross-site
 * WebSocket hijacking (CSWSH).
 *
 * @param {Object} opts
 * @param {Object} opts.config - The resolved config (uses `config.webRelay`).
 * @param {Object} [opts.pty] - node-pty module (injectable for tests).
 * @returns {{ server: import("node:http").Server, wss: import("ws").WebSocketServer, close: () => Promise<void> }}
 */
export function createSshWebServer({ config, pty = ptyModule }) {
	const web = config?.webRelay ?? {};
	const allowedOrigins = web.allowedOrigins ?? ["http://localhost:3000"];
	const maxSessions = web.maxSessions ?? 5;
	const idleTimeoutMs = web.idleTimeoutMs ?? 300000;
	let sessionCount = 0;

	// Woodland serves the static frontend from `web/`. It is the web server.
	const app = woodland({ autoIndex: true });
	app.files("/", WEB_DIR);

	const server = createServer(app.route);
	const wss = new WebSocketServer({ noServer: true });

	server.on("upgrade", (req, socket, head) => {
		// Only the /ws route is upgradeable. Any other path (/, /vendor/*, etc.)
		// is a plain HTTP request and must not be hijacked into a WebSocket.
		const pathname = req.url?.split("?")[0] ?? "";
		if (pathname !== "/ws") {
			socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
			socket.destroy();
			return;
		}
		const origin = req.headers.origin;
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

	wss.on("connection", (ws) => {
		sessionCount += 1;
		let session = null;
		let idleTimer = null;

		const teardown = () => {
			if (idleTimer) {
				clearTimeout(idleTimer);
				idleTimer = null;
			}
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

		const resetIdle = () => {
			if (idleTimer) {
				clearTimeout(idleTimer);
			}
			idleTimer = setTimeout(() => {
				ws.close();
			}, idleTimeoutMs);
		};

		ws.on("message", resetIdle);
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
			cols: 80,
			rows: 24,
		});
		session = shell;
		// Send shell output as a binary frame. The browser client sets
		// `binaryType = "arraybuffer"` and decodes with `new Uint8Array(...)`,
		// which yields an empty buffer for a text frame — so text frames would
		// render nothing.
		shell.onData((data) => ws.send(Buffer.from(data)));
		shell.onExit(() => ws.close());
		ws.on("message", (data) => {
			// The client sends a JSON resize control message; everything else is
			// raw terminal input. Distinguish them so control frames are not
			// written to the shell as literal text.
			if (typeof data === "string" && data.startsWith("{")) {
				try {
					const msg = JSON.parse(data);
					if (msg.type === "resize" && typeof shell.resize === "function") {
						shell.resize(msg.cols, msg.rows);
						return;
					}
				} catch {
					// Not JSON — fall through and treat as raw input.
				}
			}
			shell.write(data);
		});
		ws.on("close", () => shell.kill());
		resetIdle();
	});

	/**
	 * Close the server and all open sessions.
	 * @returns {Promise<void>}
	 */
	const close = () =>
		new Promise((resolve) => {
			wss.close(() => {
				server.close(() => resolve());
			});
		});

	return { server, wss, close };
}
