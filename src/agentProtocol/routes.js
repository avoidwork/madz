/**
 * Agent Protocol Routes
 *
 * Discrete woodland route handlers for the Agent Protocol route family —
 * `/ok`, `/assistants`, `/threads`, `/threads/:threadId`,
 * `/threads/:threadId/state`, `/store/items`, `/store/items/search`,
 * `/runs/wait`, `/runs/stream`, and `/runs/:runId/status`.
 *
 * These are plain handler functions — they are registered on the woodland app
 * by the caller (index.js), not by a register-everything factory. State that
 * must be shared across the family's handlers (the thread registry, the store,
 * the run counters) lives in `createAgentProtocolContext`, which the caller
 * builds once.
 *
 * CORS is not handled here: woodland owns the Origin allowlist
 * (`woodland({ origins })`), the Access-Control-* headers, and the preflight
 * reply. These handlers only produce the response body.
 *
 * @see {@link src/agentProtocol/protocol.js}
 */

import { randomUUID } from "node:crypto";
import { json as jsonBody } from "body-parser";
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

const DEFAULT_MAX_BODY_SIZE = 1024 * 1024; // 1 MB
const DEFAULT_MAX_CONCURRENT_RUNS = 10;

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
 * Build the Agent Protocol route handlers.
 *
 * The returned functions are registered individually on the woodland app by
 * the caller. `parseBody` is body-parser's json middleware: it buffers the
 * stream, enforces the size cap, rejects non-JSON content types with 415,
 * parses, and assigns `req.body` before calling `next()`, so every handler
 * reads `req.body` synchronously.
 *
 * @param {Object} options
 * @param {Object} [options.config] - The `webRelay.agentProtocol` config section.
 * @param {Function} options.dispatchProvider - The agent dispatch function
 *   (`(message, provider, streamingCallback, signal) => Promise<{content, interrupted}>`).
 * @param {Object} [options.threadStore] - Optional `{ registry, store, checkpointer }`
 *   overrides (used by tests). Defaults to fresh in-memory instances.
 * @param {Object} [options.runManager] - Optional run-state manager backing
 *   `GET /runs/:runId/status`.
 * @returns {{parseBody: Function, handleOk: Function, handleAssistants: Function, handleCreateThread: Function, handleGetThread: Function, handlePatchThread: Function, handleDeleteThread: Function, handleGetState: Function, handlePutState: Function, handlePutItem: Function, handleSearchItems: Function, handleRunWait: Function, handleRunStream: Function, handleRunStatus: Function}}
 */
