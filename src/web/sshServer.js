import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WebSocketServer } from "ws";
import * as ptyModule from "node-pty";
import * as sshModule from "ssh2";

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
 * Serves the static terminal frontend at `GET /` and a WebSocket relay at
 * `GET /ws`. On connection it opens a local PTY (default) or an outbound SSH
 * session and pipes bytes bidirectionally. Origin validation on every upgrade
 * is the primary defense against cross-site WebSocket hijacking (CSWSH).
 *
 * @param {Object} opts
 * @param {Object} opts.config - The resolved config (uses `config.webRelay`).
 * @param {Object} opts.logger - The structured logger.
 * @param {Object} [opts.pty] - node-pty module (injectable for tests).
 * @param {Object} [opts.ssh] - ssh2 module (injectable for tests).
 * @returns {{ server: import("node:http").Server, wss: import("ws").WebSocketServer, close: () => Promise<void> }}
 */
export function createSshWebServer({ config, logger, pty = ptyModule, ssh = sshModule }) {
	const web = config?.webRelay ?? {};
	const allowedOrigins = web.allowedOrigins ?? ["http://localhost:3000"];
	const maxSessions = web.maxSessions ?? 5;
	const idleTimeoutMs = web.idleTimeoutMs ?? 300000;
	const mode = web.mode ?? "local";
	let sessionCount = 0;

	const server = createServer(async (req, res) => {
		if (req.url === "/" || req.url === "/index.html") {
			try {
				const html = await readFile(join(WEB_DIR, "index.html"), "utf-8");
				res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
				res.end(html);
			} catch (err) {
				logger.error(`Web frontend not found: ${err.message}`);
				res.writeHead(500);
				res.end("terminal frontend not found");
			}
			return;
		}
		res.writeHead(404);
		res.end();
	});

	const wss = new WebSocketServer({ noServer: true });

	server.on("upgrade", (req, socket, head) => {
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

		const openSession = () => {
			if (mode === "remote") {
				const remote = web.remote ?? {};
				const client = new ssh.Client();
				client
					.on("ready", () => {
						client.shell({ term: "xterm-256color" }, (err, stream) => {
							if (err) {
								logger.error(`Web SSH shell failed: ${err.message}`);
								ws.close();
								return;
							}
							session = stream;
							stream.on("data", (data) => ws.send(data));
							stream.on("close", () => ws.close());
							ws.on("message", (data) => stream.write(data));
							ws.on("close", () => stream.end());
							resetIdle();
						});
					})
					.on("error", (err) => {
						logger.error(`Web SSH connect failed: ${err.message}`);
						ws.close();
					})
					.connect({
						host: remote.host,
						port: remote.port ?? 22,
						username: remote.username,
						password: process.env.WEB_SSH_PASSWORD,
						privateKey: process.env.WEB_SSH_PRIVATE_KEY,
					});
				return;
			}
			// Local PTY mode (default).
			const shell = pty.spawn("/bin/bash", [], {
				name: "xterm-256color",
				cols: 80,
				rows: 24,
			});
			session = shell;
			shell.onData((data) => ws.send(data));
			shell.onExit(() => ws.close());
			ws.on("message", (data) => shell.write(data));
			ws.on("close", () => shell.kill());
			resetIdle();
		};

		ws.on("message", resetIdle);
		ws.on("close", teardown);
		openSession();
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
