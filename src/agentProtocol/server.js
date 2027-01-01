import { randomUUID } from "node:crypto";
import { logger } from "../shared/logger.js";
import { createAuthMiddleware, ROLE_WEIGHT } from "./auth.js";
import { createThreadRegistry, createStore } from "./threads.js";
import {
	RunCreateSchema,
	ThreadPatchSchema,
	ThreadStateUpdateSchema,
	StoreItemSchema,
	StoreSearchSchema,
	buildMetadataEvent,
	buildValuesEvent,
	buildMessageEvent,
	buildEndEvent,
	buildErrorEvent,
	formatSSE,
} from "./protocol.js";

// ---------------------------------------------------------------------------
// Agent Protocol Route Handler
// ---------------------------------------------------------------------------
// Self-hosted, LangGraph Platform-compatible route family exposing the madz
// orchestrator over /runs, /threads, /store, and /assistants. Built on
// node:http with zero new runtime dependencies, mirroring the
// src/web/aguiServer.js pattern: manual routing, SSE framing, CORS allowlist,
// and connection caps. Mounted as routes on the consolidated woodland-based
// web server — there is no dedicated port.

const DEFAULT_MAX_BODY_SIZE = 1024 * 1024; // 1 MB
const DEFAULT_MAX_CONCURRENT_RUNS = 10;

/**
 * Parse a JSON request body with a hard size cap enforced during the read.
 * @param {import("node:http").IncomingMessage} req - The request.
 * @param {number} maxBodySize - Maximum accepted body size in bytes.
 * @returns {Promise<{ok: true, body: any}|{ok: false, status: number, error: string}>}
 */
function parseBody(req, maxBodySize) {
	return new Promise((resolve) => {
		const chunks = [];
		let size = 0;
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > maxBodySize) {
				resolve({ ok: false, status: 413, error: "Request body too large" });
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			try {
				resolve({ ok: true, body: JSON.parse(Buffer.concat(chunks).toString() || "{}") });
			} catch (err) {
				resolve({ ok: false, status: 400, error: `Invalid JSON body: ${err.message}` });
			}
		});
		req.on("error", () => {
			resolve({ ok: false, status: 400, error: "Invalid request body" });
		});
	});
}

/**
 * Write a JSON response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {number} status - The HTTP status.
 * @param {object} payload - The JSON body.
 */
function writeJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Content-Length": Buffer.byteLength(body),
	});
	res.end(body);
}

/**
 * Format a Zod validation error into a field-level message.
 * @param {import("zod").ZodError} err - The validation error.
 * @returns {string} The message.
 */
function zodMessage(err) {
	const issue = err.issues?.[0];
	if (!issue) return "Invalid request body";
	const path = issue.path.length ? issue.path.join(".") : "body";
	return `${path}: ${issue.message}`;
}

/**
 * Create the Agent Protocol route handler for the consolidated web server.
 *
 * The handler owns the Agent Protocol route family: `/runs/wait`,
 * `/runs/stream`, `/runs/:id/status`, `/threads`, `/threads/:id(/state)`,
 * `/store/items`, `/store/items/search`, `/assistants`, `/ok`, and CORS
 * preflight for those paths. Requests outside the family return `false` so
 * the server can dispatch to other route families.
 *
 * @param {Object} options
 * @param {Object} [options.config] - The `webRelay.agentProtocol` config section.
 * @param {Function} options.dispatchProvider - The agent dispatch function
 *   (`(message, provider, streamingCallback, signal) => Promise<{content, interrupted}>`).
 * @param {Object} [options.threadStore] - Optional `{ registry, store, checkpointer }`
 *   overrides (used by tests). Defaults to fresh in-memory instances.
 * @returns {(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => Promise<boolean>}
 */
