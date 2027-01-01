/**
 * AG-UI Protocol Route Handler
 *
 * Serves the AG-UI event stream over Server-Sent Events (SSE) as a route
 * family on the consolidated woodland-based web server. AG-UI clients connect
 * to `POST /agui` with a JSON body containing the user message, and receive a
 * stream of typed AG-UI events until the run completes.
 *
 * The handler integrates with madz's existing agent infrastructure:
 * - Uses the same LangGraph agent and checkpointer
 * - Maps stream events via `aguiMapper.js`
 * - Supports CORS configuration for cross-origin frontend access
 *
 * @see https://github.com/ag-ui-protocol/ag-ui
 */

import { createAguiMapper } from "./aguiMapper.js";
import { createLangGraphStreamMapper } from "./langGraphStream.js";
import { logger } from "../shared/logger.js";

/**
 * Parse the request body as JSON.
 * @param {import("node:http").IncomingMessage} req - The request.
 * @returns {Promise<Object>} The parsed body.
 */
function parseBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		req.on("data", (chunk) => chunks.push(chunk));
		req.on("end", () => {
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString()));
			} catch (err) {
				reject(new Error(`Invalid JSON body: ${err.message}`));
			}
		});
		req.on("error", reject);
	});
}

/**
 * Set CORS headers on the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {string[]} allowedOrigins - The allowed origins.
 * @param {import("node:http").IncomingMessage} req - The request.
 */
function setCorsHeaders(res, allowedOrigins, req) {
	const origin = req.headers.origin;
	if (origin && allowedOrigins.includes(origin)) {
		res.setHeader("Access-Control-Allow-Origin", origin);
		res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
		res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
		res.setHeader("Access-Control-Max-Age", "86400");
	}
}

/**
 * Write an SSE event to the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {Object} event - The AG-UI event.
 */
function writeSSE(res, event) {
	res.write(`data: ${JSON.stringify(event)}\n\n`);
}

/**
 * Create the AG-UI route handler for the consolidated web server.
 *
 * The handler owns the `/agui` route family: `POST /agui`, `POST /agui/stream`,
 * and `GET /agui/health`, plus CORS preflight for those paths. Requests outside
 * the family return `false` so the server can dispatch to other route families.
 *
 * @param {Object} options
 * @param {Object} [options.config] - The AG-UI config section (`config.webRelay.agui`).
 * @param {Function} options.dispatchProvider - The agent dispatch function.
 * @param {Function} [options.resumeProvider] - The agent resume function.
 * @param {Function} [options.getState] - Function to get current agent state.
 * @returns {(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => Promise<boolean>}
 */
