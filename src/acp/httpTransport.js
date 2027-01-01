import { createServer } from "node:http";
import { woodland } from "woodland";
import { createAcpHandler } from "./server.js";
import { createAuthMiddleware } from "../agentProtocol/auth.js";
import { buildErrorResponse, AcpMethods, ErrorCodes } from "./protocol.js";
import { logger } from "../shared/logger.js";

// ---------------------------------------------------------------------------
// ACP HTTP Transport — woodland-based network binding
// ---------------------------------------------------------------------------
// Exposes the ACP JSON-RPC interface over HTTP so IDEs can reach madz when
// it runs in a container. Built on woodland (the project's secure HTTP
// framework — the single source of HTTP security posture), following the
// src/web/sshServer.js pattern: woodland's built-in body-size limiting,
// CORS/origin validation, and Host header handling apply; auth reuses the
// Agent Protocol middleware (Bearer API key or HS256 JWT). Raw node:http
// is used only to host the woodland request handler, exactly as the
// webRelay does.

const DEFAULT_BODY_LIMIT = 1024 * 1024; // 1 MB, mirrors agentProtocol

/**
 * Read a JSON request body from the request stream.
 *
 * woodland does not parse bodies; the size cap is enforced by woodland's
 * built-in bodyLimit middleware (413), so this reader only collects bytes.
 *
 * @param {import("node:http").IncomingMessage} req - The request.
 * @returns {Promise<{ok: true, body: any}|{ok: false, error: string}>}
 */
function readJsonBody(req) {
	return new Promise((resolve) => {
		const chunks = [];
		// woodland may have already consumed the request stream (req.body is
		// then an empty string), so attach listeners defensively: if the stream
		// has already ended, resolve from whatever was collected (nothing) or
		// from req.body when it holds the raw text.
		const finish = () => {
			const raw =
				Buffer.concat(chunks).toString() || (typeof req.body === "string" ? req.body : "");
			try {
				resolve({ ok: true, body: JSON.parse(raw) });
			} catch (err) {
				resolve({ ok: false, error: `Invalid JSON body: ${err.message}` });
			}
		};
		if (req.readableEnded || req.complete) {
			finish();
			return;
		}
		req.on("data", (chunk) => chunks.push(chunk));
		req.on("end", finish);
		req.on("error", () => {
			resolve({ ok: false, error: "Invalid request body" });
		});
	});
}

/**
 * Write an SSE frame to the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {string} event - The SSE event name.
 * @param {object} data - The JSON-serializable payload.
 */
