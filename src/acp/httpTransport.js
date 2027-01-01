import { createAcpHandler } from "./server.js";
import { createAuthMiddleware } from "../agentProtocol/auth.js";
import { buildErrorResponse, AcpMethods, ErrorCodes } from "./protocol.js";
import { logger } from "../shared/logger.js";

// ---------------------------------------------------------------------------
// ACP HTTP Route — registers on the consolidated woodland web server
// ---------------------------------------------------------------------------
// Exposes the ACP JSON-RPC interface as a discrete woodland route on the
// existing woodland-based web server (src/web/sshServer.js), following the
// same pattern as the AG-UI and Agent Protocol route families. No separate
// server, no separate port — one woodland server, one port.
//
// woodland owns routing and CORS; this module owns the ACP JSON-RPC
// semantics and the request body, which woodland does not parse.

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
 * Register the ACP route on a woodland app.
 *
 * One discrete route: `POST /acp`. Call only when `acp.enabled` and
 * `acp.transport === "http"`.
 *
 * One ACP handler is shared across all requests (the initialize gate and
 * concurrency counter live in handler state); only the response sink is
 * per-request.
 *
 * @param {Object} app - The woodland application instance.
 * @param {Object} options
 * @param {Function} options.dispatchMessage - Async handler for agent messages
 * @param {Function} [options.listTools] - Returns available tools
 * @param {Function} [options.listSkills] - Returns available skills
 * @param {Function} [options.executeTool] - Execute a tool by name
 * @param {Object} [options.config] - The `acp` config section (auth, etc.)
 * @returns {void}
 */
export function registerAcpRoutes(app, options) {
	const { config = {} } = options;

	const auth = createAuthMiddleware(config.auth || {});
	if (!auth.configured) {
		logger.warn(
			"[acp] HTTP route family has no auth configured — requests pass through unauthenticated. " +
				"Set acp.auth.apiKey/apiKeys/jwtSecret; the webRelay bind address limits exposure.",
		);
	}

	// One handler shared across requests: the initialize gate and the
	// concurrency counter live in handler state, so a per-request handler would
	// reset `initialized` on every call and reject session/message with
	// "Server not initialized".
	const handler = createAcpHandler({
		...options,
		send: () => {},
	});

	/**
	 * POST /acp — the ACP JSON-RPC endpoint.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 */
	app.post("/acp", async (req, res) => {
		// Read the body BEFORE awaiting auth: woodland's route-middleware chain
		// stalls the request stream if the handler awaits before consuming it
		// (the bodyLimit middleware times out the headers). Buffer the body here.
		const parsed = await readJsonBody(req);

		// Authenticate
		const authResult = await auth.authenticate(req.headers.authorization);
		if (!authResult.ok) {
			res.status(401).json({ error: "Unauthorized" });
			return;
		}

		if (!parsed.ok) {
			res
				.status(400)
				.json(buildErrorResponse(null, ErrorCodes.PARSE_ERROR, parsed.error));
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
		// writableEnded/destroyed guards in writeSseFrame.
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
				res.status(200).json(jsonResponse);
			} else if (isStreaming && !res.writableEnded) {
				// No response was emitted (e.g. rate-limited before dispatch
				// still emits one; this guards the notification-only path).
				res.end();
			}
		} catch (err) {
			logger.error(`[acp] Unhandled error in HTTP route family: ${err.message}`);
			if (!res.writableEnded) {
				res
					.status(500)
					.json(buildErrorResponse(null, ErrorCodes.INTERNAL_ERROR, "Internal server error"));
			}
		}
	});
}