export function createAguiHandler({ config, dispatchProvider, resumeProvider, getState }) {
	const aguiConfig = config || {};
	const allowedOrigins = aguiConfig.allowedOrigins || ["http://localhost:3000"];
	const maxConnections = aguiConfig.maxConnections || 10;
	const streamEnabled = aguiConfig.streamEnabled !== false;
	let activeConnections = 0;

	return async function handleAguiRequest(req, res) {
		const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

		// CORS preflight for the AG-UI family
		if (req.method === "OPTIONS" && url.pathname === "/agui") {
			setCorsHeaders(res, allowedOrigins, req);
			res.writeHead(204);
			res.end();
			return true;
		}

		// Health check
		if (req.method === "GET" && url.pathname === "/agui/health") {
			setCorsHeaders(res, allowedOrigins, req);
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ status: "ok", activeConnections }));
			return true;
		}

		// Main AG-UI endpoint
		if (req.method === "POST" && url.pathname === "/agui") {
			setCorsHeaders(res, allowedOrigins, req);

			// Rate limit
			if (activeConnections >= maxConnections) {
				res.writeHead(429, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Too many active connections" }));
				return true;
			}

			let body;
			try {
				body = await parseBody(req);
			} catch (err) {
				res.writeHead(400, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: err.message }));
				return true;
			}

			// Validate required fields
			if (!body.message && !body.resume) {
				res.writeHead(400, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Missing 'message' or 'resume' field" }));
				return true;
			}

			// Set up SSE response
			res.writeHead(200, {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			});

			activeConnections++;
			const mapper = createAguiMapper({
				threadId: body.threadId,
				runId: body.runId,
			});

			// Emit RUN_STARTED
			const startEvent = mapper.emitRunStarted();
			if (startEvent) writeSSE(res, startEvent);

			// Emit initial state snapshot if available
			if (getState) {
				try {
					const state = await getState();
					if (state) {
						writeSSE(res, mapper.emitStateSnapshot(state));
					}
				} catch {
					// State unavailable — skip snapshot
				}
			}

			try {
				// Dispatch to the agent
				const streamingCallback = (chunk) => {
					const events = mapper.mapEvent(chunk);
					for (const event of events) {
						writeSSE(res, event);
					}
				};

				let response;
				if (body.resume) {
					response = await resumeProvider(body.resume, streamingCallback);
				} else {
					response = await dispatchProvider(body.message, null, streamingCallback);
				}

				// Flush any open messages/tool calls
				const flushEvents = mapper.flush();
				for (const event of flushEvents) {
					writeSSE(res, event);
				}

				// Emit state delta if state changed
				if (getState) {
					try {
						const state = await getState();
						if (state) {
							writeSSE(res, mapper.emitStateDelta(state));
						}
					} catch {
						// State unavailable — skip delta
					}
				}

				// Emit RUN_FINISHED
				writeSSE(
					res,
					mapper.emitRunFinished({
						content: response.content,
						interrupted: response.interrupted,
					}),
				);
			} catch (err) {
				logger.error(`[agui] Run error: ${err.message}`);
				writeSSE(res, mapper.emitRunError(err.message));
			} finally {
				activeConnections--;
				res.end();
			}
			return true;
		}

		// LangGraph-protocol stream channel (useStream clients)
		if (req.method === "POST" && url.pathname === "/agui/stream") {
			if (!streamEnabled) {
				res.writeHead(404, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Not found" }));
				return true;
			}
			setCorsHeaders(res, allowedOrigins, req);

			// Rate limit
			if (activeConnections >= maxConnections) {
				res.writeHead(429, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Too many active connections" }));
				return true;
			}

			let body;
			try {
				body = await parseBody(req);
			} catch (err) {
				res.writeHead(400, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: err.message }));
				return true;
			}

			// Validate required fields
			if (!body.message && !body.resume) {
				res.writeHead(400, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Missing 'message' or 'resume' field" }));
				return true;
			}

			// Set up SSE response
			res.writeHead(200, {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			});

			activeConnections++;
			let closed = false;
			res.on("close", () => {
				closed = true;
			});

			/** Monotonic SSE event id for reconnection/dedupe. */
			let eventId = 0;
			/**
			 * Write a LangGraph stream part as an SSE frame with a monotonic id.
			 * @param {Object} part - The stream part.
			 */
			const writePart = (part) => {
				if (closed) return;
				eventId += 1;
				res.write(`id: ${eventId}\ndata: ${JSON.stringify(part)}\n\n`);
			};

			const mapper = createLangGraphStreamMapper({
				threadId: body.threadId,
				runId: body.runId,
			});

			// Emit metadata first
			const meta = mapper.emitMetadata();
			if (meta) writePart(meta);

			// Emit initial state snapshot if available
			if (getState) {
				try {
					const state = await getState();
					if (state && !closed) {
						writePart(mapper.emitValues(state));
					}
				} catch {
					// State unavailable — skip snapshot
				}
			}

			try {
				// Dispatch to the agent
				const streamingCallback = (chunk) => {
					const parts = mapper.mapEvent(chunk);
					for (const part of parts) {
						writePart(part);
					}
				};

				let response;
				if (body.resume) {
					response = await resumeProvider(body.resume, streamingCallback);
				} else {
					response = await dispatchProvider(body.message, null, streamingCallback);
				}

				// Emit state delta if state changed
				if (getState && !closed) {
					try {
						const state = await getState();
						if (state) {
							writePart(mapper.emitUpdates(state));
						}
					} catch {
						// State unavailable — skip delta
					}
				}

				// Emit terminal end part
				writePart(
					mapper.emitEnd({
						content: response.content,
						interrupted: response.interrupted,
					}),
				);
			} catch (err) {
				logger.error(`[agui] Stream error: ${err.message}`);
				writePart(mapper.emitError(err.message));
			} finally {
				activeConnections--;
				res.end();
			}
			return true;
		}

		// Not an AG-UI route — let the server dispatch elsewhere
		return false;
	};
}