function writeSseFrame(res, event, data) {
	if (res.writableEnded || res.destroyed) return;
	res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Create the woodland HTTP transport for the ACP server.
 *
 * Builds a woodland app with the configured origin allowlist (deny-all
 * default) and body-size limit, and mounts `POST /acp` behind the Agent
 * Protocol auth middleware. Each request carries one JSON-RPC message;
 * `acp/session/message` requests stream notifications as SSE frames
 * followed by a terminal response frame, while other methods return the
 * JSON-RPC response directly.
 *
 * @param {Object} options
 * @param {Function} options.dispatchMessage - Async handler for agent messages
 * @param {Function} [options.listTools] - Returns available tools
 * @param {Function} [options.listSkills] - Returns available skills
 * @param {Function} [options.executeTool] - Execute a tool by name
 * @param {Object} [options.config] - The `acp` config section
 * @returns {{ app: import("woodland").Woodland, server: import("node:http").Server, start: (port: number, host: string) => Promise<string>, stop: () => Promise<void> }}
 */
export function createAcpHttpTransport(options) {
	const { config = {} } = options;
	const allowedOrigins = config.allowedOrigins ?? [];
	const bodyLimit = config.bodyLimit ?? DEFAULT_BODY_LIMIT;

	const auth = createAuthMiddleware(config.auth || {});
	if (!auth.configured) {
		logger.warn(
			"[acp] HTTP transport has no auth configured — requests pass through unauthenticated. " +
				"Set acp.auth.apiKey/apiKeys/jwtSecret; the default loopback bind limits exposure.",
		);
	}

	const app = woodland({ origins: allowedOrigins, bodyLimit });

	// One handler per transport (not per request): the initialize gate and the
	// concurrency counter live in handler state, so a per-request handler would
	// reset `initialized` on every call and reject session/message with
	// "Server not initialized".
	const handler = createAcpHandler({
		...options,
		send: () => {},
	});

	/**
	 * Woodland route middleware: authenticate the request before dispatch.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @param {Function} next - Continue to the route handler.
	 * @returns {Promise<void>}
	 */
	async function authMiddleware(req, res, next) {
		// Read the body BEFORE awaiting auth: woodland's route-middleware chain
		// stalls the request stream if the handler awaits before consuming it
		// (the bodyLimit middleware times out the headers). Buffer the body here
		// and hand it to the route handler via req.acpBody.
		const parsed = await readJsonBody(req);
		req.acpParsed = parsed;
		const result = await auth.authenticate(req.headers.authorization);
		if (!result.ok) {
			res.error(401, "Unauthorized");
			return;
		}
		req.acpIdentity = result;
		await next();
	}

	/**
	 * The `POST /acp` route handler.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleAcp(req, res) {
		// The body was read in authMiddleware (woodland stalls the stream if the
		// route awaits before consuming it); reuse the parsed result.
		const parsed = req.acpParsed ?? (await readJsonBody(req));
		if (!parsed.ok) {
			res.json(buildErrorResponse(null, ErrorCodes.PARSE_ERROR, parsed.error), 400);
			return;
		}

		// Streaming methods deliver notifications as SSE frames on the same
		// request; everything else gets a plain JSON-RPC response.
		const isStreaming = parsed.body?.method === AcpMethods.SEND_MESSAGE;
		if (isStreaming) {
			res.writeHead(200, {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			});
		}

		// The sink routes notifications to SSE frames and the terminal response
		// to a closing frame; for non-streaming methods the response is collected
		// and sent as JSON. A client disconnect mid-stream is absorbed by the
		// writableEnded/destroyed guards in writeSseFrame. The handler is shared
		// across requests (initialize gate + concurrency state); only the sink
		// is per-request.
		let jsonResponse = null;
		const send = (msg) => {
			if (!isStreaming) {
				jsonResponse = msg;
				return;
			}
			if (msg.method) {
				writeSseFrame(res, "acp/notification", msg);
			} else {
				writeSseFrame(res, "acp/response", msg);
				res.end();
			}
		};

		try {
			await handler.processMessage(parsed.body, send);
			if (!isStreaming && jsonResponse) {
				res.json(jsonResponse);
			} else if (isStreaming && !res.writableEnded) {
				// No response was emitted (e.g. rate-limited before dispatch
				// still emits one; this guards the notification-only path).
				res.end();
			}
		} catch (err) {
			logger.error(`[acp] Unhandled error in HTTP transport: ${err.message}`);
			if (!res.writableEnded) {
				res.json(buildErrorResponse(null, ErrorCodes.INTERNAL_ERROR, "Internal server error"), 500);
			}
		}
	}

	app.post("/acp", authMiddleware, handleAcp);

	const server = createServer(app.route);

	/**
	 * Start listening on the given host and port.
	 * @param {number} port - TCP port.
	 * @param {string} host - Bind address.
	 * @returns {Promise<string>} The bound address as `host:port`.
	 */
	function start(port, host) {
		return new Promise((resolve, reject) => {
			const onError = (err) => reject(err);
			server.once("error", onError);
			server.listen(port, host, () => {
				server.off("error", onError);
				const address = `http://${host}:${port}`;
				resolve(address);
			});
		});
	}

	/**
	 * Stop the server.
	 * @returns {Promise<void>}
	 */
	function stop() {
		return new Promise((resolve) => {
			server.close(() => resolve());
		});
	}

	return { app, server, start, stop };
}