export function createAgentProtocolContext({
	config = {},
	dispatchProvider,
	threadStore = {},
	runManager = null,
}) {
	const maxBodySize = config.maxBodySize || DEFAULT_MAX_BODY_SIZE;
	const maxConcurrentRuns = config.maxConcurrentRuns || DEFAULT_MAX_CONCURRENT_RUNS;

	const auth = createAuthMiddleware(config.auth || {});
	if (!auth.configured) {
		logger.warn(
			"[agentProtocol] No authentication configured (webRelay.agentProtocol.auth). " +
				"The server relies on its bind address for isolation.",
		);
	}

	const registry = threadStore.registry || createThreadRegistry();
	const store = threadStore.store || createStore();
	const checkpointer = threadStore.checkpointer ?? null;

	let activeRuns = 0;
	/** @type {Set<string>} Thread ids with a run in flight. */
	const runningThreads = new Set();

	// body-parser: buffers the stream, enforces the size cap, rejects non-JSON
	// content types with 415, parses, and assigns req.body before next().
	const parseBody = jsonBody({ limit: maxBodySize, type: "application/json" });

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

	/**
	 * Authenticate a request and enforce the write-role and content-type gates.
	 *
	 * Viewers may only read: every state-changing method is denied up front.
	 * State-changing methods must also send `application/json`.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<{ok: true, identity: object}|{ok: false}>} The identity,
	 *   or false when the request was already answered.
	 */
	async function authenticate(req, res) {
		const authResult = await auth.authenticate(req.headers.authorization);
		if (!authResult.ok) {
			res.status(401).json({ detail: "Unauthorized" });
			return { ok: false };
		}
		const identity = { userId: authResult.userId, role: authResult.role };

		const isWrite = !["GET", "HEAD"].includes(req.method);
		if (isWrite && !hasRole(identity, "member")) {
			res.status(403).json({ detail: "Forbidden" });
			return { ok: false };
		}
		if (isWrite) {
			const contentType = req.headers["content-type"] || "";
			if (!contentType.includes("application/json")) {
				res.status(415).json({ detail: "Content-Type must be application/json" });
				return { ok: false };
			}
		}
		return { ok: true, identity };
	}

	/**
	 * Look up an owned thread by id, replying 404 when absent or foreign.
	 *
	 * Ownership is checked before any role denial so 404s never confirm
	 * existence to a non-owner.
	 * @param {string} rawThreadId - The raw (URL-encoded) thread id.
	 * @param {object} identity - The authenticated identity.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {object|null} The thread, or null when already answered.
	 */
	function requireThread(rawThreadId, identity, res) {
		const threadId = decodeURIComponent(rawThreadId);
		const thread = registry.get(threadId);
		if (!thread || !ownsThread(thread, identity.userId)) {
			res.status(404).json({ detail: "Thread not found" });
			return null;
		}
		return thread;
	}

	/**
	 * Guard a run against the concurrency cap and a second run on the same thread.
	 * @param {object} thread - The resolved thread.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {boolean} True when the run may proceed.
	 */
	function claimThread(thread, res) {
		if (activeRuns >= maxConcurrentRuns) {
			res.status(429).json({ detail: "Too many concurrent runs" });
			return false;
		}
		if (runningThreads.has(thread.thread_id)) {
			res.status(409).json({ detail: "A run is already active on this thread" });
			return false;
		}
		return true;
	}

	/**
	 * GET /ok — liveness, unauthenticated.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {void}
	 */
	function handleOk(req, res) {
		res.status(200).json({ status: "ok", activeRuns });
	}

	/**
	 * GET /assistants — the assistant catalogue.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleAssistants(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		res.status(200).json([
			{
				assistant_id: "agent",
				assistant_name: "madz",
				metadata: {},
				graph_id: "agent",
				config: {},
			},
		]);
	}

	/**
	 * POST /threads — create a thread.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleCreateThread(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		if (!hasRole(authed.identity, "member")) {
			res.status(403).json({ detail: "Forbidden" });
			return;
		}
		res.status(200).json(registry.create({}, authed.identity.userId));
	}

	/**
	 * GET /threads/:threadId — read a thread.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleGetThread(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		const thread = requireThread(req.params.threadId, authed.identity, res);
		if (!thread) return;
		res.status(200).json(thread);
	}

	/**
	 * PATCH /threads/:threadId — patch a thread.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handlePatchThread(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		if (!hasRole(authed.identity, "member")) {
			res.status(403).json({ detail: "Forbidden" });
			return;
		}
		const thread = requireThread(req.params.threadId, authed.identity, res);
		if (!thread) return;
		const parsed = ThreadPatchSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		res.status(200).json(registry.patch(thread.thread_id, parsed.data));
	}

	/**
	 * DELETE /threads/:threadId — delete a thread (admin only).
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleDeleteThread(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		if (!hasRole(authed.identity, "admin")) {
			res.status(403).json({ detail: "Forbidden" });
			return;
		}
		const thread = requireThread(req.params.threadId, authed.identity, res);
		if (!thread) return;
		registry.remove(thread.thread_id);
		res.status(200).json({ status: "deleted" });
	}

	/**
	 * GET /threads/:threadId/state — read the thread's latest state.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleGetState(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		const thread = requireThread(req.params.threadId, authed.identity, res);
		if (!thread) return;
		try {
			const values = await readState(thread);
			res.status(200).json({
				values,
				checkpoint_id: null,
				created_at: thread.updated_at,
				metadata: {},
			});
		} catch (err) {
			res.status(err.statusCode || 500).json({
				detail: err.statusCode ? err.message : "State read failed",
			});
		}
	}

	/**
	 * POST /threads/:threadId/state — write state as a checkpoint.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handlePutState(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		const thread = requireThread(req.params.threadId, authed.identity, res);
		if (!thread) return;
		const parsed = ThreadStateUpdateSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		if (!checkpointer) {
			res.status(503).json({ detail: "No checkpointer configured" });
			return;
		}
		// Apply the update as a checkpoint write on the thread.
		await checkpointer.putWrites(
			{ configurable: { thread_id: thread.thread_id } },
			"",
			"__agent_protocol__",
			{ values: parsed.data.values },
		);
		res.status(200).json({ status: "success" });
	}

	/**
	 * POST /store/items — upsert a store item.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handlePutItem(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		if (!hasRole(authed.identity, "member")) {
			res.status(403).json({ detail: "Forbidden" });
			return;
		}
		const parsed = StoreItemSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		res
			.status(200)
			.json(
				store.put(
					scopeNamespace(parsed.data.namespace, authed.identity.userId),
					parsed.data.key,
					parsed.data.value,
				),
			);
	}

	/**
	 * POST /store/items/search — search store items.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleSearchItems(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		const parsed = StoreSearchSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		res.status(200).json(
			store.search(scopeNamespace(parsed.data.namespace, authed.identity.userId), {
				limit: parsed.data.limit,
				offset: parsed.data.offset,
			}),
		);
	}

	/**
	 * POST /runs/wait — blocking run.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleRunWait(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;

		const parsed = RunCreateSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		const thread = resolveThread(parsed.data.thread_id, authed.identity.userId);
		if (!claimThread(thread, res)) return;

		const runId = randomUUID();
		runningThreads.add(thread.thread_id);
		activeRuns++;
		try {
			const result = await dispatchProvider(lastUserMessage(parsed.data.input), null, null);
			res.status(200).json({
				run_id: runId,
				thread_id: thread.thread_id,
				status: "success",
				values: { messages: [{ role: "assistant", content: result?.content || "" }] },
			});
		} catch (err) {
			logger.error(`[agentProtocol] Run error: ${err.message}`);
			res.status(500).json({ detail: "Run failed" });
		} finally {
			activeRuns--;
			runningThreads.delete(thread.thread_id);
		}
	}

	/**
	 * POST /runs/stream — SSE run.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleRunStream(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;

		const parsed = RunCreateSchema.safeParse(req.body);
		if (!parsed.success) {
			res.status(400).json({ detail: zodMessage(parsed.error) });
			return;
		}
		const thread = resolveThread(parsed.data.thread_id, authed.identity.userId);
		if (!claimThread(thread, res)) return;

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

	/**
	 * GET /runs/:runId/status — poll run state without streaming.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleRunStatus(req, res) {
		const authed = await authenticate(req, res);
		if (!authed.ok) return;
		const runState = runManager?.getRun(req.params.runId);
		if (!runState) {
			res.status(404).json({ detail: "Run not found" });
			return;
		}
		res.status(200).json({
			runId: runState.runId,
			status: runState.status,
			threadId: runState.threadId,
			createdAt: runState.createdAt,
			updatedAt: runState.updatedAt,
			eventCount: runState.buffer.getEventCount(),
			lastSeq: runState.buffer.getLatestSeq(),
		});
	}

	return {
		parseBody,
		handleOk,
		handleAssistants,
		handleCreateThread,
		handleGetThread,
		handlePatchThread,
		handleDeleteThread,
		handleGetState,
		handlePutState,
		handlePutItem,
		handleSearchItems,
		handleRunWait,
		handleRunStream,
		handleRunStatus,
	};
}
