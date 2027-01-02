import { WebSocketServer } from "ws";
import { logger } from "../shared/logger.js";
import { validateCommand, validateStreamEvent } from "./contract.js";

/**
 * Create the engine's WebSocket transport: the adapter that exposes the
 * engine's interface contract to remote frontends (web UI, native desktop
 * app). The server is only started when the `engine` config section enables
 * it; connections are checked against the origin allowlist and authenticated
 * before any command reaches the engine.
 *
 * @param {Object} options - Transport options
 * @param {Object} options.engineConfig - The resolved `engine` config section
 * @param {Object} options.engine - The engine capability object
 * @param {Function} [options.authenticate] - Async (headers) => boolean auth check; defaults to accept-when-no-credentials-required
 * @returns {Object} The transport handle ({ server, start, stop, connections })
 */
export function createEngineTransport({ engineConfig, engine, authenticate }) {
	const { host, port, allowedOrigins, maxSessions, idleTimeoutMs } = engineConfig;
	let connections = 0;
	let server = null;

	/**
	 * Whether a connection's Origin header is in the allowlist.
	 * @param {string|undefined} origin - The request's Origin header
	 * @returns {boolean} True when allowed
	 */
	function originAllowed(origin) {
		if (!origin) return false;
		return allowedOrigins.includes(origin);
	}

	/**
	 * Handle one inbound command frame: validate against the contract, then
	 * route to the engine.
	 * @param {Object} engine - The engine capability object
	 * @param {Object} ws - The WebSocket connection
	 * @param {string} raw - The raw frame payload
	 * @returns {Promise<void>}
	 */
	async function handleCommand(engine, ws, raw) {
		let parsed;
		try {
			parsed = JSON.parse(raw);
		} catch (err) {
			ws.send(JSON.stringify({ type: "error", error: `Invalid JSON: ${err.message}` }));
			return;
		}
		let command;
		try {
			command = validateCommand(parsed);
		} catch (err) {
			ws.send(JSON.stringify({ type: "error", error: `Command rejected: ${err.message}` }));
			return;
		}
		const streamingCallback = (event) => {
			if (ws.readyState !== ws.OPEN) return;
			try {
				const validated = validateStreamEvent(event);
				ws.send(JSON.stringify(validated));
			} catch (err) {
				logger.warn(`[engine-transport] outbound stream event rejected: ${err.message}`, {
					type: event?.type,
				});
			}
		};
		try {
			switch (command.type) {
				case "send": {
					const result = await engine.dispatch(command.message, streamingCallback);
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				case "resume": {
					const result = await engine.resume(
						command.answer,
						streamingCallback,
						undefined,
						command.interruptId,
						command.expectedDecisions ?? false,
					);
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				case "abort": {
					const result = engine.abort();
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				case "switchProvider": {
					const result = await engine.switchProvider(command.provider);
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				case "listSessions": {
					const result = await engine.listSessions();
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				case "getContext": {
					const result = await engine.getContextMessages();
					ws.send(JSON.stringify({ type: "result", result }));
					break;
				}
				default: {
					ws.send(JSON.stringify({ type: "error", error: `Unknown command: ${command.type}` }));
				}
			}
		} catch (err) {
			logger.error(`[engine-transport] command failed: ${err.message}`);
			ws.send(JSON.stringify({ type: "error", error: err.message }));
		}
	}

	/**
	 * Start the WebSocket server.
	 * @returns {Promise<Object>} The running server
	 */
	function start() {
		server = new WebSocketServer({ host, port });
		server.on("connection", async (ws, req) => {
			const origin = req?.headers?.origin;
			if (!originAllowed(origin)) {
				logger.warn(`[engine-transport] refused connection from disallowed origin: ${origin}`);
				ws.close(1008, "Origin not allowed");
				return;
			}
			if (connections >= maxSessions) {
				ws.close(1013, "Session limit reached");
				return;
			}
			if (authenticate) {
				const ok = await authenticate(req?.headers ?? {});
				if (!ok) {
					ws.close(1008, "Unauthorized");
					return;
				}
			}
			connections += 1;
			// A single idle timer per connection, reset on activity. The timer is
			// cleared and re-armed on each message and pong, and cleared on close,
			// so no timers or close listeners accumulate across messages.
			let idleTimer = setTimeout(() => ws.close(1001, "Idle timeout"), idleTimeoutMs);
			const resetIdleTimer = () => {
				clearTimeout(idleTimer);
				idleTimer = setTimeout(() => ws.close(1001, "Idle timeout"), idleTimeoutMs);
			};
			ws.on("pong", resetIdleTimer);
			ws.on("message", (data) => {
				clearTimeout(idleTimer);
				handleCommand(engine, ws, data.toString()).finally(() => {
					// Re-arm the idle timer after each command completes, so a
					// long-running command is not cut off by the idle timeout.
					resetIdleTimer();
				});
			});
			ws.on("close", () => {
				clearTimeout(idleTimer);
				connections -= 1;
				// A dropped connection mid-turn must abort the in-flight turn so
				// the thread stays consistent for reconnection (engine-transport
				// spec "Transport drop" scenario). Abort is scoped to the engine's
				// single active thread and is a no-op when no turn is running.
				engine.abort();
			});
		});
		return new Promise((resolvePromise, rejectPromise) => {
			server.once("listening", () => resolvePromise(server));
			server.once("error", rejectPromise);
		});
	}

	/**
	 * Stop the WebSocket server and close all connections.
	 * @returns {Promise<void>}
	 */
	function stop() {
		return new Promise((resolvePromise) => {
			if (!server) {
				resolvePromise();
				return;
			}
			// server.close() only waits for existing connections to end, so
			// terminate every open socket first — otherwise a test (or client)
			// that never closes its socket hangs shutdown forever.
			for (const client of server.clients) {
				client.terminate();
			}
			server.close(() => resolvePromise());
		});
	}

	return {
		start,
		stop,
		get connections() {
			return connections;
		},
	};
}