export function createAgentProtocolHandler({
	config = {},
	dispatchProvider,
	threadStore = {},
	runManager = null,
}) {
	const allowedOrigins = config.allowedOrigins || ["http://localhost:3000"];
	const maxBodySize = config.maxBodySize || DEFAULT_MAX_BODY_SIZE;
	const maxConcurrentRuns = config.maxConcurrentRuns || DEFAULT_MAX_CONCURRENT_RUNS;

	const auth = createAuthMiddleware(config.auth || {});
	if (!auth.configured) {
		logger.warn(
			"[agentProtocol] No authentication configured (MADZ_AGENT_PROTOCOL_API_KEY / " +
				"MADZ_AGENT_PROTOCOL_JWT_SECRET). The server relies on its bind address for isolation.",
		);
	}

	const registry = threadStore.registry || createThreadRegistry();
	const store = threadStore.store || createStore();
	const checkpointer = threadStore.checkpointer ?? null;

	let activeRuns = 0;
	/** @type {Set<string>} Thread ids with a run in flight. */
	const runningThreads = new Set();

	/** Apply CORS headers for allowlisted origins. */
	function setCorsHeaders(res, req) {
		const origin = req.headers.origin;
		if (origin && allowedOrigins.includes(origin)) {
			res.setHeader("Access-Control-Allow-Origin", origin);
			res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
			res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
			res.setHeader("Access-Control-Max-Age", "86400");
		}
	}

	/**
	 * Resolve the thread for a run request, creating one when absent or owned
	 * by another user. A foreign thread id never resolves to the foreign thread.
	 * @param {string|undefined} threadId - Requested thread id.
	 * @param {string|null} userId - The authenticated user id.
	 * @returns {object} The thread.
	 */
	function resolveThread(threadId, userId) {
		if (threadId) {
			const thread = registry.get(threadId);
			if (thread && ownsThread(thread, userId)) return thread;
		}
		return registry.create({}, userId);
	}

	/**
	 * Check whether a thread belongs to the caller. Unowned threads (created in
	 * unconfigured-auth mode) are accessible to everyone, preserving
	 * single-user behavior.
	 * @param {object} thread - The thread record.
	 * @param {string|null} userId - The authenticated user id.
	 * @returns {boolean} True when the caller may access the thread.
	 */
	function ownsThread(thread, userId) {
		if (thread.owner === null || thread.owner === undefined) return true;
		return thread.owner === userId;
	}

	/**
	 * Check whether an identity holds at least the required role.
	 * @param {{role: string|null}} identity - The authenticated identity.
	 * @param {string} minRole - The minimum required role.
	 * @returns {boolean} True when the role requirement is satisfied.
	 */
	function hasRole(identity, minRole) {
		const weight = ROLE_WEIGHT[identity.role] ?? -1;
		return weight >= ROLE_WEIGHT[minRole];
	}

	/**
	 * Scope a client-supplied store namespace under the caller's user id.
	 * @param {string[]} namespace - The client-supplied namespace.
	 * @param {string|null} userId - The authenticated user id.
	 * @returns {string[]} The scoped namespace.
	 */
	function scopeNamespace(namespace, userId) {
		if (userId === null || userId === undefined) return namespace;
		return ["users", userId, ...namespace];
	}

	/**
	 * Extract the last user message content from a run input.
	 * @param {object} input - The validated run input.
	 * @returns {string} The message content.
	 */
	function lastUserMessage(input) {
		const messages = input.messages || [];
		for (let i = messages.length - 1; i >= 0; i--) {
			if (messages[i].role === "user") return messages[i].content;
		}
		return messages[messages.length - 1]?.content || "";
	}

	/**
	 * Read the latest checkpoint values for a thread via the checkpointer.
	 * @param {object} thread - The thread.
	 * @returns {Promise<object>} The state values.
	 */
	async function readState(thread) {
		if (!checkpointer) {
			const err = new Error("No checkpointer configured");
			err.statusCode = 503;
			throw err;
		}
		const config = { configurable: { thread_id: thread.thread_id } };
		const tuple = await checkpointer.getTuple(config);
		return tuple?.checkpoint?.channel_values ?? {};
	}

	/** Handle `POST /runs/wait`. */
	async function handleRunWait(req, res, body, identity) {
		const parsed = RunCreateSchema.safeParse(body);
		if (!parsed.success) {
			writeJson(res, 400, { detail: zodMessage(parsed.error) });
			return;
		}
		if (activeRuns >= maxConcurrentRuns) {
			writeJson(res, 429, { detail: "Too many concurrent runs" });
			return;
		}

		const thread = resolveThread(parsed.data.thread_id, identity.userId);
		if (runningThreads.has(thread.thread_id)) {
			writeJson(res, 409, { detail: "A run is already active on this thread" });
			return;
		}

		const runId = randomUUID();
		runningThreads.add(thread.thread_id);
		activeRuns++;
		try {
			const result = await dispatchProvider(lastUserMessage(parsed.data.input), null, null);
			writeJson(res, 200, {
				run_id: runId,
				thread_id: thread.thread_id,
				status: "success",
				values: { messages: [{ role: "assistant", content: result?.content || "" }] },
			});
		} catch (err) {
			logger.error(`[agentProtocol] Run error: ${err.message}`);
			writeJson(res, 500, { detail: "Run failed" });
		} finally {
			activeRuns--;
			runningThreads.delete(thread.thread_id);
		}
	}

	/** Handle `POST /runs/stream` with an SSE response. */
	async function handleRunStream(req, res, body, identity) {
		const parsed = RunCreateSchema.safeParse(body);
		if (!parsed.success) {
			writeJson(res, 400, { detail: zodMessage(parsed.error) });
			return;
		}
		if (activeRuns >= maxConcurrentRuns) {
			writeJson(res, 429, { detail: "Too many concurrent runs" });
			return;
		}

		const thread = resolveThread(parsed.data.thread_id, identity.userId);
		if (runningThreads.has(thread.thread_id)) {
			writeJson(res, 409, { detail: "A run is already active on this thread" });
			return;
		}

		const runId = randomUUID();
		res.writeHead(200, {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache",
			Connection: "keep-alive",
		});

		runningThreads.add(thread.thread_id);
		activeRuns++;
		let streamClosed = false;
		// Client disconnects must not leak the counters.
		res.on("close", () => {
			streamClosed = true;
		});

		try {
			res.write(formatSSE(buildMetadataEvent(runId, thread.thread_id)));
			const result = await dispatchProvider(lastUserMessage(parsed.data.input), null, (chunk) => {
				if (!streamClosed && chunk.type === "message" && chunk.text) {
					res.write(formatSSE(buildMessageEvent(chunk.text)));
				}
			});
			if (!streamClosed) {
				const values = { messages: [{ role: "assistant", content: result?.content || "" }] };
				res.write(formatSSE(buildValuesEvent(values)));
				res.write(formatSSE(buildEndEvent(values)));
			}
		} catch (err) {
			logger.error(`[agentProtocol] Stream error: ${err.message}`);
			if (!streamClosed) {
				res.write(formatSSE(buildErrorEvent(err.message)));
			}
		} finally {
			activeRuns--;
			runningThreads.delete(thread.thread_id);
			res.end();
		}
	}

	/** Handle `/threads` and `/threads/{id}` routes. */
	async function handleThreads(req, res, pathname, body, identity) {
		// POST /threads — create
		if (req.method === "POST" && pathname === "/threads") {
			if (!hasRole(identity, "member")) {
				writeJson(res, 403, { detail: "Forbidden" });
				return;
			}
			writeJson(res, 200, registry.create({}, identity.userId));
			return;
		}

		const match = pathname.match(/^\/threads\/([^/]+)(\/state)?$/);
		if (!match) {
			writeJson(res, 404, { detail: "Not found" });
			return;
		}
		const threadId = decodeURIComponent(match[1]);
		const isState = Boolean(match[2]);
		const thread = registry.get(threadId);
		// Ownership is checked before role denial so 403s never confirm existence.
		if (!thread || !ownsThread(thread, identity.userId)) {
			writeJson(res, 404, { detail: "Thread not found" });
			return;
		}

		if (isState) {
			if (req.method === "GET") {
				try {
					const values = await readState(thread);
					writeJson(res, 200, {
						values,
						checkpoint_id: null,
						created_at: thread.updated_at,
						metadata: {},
					});
				} catch (err) {
					writeJson(res, err.statusCode || 500, {
						detail: err.statusCode ? err.message : "State read failed",
					});
				}
				return;
			}
			if (req.method === "POST") {
				const parsed = ThreadStateUpdateSchema.safeParse(body);
				if (!parsed.success) {
					writeJson(res, 400, { detail: zodMessage(parsed.error) });
					return;
				}
				if (!checkpointer) {
					writeJson(res, 503, { detail: "No checkpointer configured" });
					return;
				}
				// Apply the update as a checkpoint write on the thread.
				await checkpointer.putWrites(
					{ configurable: { thread_id: thread.thread_id } },
					"",
					"__agent_protocol__",
					{ values: parsed.data.values },
				);
				writeJson(res, 200, { status: "success" });
				return;
			}
		}

		if (req.method === "GET") {
			writeJson(res, 200, thread);
			return;
		}
		if (req.method === "PATCH") {
			if (!hasRole(identity, "member")) {
				writeJson(res, 403, { detail: "Forbidden" });
				return;
			}
			const parsed = ThreadPatchSchema.safeParse(body);
			if (!parsed.success) {
				writeJson(res, 400, { detail: zodMessage(parsed.error) });
				return;
			}
			writeJson(res, 200, registry.patch(threadId, parsed.data));
			return;
		}
		if (req.method === "DELETE") {
			if (!hasRole(identity, "admin")) {
				writeJson(res, 403, { detail: "Forbidden" });
				return;
			}
			registry.remove(threadId);
			writeJson(res, 200, { status: "deleted" });
			return;
		}
		writeJson(res, 405, { detail: "Method not allowed" });
	}

	/** Handle `/store/items` and `/store/items/search`. */
	async function handleStore(req, res, pathname, body, identity) {
		if (req.method === "POST" && pathname === "/store/items") {
			if (!hasRole(identity, "member")) {
				writeJson(res, 403, { detail: "Forbidden" });
				return;
			}
			const parsed = StoreItemSchema.safeParse(body);
			if (!parsed.success) {
				writeJson(res, 400, { detail: zodMessage(parsed.error) });
				return;
			}
			writeJson(
				res,
				200,
				store.put(
					scopeNamespace(parsed.data.namespace, identity.userId),
					parsed.data.key,
					parsed.data.value,
				),
			);
			return;
		}
		if (req.method === "POST" && pathname === "/store/items/search") {
			const parsed = StoreSearchSchema.safeParse(body);
			if (!parsed.success) {
				writeJson(res, 400, { detail: zodMessage(parsed.error) });
				return;
			}
			writeJson(
				res,
				200,
				store.search(scopeNamespace(parsed.data.namespace, identity.userId), {
					limit: parsed.data.limit,
					offset: parsed.data.offset,
				}),
			);
			return;
		}
		writeJson(res, 404, { detail: "Not found" });
	}

	return async function handleAgentProtocolRequest(req, res) {
		const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
		const pathname = url.pathname;

		// Route-family membership: only Agent Protocol paths are handled.
		const isAgentProtocolPath =
			pathname === "/ok" ||
			pathname === "/assistants" ||
			pathname === "/threads" ||
			pathname.startsWith("/threads/") ||
			pathname === "/store/items" ||
			pathname === "/store/items/search" ||
			pathname === "/runs/wait" ||
			pathname === "/runs/stream" ||
			/^\/runs\/([^/]+)\/status$/.test(pathname) ||
			(req.method === "OPTIONS" &&
				["/ok", "/assistants", "/threads", "/store/items", "/store/items/search"].includes(
					pathname,
				));
		if (!isAgentProtocolPath) return false;

		setCorsHeaders(res, req);

		// CORS preflight
		if (req.method === "OPTIONS") {
			res.writeHead(204);
			res.end();
			return true;
		}

		// Liveness — unauthenticated
		if (req.method === "GET" && pathname === "/ok") {
			writeJson(res, 200, { status: "ok", activeRuns });
			return true;
		}

		// Authentication on everything else
		const authResult = await auth.authenticate(req.headers.authorization);
		if (!authResult.ok) {
			writeJson(res, 401, { detail: "Unauthorized" });
			return true;
		}
		const identity = { userId: authResult.userId, role: authResult.role };

		// Viewers may only read: deny every state-changing method up front.
		if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method) && !hasRole(identity, "member")) {
			writeJson(res, 403, { detail: "Forbidden" });
			return true;
		}

		// JSON content-type enforcement for all state-changing methods
		if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
			const contentType = req.headers["content-type"] || "";
			if (!contentType.includes("application/json")) {
				writeJson(res, 415, { detail: "Content-Type must be application/json" });
				return true;
			}
		}

		try {
			if (pathname === "/runs/wait" && req.method === "POST") {
				const parsed = await parseBody(req, maxBodySize);
				if (!parsed.ok) {
					writeJson(res, parsed.status, { detail: parsed.error });
					return true;
				}
				await handleRunWait(req, res, parsed.body, identity);
				return true;
			}
			if (pathname === "/runs/stream" && req.method === "POST") {
				const parsed = await parseBody(req, maxBodySize);
				if (!parsed.ok) {
					writeJson(res, parsed.status, { detail: parsed.error });
					return true;
				}
				await handleRunStream(req, res, parsed.body, identity);
				return true;
			}
			if (pathname === "/assistants" && req.method === "GET") {
				writeJson(res, 200, [
					{
						assistant_id: "agent",
						assistant_name: "madz",
						metadata: {},
						graph_id: "agent",
						config: {},
					},
				]);
				return true;
			}
			if (pathname === "/threads" || pathname.startsWith("/threads/")) {
				let body = {};
				if (["POST", "PATCH"].includes(req.method)) {
					const parsed = await parseBody(req, maxBodySize);
					if (!parsed.ok) {
						writeJson(res, parsed.status, { detail: parsed.error });
						return true;
					}
					body = parsed.body;
				}
				await handleThreads(req, res, pathname, body, identity);
				return true;
			}
			if (pathname === "/store/items" || pathname === "/store/items/search") {
				const parsed = await parseBody(req, maxBodySize);
				if (!parsed.ok) {
					writeJson(res, parsed.status, { detail: parsed.error });
					return true;
				}
				await handleStore(req, res, pathname, parsed.body, identity);
				return true;
			}
			// GET /runs/:id/status — poll run state without streaming
			const runStatusMatch = pathname.match(/^\/runs\/([^/]+)\/status$/);
			if (runStatusMatch && req.method === "GET") {
				const runId = runStatusMatch[1];
				const runState = runManager?.getRun(runId);
				if (!runState) {
					writeJson(res, 404, { detail: "Run not found" });
					return true;
				}
				writeJson(res, 200, {
					runId: runState.runId,
					status: runState.status,
					threadId: runState.threadId,
					createdAt: runState.createdAt,
					updatedAt: runState.updatedAt,
					eventCount: runState.buffer.getEventCount(),
					lastSeq: runState.buffer.getLatestSeq(),
				});
				return true;
			}
			writeJson(res, 404, { detail: "Not found" });
			return true;
		} catch (err) {
			logger.error(`[agentProtocol] Unhandled error: ${err.message}`);
			writeJson(res, 500, { detail: "Internal server error" });
			return true;
		}
	};
}
