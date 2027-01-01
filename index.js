#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HumanMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import React from "react";
import yargs from "yargs";
import { loadConfig, setAppPath, setConfigValue } from "./src/config/loader.js";
import {
	createSession,
	ensureSessionsDir,
	handleShutdown,
	registerShutdownHandler,
	SessionStateManager,
	saveSession,
} from "./src/session/index.js";
import { getEffectiveMessages } from "./src/agent/effectiveMessages.js";
import { resumeSession } from "./src/session/resume.js";
import { logger, flush as flushLogger } from "./src/shared/logger.js";
import { consumeStream } from "./src/stream/consume.js";
import { captureTurnBaseline, restoreTurnBaseline } from "./src/stream/turnBaseline.js";
import {
	createSegmentLoopDetector,
	destroyPool as destroyLoopPool,
} from "./src/stream/loopDetector.js";
import { context, trace, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import {
	DEFAULT_INCLUDE,
	DEFAULT_EXCLUDE,
	getDefaultMaxFileSize,
} from "./src/vector/fileFilters.js";

// ---------------------------------------------------------------------------
// CLI arguments
// ---------------------------------------------------------------------------

/**
 * Parse CLI arguments. Positional words are joined into the message, so both
 * `madz "hello there"` and `madz hello there` work.
 * @param {string[]} argv - Arguments (without node and script path)
 * @returns {{mode: string|undefined, session: string|undefined, indexCode: boolean, message: string|undefined}}
 */
function parseArgs(argv) {
	const parsed = yargs(argv)
		.option("mode", {
			alias: "m",
			type: "string",
			description: "CLI mode: 'chat', 'interactive', 'acp', 'agui', or 'serve'",
		})
		.option("session", {
			type: "string",
			description: "Session ID to restore",
		})
		.option("index-code", {
			type: "boolean",
			description: "Index project source code for vector search",
		})
		.option("message", {
			type: "string",
			description: "Message to process",
		})
		.usage("$0 [message..]")
		.parseSync();

	const message = parsed.message || parsed._.map(String).join(" ").trim();
	return {
		mode: parsed.mode,
		session: parsed.session,
		indexCode: Boolean(parsed.indexCode),
		message: message || undefined,
	};
}

/**
 * Whether this file is the process entry point. Resolves symlinks so that
 * npm bin links and relative invocations are detected correctly.
 * @returns {boolean}
 */
function isMainModule() {
	if (!process.argv[1]) return false;
	try {
		return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
	} catch {
		return process.argv[1] === fileURLToPath(import.meta.url);
	}
}

/**
 * Resolve the current thread at call time: `/new` replaces the session ID, so
 * this must not be captured once at bootstrap.
 * @returns {Object} LangGraph runnable config
 */
const currentSessionConfig = () => ({
	configurable: { thread_id: sessionState.getSessionId() },
});

/**
 * Build the per-run runtime context passed in the agent stream options
 * (issue #2849). Only non-sensitive metadata belongs here — never secrets.
 * Fields with no available value are omitted; the contextSchema defines them
 * as optional. `userId` and `featureFlags` have no producer yet and are
 * defined by the schema for future use.
 * @returns {Object} Context object validated by the agent's contextSchema
 */
function buildRunContext() {
	const context = {};
	const sessionId = sessionState?.getSessionId?.();
	if (sessionId) context.sessionId = sessionId;
	if (providerConfig?.model) context.model = providerConfig.model;
	context.cwd = process.cwd();
	return context;
}

// ---------------------------------------------------------------------------
// Module state (populated by bootstrap(); exported as live bindings)
// ---------------------------------------------------------------------------

let config;
let sessionState;
let registry;
let tracer = null;
// The no-op tracer. `getTracer()` is only meaningful after the SDK starts;
// before that (or when telemetry is disabled) spans must be inert rather than
// throw on a null tracer.
let noopTracer = null;
let scheduleManager;
let loadContext;
let readMemoryFile;

let agent;
let model;
let systemPrompt;
let mcpAdapters;
let contextLength;
let checkpointer;
let providerName;
let providerConfig = {};
let showToolResults;
let onboardingInstance = null;
let gcManager = null;
let gcTrace = null;
let shutdownFn = null;
let slackListener = null;
let compactContext;
let getContextMessages;
let resetThreadState;
// Message state captured at the start of the current turn, so an interrupt can
// restore to it and drop only the aborted turn's messages (not the whole thread).
let turnBaselineMessages = [];

let bootstrapPromise = null;

/**
 * Resolve the tracer used to open harness spans. Falls back to the no-op
 * tracer so a span opened before the SDK starts (or with telemetry disabled)
 * is inert instead of throwing on a null tracer.
 * @returns {import("@opentelemetry/api").Tracer} The tracer
 */
function getSpanTracer() {
	if (tracer) return tracer;
	noopTracer ??= trace.getTracer("madz-harness");
	return noopTracer;
}

/**
 * Run `fn` inside a root span opened in the ambient context.
 *
 * Starts a span via `getSpanTracer()`, runs `fn` inside
 * `context.with(trace.setSpan(context.active(), span), fn)`, records
 * exceptions, sets status, and ends the span in `finally`. When telemetry is
 * disabled the no-op tracer keeps the span inert rather than throwing.
 * @param {string} name - Span name
 * @param {object} [attributes] - Span attributes
 * @param {Function} fn - Work to run inside the span
 * @param {import("@opentelemetry/api").Tracer} [tracer] - Optional tracer override (for tests)
 * @returns {Promise<*>} The result of `fn`
 */
export async function withRootSpan(name, attributes, fn, tracer = getSpanTracer()) {
	const span = tracer.startSpan(name, {
		kind: SpanKind.INTERNAL,
		...(attributes ? { attributes } : {}),
	});
	return context.with(trace.setSpan(context.active(), span), async () => {
		try {
			const result = await fn();
			span.setStatus({ code: SpanStatusCode.OK });
			return result;
		} catch (err) {
			span.recordException(err);
			span.setStatus({ code: SpanStatusCode.ERROR });
			throw err;
		} finally {
			span.end();
		}
	});
}

/** Resolve a (possibly relative) config path against the configured cwd. */
function fromCwd(path) {
	return resolve(config?.cwd || process.cwd(), path);
}

/** The session-storage directory, used consistently everywhere. */
function sessionsPath() {
	return config.memory?.sessionsDir || "memory/sessions/";
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

/**
 * Initialize all subsystems. Idempotent: repeated calls share one run.
 * Nothing in this module runs at import time except definitions.
 * @returns {Promise<void>}
 */
export function bootstrap() {
	if (!bootstrapPromise) {
		bootstrapPromise = doBootstrap();
	}
	return bootstrapPromise;
}

/**
 * Initialize telemetry gracefully. Dynamically imports the telemetry provider,
 * initializes it, and captures the tracer and shutdown function into the
 * module-level bindings. On failure it logs a warning and does not throw, so
 * telemetry degrades gracefully.
 * @returns {Promise<void>}
 */
async function initTelemetryGraceful() {
	try {
		const { initTelemetry, getTracer, shutdownTelemetry } =
			await import("./src/telemetry/provider.js");
		await initTelemetry(config.telemetry);
		tracer = getTracer();
		shutdownFn = shutdownTelemetry;
	} catch (err) {
		logger.warn(`[telemetry] Failed to initialize: ${err.message}`);
	}
}

async function doBootstrap() {
	config = loadConfig();

	// Pin the immutable application root ONCE, before any safeChdir()/process.chdir()
	// runs later in the TUI. App-centric tools resolve their storage paths against
	// config.appPath so a /projects switch (which moves process.cwd()) cannot redirect
	// app files (memory, todo, session, etc.) into the selected project. Nothing mutates
	// appPath after this point; config.cwd keeps tracking the live process cwd for display.
	if (!config.appPath) {
		try {
			config.appPath = await setAppPath(config.cwd || process.cwd());
		} catch (_err) {
			// Bootstrap cwd could not be validated as an existing directory; leave
			// appPath empty so consumers fall back to the cached config.cwd.
		}
	}

	const { createDeepAgentsOrchestrator } = await import("./src/agent/deepAgents.js");
	const { ensureToolsDir, ensureScreenshotsDir, ensureContextDir, expireEphemeralMemories } =
		await import("./src/memory/index.js");
	const { ensureDownloadsDir } = await import("./src/downloads/index.js");

	// Ensure storage directories exist before any subsystem initialization.
	// These are independent, so create them in parallel.
	await Promise.all([
		ensureSessionsDir(config.memory.sessionsDir),
		ensureToolsDir(config.memory.toolsDir),
		ensureScreenshotsDir(config.memory.screenshotsDir),
		ensureContextDir(config.memory.contextDir),
		ensureDownloadsDir(config.api.downloadsDir),
	]);

	const schedulesDir = fromCwd(config.memory?.schedulesDir || "memory/schedules/");

	// Telemetry — initialize before the subsystems that can fail (cron sync,
	// onboarding) so bootstrap failures are traced. Failure degrades gracefully.
	if (config.telemetry?.enabled) {
		await initTelemetryGraceful();
	}

	// Write .env.cron before any subsystem that may use cron
	try {
		const { writeEnvCron } = await import("./src/scheduler/cron.js");
		await writeEnvCron(config.cwd || process.cwd());
	} catch (err) {
		logger.warn(`[cron] Failed to write .env.cron: ${err.message}`);
	}

	// Sync crontab from persisted job definitions
	if (config.schedules?.syncOnInit !== false) {
		try {
			const { Cron } = await import("./src/scheduler/cron.js");
			if (config.schedules?.logPath) {
				Cron.setLogPath(config.schedules.logPath);
			}
			const result = await Cron.sync(schedulesDir);
			if (result.error) {
				logger.warn(`[scheduler] Crontab sync failed: ${result.error}`);
			} else {
				logger.info(
					`[scheduler] Crontab sync complete: +${result.added} added, -${result.removed} removed, ~${result.updated} updated, =${result.skipped} skipped`,
				);
			}
		} catch (err) {
			logger.warn(`[scheduler] Crontab sync error: ${err.message}`);
		}
	}

	// Contextual onboarding if the profile is missing (graceful degradation)
	try {
		const { hasProfile, ATTRIBUTES } = await import("./src/memory/profile.js");
		if (!(await hasProfile())) {
			const { createOnboarding } = await import("./src/session/onboarding.js");
			onboardingInstance = createOnboarding(ATTRIBUTES, { onSave: () => {} });
		}
	} catch {
		// Continue without onboarding if profile detection fails
	}

	// Skill registry
	const { SkillRegistry, ensureSkillsDir } = await import("./src/skills/index.js");
	registry = new SkillRegistry();
	await ensureSkillsDir(fromCwd("skills/"));
	await registry.discover();

	// Memory system
	({ readMemoryFile, loadContext } = await import("./src/memory/index.js"));

	// GC manager (if enabled)
	try {
		const { initGC, gc: gcFn, isAvailable } = await import("./src/memory/gc.js");
		const gcConfig = config.memory?.gc;
		if (gcConfig?.enabled !== false) {
			const idleTimeoutMs = gcConfig?.idleTimeoutMs ?? 300000;
			const maxGcPerHour = gcConfig?.maxGcPerHour ?? 4;
			gcManager = initGC({
				idleTimeoutMs,
				maxGcPerHour,
				onIdle(result) {
					logger.info(
						`[gc] idle GC ${result.triggered ? "triggered" : "skipped"} (${result.reason || "success"}, ${result.hourCalls} calls/hr)`,
					);
				},
			});
			gcTrace = () => gcFn(maxGcPerHour);
			logger.info(
				`[gc] V8 GC manager initialized ${isAvailable() ? "with" : "without"} --expose-gc`,
			);
		}
	} catch {
		logger.warn("[gc] Failed to initialize: graceful degradation");
	}

	// Scheduler
	const { ScheduleManager } = await import("./src/scheduler/index.js");
	scheduleManager = await ScheduleManager.loadFromDisk(schedulesDir);

	// Session. Use the same provider-selection rule as the TUI and orchestrator.
	const { getActiveProviderName } = await import("./src/provider/index.js");
	providerName =
		getActiveProviderName(config) || Object.keys(config.providers || {})[0] || "openai";
	providerConfig = config.providers?.[providerName] || {};
	const { state: initialState } = createSession({ provider: providerName });
	sessionState = new SessionStateManager(initialState);

	// Clean up expired ephemeral memories (non-blocking)
	queueMicrotask(() => expireEphemeralMemories(fromCwd(config.memory.contextDir)).catch(() => {}));

	// Checkpointer must exist before the orchestrator
	const { createCheckpointer, ensureCheckpointsDir } =
		await import("./src/session/checkpointer.js");
	await ensureCheckpointsDir(config.memory?.checkpointsDir || "memory/checkpoints/");
	checkpointer = createCheckpointer(config);

	({ agent, model, systemPrompt, mcpAdapters, contextLength } =
		await createDeepAgentsOrchestrator(checkpointer));

	// Manual context compaction (the `/compact` slash command)
	compactContext = (options) => agent.compactContext(currentSessionConfig(), sessionState, options);

	// Real LangChain message array from the checkpointer for the context counter.
	// Returns null on failure so the TUI falls back to sessionState.
	getContextMessages = async () => {
		try {
			const state = await agent.getState(currentSessionConfig());
			// The checkpointer keeps the full history; the model sees the
			// summarization-adjusted window, so report that one.
			return state?.values ? getEffectiveMessages(state.values) : null;
		} catch (_err) {
			return null;
		}
	};

	// Clear the checkpointed `messages` channel back to the baseline captured at
	// the start of the current turn, so a mid-turn interrupt does not leave a
	// stale partial AIMessage (or dangling tool_calls) for the next HumanMessage
	// to be appended after. Unlike the previous `__remove_all__`-only reset, this
	// restores the pre-turn history instead of wiping the whole thread, so the
	// conversation continues linearly. The TUI calls this from handleInterrupt
	// before dispatching the user's next message.
	resetThreadState = () =>
		restoreTurnBaseline(agent, currentSessionConfig(), turnBaselineMessages, (err) =>
			logger.warn(`[interrupt] failed to reset thread state: ${err.message}`),
		);

	showToolResults = config.tui?.showToolResults;

	// Slack Socket Mode listener — conversation mode only. The listener persists
	// inbound message events to the durable inbox, which the slack tool's
	// `receive` action drains. Failure degrades gracefully: the tool still works
	// in notify mode and `receive` falls back to polling.
	if (config.slack?.enabled !== false && config.slack?.mode === "conversation") {
		try {
			const { createListener } = await import("./src/tools/slack/listener.js");
			slackListener = await createListener({
				appToken: process.env.SLACK_APP_TOKEN,
				onFallback: (err) => {
					logger.warn(`[slack-listener] falling back to polling: ${err.message}`);
				},
			});
		} catch (err) {
			logger.warn(`[slack-listener] Failed to start: ${err.message}`);
			slackListener = null;
		}
	}

	registerShutdownHandler(runShutdown);
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

/**
 * Stream an agent input on the current session thread.
 * @param {Object|Command} input - Messages input or a resume Command
 * @param {Object} threadExtras - Extra `configurable` fields
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @param {AbortSignal} [signal] - Abort signal
 */
async function runAgent(input, threadExtras, streamingCallback, signal) {
	const loopConfig = config.loopDetection ?? {};
	const loopDetector =
		loopConfig.enabled === false
			? undefined
			: createSegmentLoopDetector({
					wordWindowSize: loopConfig.wordWindowSize,
					maxStreams: loopConfig.maxStreams,
					maxThreads: loopConfig.maxThreads,
					threshold: loopConfig.threshold,
					minChain: loopConfig.minChain,
					maxChain: loopConfig.maxChain,
					maxRun: loopConfig.maxRun,
					toolCallThreshold: loopConfig.toolCallThreshold,
					ttlMs: loopConfig.ttlMs,
				});
	// Open a turn-level root span inside the ambient context so LLM spans,
	// skill spans, and auto-instrumented HTTP spans nest under it instead of
	// being orphans. The span is ended when the turn settles.
	return withRootSpan("agent.turn", { "mz.turn.provider": providerName }, async () => {
		// Capture the message state before this turn so an interrupt can restore
		// to it, dropping only the aborted turn's partial assistant output. The
		// baseline is the thread state at the start of the turn: prior history
		// for a normal dispatch, or the paused state for a clarify resume. The
		// incoming HumanMessage is deliberately NOT included — it is added to
		// the thread by the stream, and the session state pops it on interrupt,
		// so including it would leave a ghost message in the thread that the
		// displayed conversation no longer has. Best effort: if the read fails,
		// fall back to an empty baseline (the previous behavior).
		try {
			const state = await agent.getState(currentSessionConfig());
			// Include the incoming messages in the baseline so an interrupt
			// restores them to the thread. The session state preserves the
			// incoming user message on interrupt (it is not popped), so the
			// thread and the displayed conversation stay consistent — only the
			// aborted turn's partial assistant output is dropped. See #2811.
			const incoming = input?.messages ?? [];
			turnBaselineMessages = captureTurnBaseline(state, incoming);
		} catch (_err) {
			turnBaselineMessages = [];
		}
		const stream = await agent.stream(input, {
			configurable: { thread_id: sessionState.getSessionId(), ...threadExtras },
			context: buildRunContext(),
			maxTokens: providerConfig.maxTokens,
			signal,
			recursionLimit: config.agent?.recursionLimit,
			streamMode: ["messages", "tools", "values"],
			subgraphs: true,
		});
		// A detected loop abandons the stream; the caller (the TUI) sends the silent
		// nudge, the same way it sends the reasoning-only "Continue".
		const {
			content,
			reasoning,
			interrupted,
			lastEventType,
			loopDetected,
			loopContext,
			silentViolation,
		} = await consumeStream(stream, streamingCallback, {
			showToolResults,
			loopDetector,
			subagent: loopConfig.subagent !== false,
			toolCalls: loopConfig.toolCallsEnabled !== false,
			silent: config.agent?.silent === true,
		});
		return {
			provider: providerName,
			content,
			reasoning: reasoning || undefined,
			tokens: { input: 0, output: 0 },
			interrupted,
			lastEventType,
			loopDetected,
			loopContext,
			silentViolation,
		};
	});
}

/**
 * Send a message to the agent.
 * @param {string} message - User message
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @param {AbortSignal} [signal] - Abort signal
 */
function callProvider(message, streamingCallback, signal) {
	const isNewThread = sessionState.getConversation().length === 0;
	return runAgent(
		{ messages: [new HumanMessage(message)] },
		{ isNewThread },
		streamingCallback,
		signal,
	);
}

/**
 * Resume a paused agent with the user's input, continuing on the same thread.
 * Handles two interrupt kinds: a `clarify` answer (a plain string) and a
 * tool-approval decision payload (`{ decisions: [...] }`, issue #2872). The
 * value is passed through to `Command({ resume })` unchanged — callers
 * validate decision payloads against the interrupt's allowed decisions before
 * resuming (see `validateDecisions` in `src/stream/interrupt.js`).
 * @param {string|Object} answer - The clarify answer or HITL decision payload
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @param {AbortSignal} [signal] - Abort signal
 * @returns {Promise<Object>} The resumed response
 */
export function resumeProvider(answer, streamingCallback, signal) {
	return runAgent(new Command({ resume: answer }), {}, streamingCallback, signal);
}

/** LLM provider dispatch (for TUI and external callers). */
export function dispatchProvider(message, _providerName = null, streamingCallback, signal) {
	return callProvider(message, streamingCallback, signal);
}

/**
 * Switch the active provider for the running process, rebuilding the agent.
 *
 * The model is bound into the compiled agent graph at bootstrap, so a provider
 * change cannot be applied by editing config alone: the orchestrator is rebuilt
 * against the same checkpointer, which keeps the current thread and its history.
 * `/project`-style tools are rebuilt with it, so the new provider gets the same
 * filesystem/tool surface.
 * @param {string} name - Provider key to activate
 * @returns {Promise<{provider: string, model: string}>} The active provider and model
 * @throws {Error} When `name` is not configured, or the rebuild fails
 */
export async function switchProvider(name) {
	await bootstrap();
	const { selectProvider } = await import("./src/provider/index.js");
	selectProvider(config, name);
	if (name !== providerName) {
		const { createDeepAgentsOrchestrator } = await import("./src/agent/deepAgents.js");
		({ agent, model, systemPrompt, mcpAdapters, contextLength } =
			await createDeepAgentsOrchestrator(checkpointer));
		providerName = name;
		providerConfig = config.providers?.[name] || {};
		// compactContext closes over `agent`, so it has to be re-bound to the new one.
		compactContext = (options) =>
			agent.compactContext(currentSessionConfig(), sessionState, options);
		// resetThreadState also closes over `agent`; re-bind it to the new one.
		resetThreadState = () =>
			restoreTurnBaseline(agent, currentSessionConfig(), turnBaselineMessages, (err) =>
				logger.warn(`[interrupt] failed to reset thread state: ${err.message}`),
			);
	}
	return { provider: providerName, model: providerConfig?.model || "" };
}

/**
 * Run one conversation turn (non-interactive). If the agent pauses to ask a
 * clarifying question, the exchange is saved and an error carrying the question
 * is thrown, since a one-shot run has no way to answer it.
 * @param {string} message - User message
 * @param {string} [sessionId] - Session to restore first
 * @returns {Promise<Object>} The agent response
 */
export async function handleConversation(message, sessionId = "") {
	await bootstrap();

	if (sessionId) {
		await resumeSession(sessionState, sessionsPath(), sessionId, config.cwd);
	}

	let question = null;
	const response = await callProvider(message, (chunk) => {
		if (chunk.type === "clarify") {
			question = chunk.question;
		} else if (chunk.type === "message" && chunk.text) {
			process.stdout.write(chunk.text);
		}
	});

	sessionState.addExchange({ role: "user", content: message });
	sessionState.addExchange({
		role: "assistant",
		content: response.content,
		reasoningContent: response.reasoning,
	});

	// Persist session after each exchange
	await saveSession(sessionsPath(), sessionState.getConversation(), sessionState.getSessionId());

	if (response.interrupted) {
		throw new Error(
			`The agent needs input: ${question ?? "(no question provided)"} Re-run with --mode interactive.`,
		);
	}

	return response;
}

// ---------------------------------------------------------------------------
// Shutdown
// ---------------------------------------------------------------------------

let shutdownPromise = null;

/** Shared, idempotent shutdown used by signals, chat mode and the TUI. */
async function runShutdown() {
	if (!shutdownPromise) {
		shutdownPromise = (async () => {
			await handleShutdown({
				onShutdown: async () => {
					if (gcManager) gcManager.stop();
					await destroyLoopPool();
					if (slackListener) {
						try {
							await slackListener.stop();
						} catch (err) {
							logger.debug(`[slack-listener] stop error: ${err.message}`);
						}
					}
					if (mcpAdapters) {
						for (const adapter of mcpAdapters) {
							await adapter.close();
						}
					}
					if (shutdownFn) await shutdownFn();
				},
			});
		})();
	}
	return shutdownPromise;
}

// ---------------------------------------------------------------------------
// CLI modes
// ---------------------------------------------------------------------------

/** Index project source code for vector search, then return. */
async function runIndexCode() {
	const { createVectorStore } = await import("./src/vector/store.js");
	const { createEmbedder } = await import("./src/vector/embedder.js");
	const { reindex } = await import("./src/vector/indexer.js");

	// Root span for the indexing run so the work is traced, not orphaned.
	return withRootSpan("agent.index", undefined, async () => {
		const code = await indexProjects({ createVectorStore, createEmbedder, reindex });
		return code;
	});
}

/**
 * Index every configured vector project.
 * @param {Object} deps - Injected factories (kept out of the span wrapper)
 * @returns {Promise<number>} Exit code
 */
async function indexProjects({ createVectorStore, createEmbedder, reindex }) {
	const vectorConfig = config.vector || {};
	const embedder = createEmbedder({ model: vectorConfig.model || "local" });
	const projects = vectorConfig.projects || {};

	if (Object.keys(projects).length === 0) {
		logger.error("No vector projects configured in config.yaml under vector.projects.");
		return 1;
	}

	for (const [name, proj] of Object.entries(projects)) {
		logger.info(`Indexing project "${name}"...`);
		const store = await createVectorStore(fromCwd(proj.dbPath));
		try {
			await store.init();
			const result = await reindex(store, embedder, {
				rootDir: fromCwd(proj.rootDir || "."),
				include: proj.include || DEFAULT_INCLUDE,
				exclude: proj.exclude || DEFAULT_EXCLUDE,
				chunkSize: proj.chunkSize || 96,
				chunkOverlap: proj.chunkOverlap || 16,
				maxFileSize: proj.maxFileSize || getDefaultMaxFileSize(),
			});
			logger.info(
				`  indexed: ${result.indexed}, skipped: ${result.skipped}, errors: ${result.errors}`,
			);
		} finally {
			store.close();
		}
	}
	return 0;
}

/**
 * GitHub Copilot authenticates via an OAuth device flow; surface the auth
 * prompt as a system message in the TUI when a token is missing.
 * @returns {Promise<Object|null>}
 */
async function getCopilotAuthPrompt() {
	const { getActiveProviderName } = await import("./src/provider/index.js");
	const activeProvider = config?.providers?.[getActiveProviderName(config)] || {};
	if (activeProvider.type !== "github-copilot") return null;

	const { getAuthPrompt, getToken } = await import("./src/provider/copilotAuth.js");
	const memoryDir = config.memory?.directory || "memory/";
	const deploymentType = activeProvider.enterpriseUrl
		? activeProvider.enterpriseUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "")
		: "github.com";
	if (await getToken(memoryDir)) return null;

	return (
		(await getAuthPrompt({ deploymentType, memoryDir })) || {
			error:
				"GitHub Copilot requires authentication, but the device-code request failed. " +
				"Check your network connectivity and restart.",
		}
	);
}

async function runInteractive() {
	const { render } = await import("ink");
	const App = (await import("./src/tui/app.js")).default;
	const { getActiveModelName } = await import("./src/provider/index.js");
	const { default: pkg } = await import(new URL("./package.json", import.meta.url).href, {
		with: { type: "json" },
	});

	const appInfo = {
		name: config.tui.name,
		version: pkg.version,
		model: getActiveModelName(config),
	};
	const authPrompt = await getCopilotAuthPrompt();

	render(
		React.createElement(App, {
			config,
			registry,
			sessionState,
			dispatchProvider,
			switchProvider,
			resumeProvider,
			scheduleManager,
			appInfo,
			authPrompt,
			onboarding: onboardingInstance,
			onSaveSession: () =>
				saveSession(
					sessionsPath(),
					sessionState.getConversation(),
					sessionState.getSessionId(),
				).catch(() => {}),
			gcManager: gcManager ? gcManager.onActivity.bind(gcManager) : null,
			gcTrigger: gcTrace,
			checkpointer,
			compactContext,
			getContextMessages,
			resetThreadState,
			model,
			systemPrompt,
			contextLength,
		}),
		{
			// Restore terminal with newline when app exits
			onExit: async () => {
				await runShutdown();
				await flushLogger();
				process.stdout.write("\n");
				process.exit(0);
			},
		},
	);
}

/**
 * Start the consolidated woodland-based web server inside the agent process.
 *
 * One server, one port (`webRelay.host` / `webRelay.port`): the SSH terminal
 * relay and sandbox IDE always, plus the AG-UI and Agent Protocol route
 * families when their `webRelay` toggles are enabled. The agent-engine
 * dependencies (dispatch, resume, state, checkpointer) are injected here —
 * they only exist after bootstrap.
 * @returns {Promise<void>}
 */
async function runWebServer() {
	const { createSshWebServer } = await import("./src/web/sshServer.js");
	const { woodland } = await import("woodland");
	const webConfig = config.webRelay || {};

	if (!webConfig.enabled) {
		logger.error(
			"Web server is not enabled. Set webRelay.enabled: true in config.yaml (or WEB_RELAY_ENABLED=true).",
		);
		process.exit(1);
	}

	// One woodland app for the whole web surface. Route families are registered
	// here, at the composition root, from their exported handler functions — the
	// server module itself never imports them.
	const app = woodland({
		autoIndex: true,
		origins: webConfig.allowedOrigins ?? ["http://localhost:3000"],
		corsExpose: "Content-Type, Authorization",
	});

	// Sandbox API routes: path-validated file read/diff for the IDE frontend.
	const { registerSandboxRoutes } = await import("./src/web/sandboxApi.js");
	registerSandboxRoutes(app, {
		sandboxRoot: config.sandbox?.paths?.[0] ?? process.cwd(),
		allowedPaths: config.sandbox?.paths ?? [process.cwd()],
	});

	if (webConfig.agui?.enabled) {
		const { createAguiContext } = await import("./src/web/aguiRoutes.js");
		const agui = createAguiContext({
			config: webConfig.agui,
			dispatchProvider: (message, _provider, streamingCallback, signal) =>
				callProvider(message, streamingCallback, signal),
			resumeProvider: (answer, streamingCallback, signal) =>
				resumeProvider(answer, streamingCallback, signal),
			getState: async () => {
				try {
					const state = await agent.getState(currentSessionConfig());
					return state?.values
						? { todos: state.values.todos, messages: state.values.messages?.length }
						: null;
				} catch {
					return null;
				}
			},
		});
		app.get("/agui/health", agui.handleHealth);
		app.post("/agui", agui.parseBody, agui.handleAgui);
		app.post("/agui/stream", agui.parseBody, agui.handleStream);
	}

	if (webConfig.agentProtocol?.enabled) {
		const { createAgentProtocolContext } = await import("./src/agentProtocol/routes.js");
		const agentProtocol = createAgentProtocolContext({
			config: webConfig.agentProtocol,
			dispatchProvider: (message, _provider, streamingCallback, signal) =>
				callProvider(message, streamingCallback, signal),
			threadStore: { checkpointer },
		});
		app.get("/ok", agentProtocol.handleOk);
		app.get("/assistants", agentProtocol.parseBody, agentProtocol.handleAssistants);
		app.post("/threads", agentProtocol.parseBody, agentProtocol.handleCreateThread);
		app.get("/threads/:threadId", agentProtocol.handleGetThread);
		app.patch("/threads/:threadId", agentProtocol.parseBody, agentProtocol.handlePatchThread);
		app.delete("/threads/:threadId", agentProtocol.handleDeleteThread);
		app.get("/threads/:threadId/state", agentProtocol.handleGetState);
		app.post("/threads/:threadId/state", agentProtocol.parseBody, agentProtocol.handlePutState);
		app.post("/store/items", agentProtocol.parseBody, agentProtocol.handlePutItem);
		app.post("/store/items/search", agentProtocol.parseBody, agentProtocol.handleSearchItems);
		app.post("/runs/wait", agentProtocol.parseBody, agentProtocol.handleRunWait);
		app.post("/runs/stream", agentProtocol.parseBody, agentProtocol.handleRunStream);
		app.get("/runs/:runId/status", agentProtocol.handleRunStatus);
	}

	if (config.acp?.enabled && config.acp.transport === "http") {
		const { createAcpContext } = await import("./src/acp/routes.js");
		const acp = createAcpContext({
			dispatchMessage: (message, _provider, streamingCallback, signal) =>
				callProvider(message, streamingCallback, signal),
			listTools: () => {
				const tools = [];
				if (registry) {
					for (const skill of registry.list()) {
						if (!skill.disabled) {
							tools.push({ name: skill.name, description: skill.description || "" });
						}
					}
				}
				return tools;
			},
			listSkills: () => {
				const skills = [];
				if (registry) {
					for (const skill of registry.list()) {
						if (!skill.disabled) {
							skills.push({
								name: skill.name,
								description: skill.description || "",
								metadata: skill.metadata || {},
							});
						}
					}
				}
				return skills;
			},
			config: config.acp,
		});
		app.post("/acp", acp.parseBody, acp.handleAcp);
	}

	const { server } = createSshWebServer({ config, app });

	server.listen(webConfig.port, webConfig.host, () => {
		const families = ["terminal", "sandbox"];
		if (webConfig.agui?.enabled) families.push("agui");
		if (webConfig.agentProtocol?.enabled) families.push("agentProtocol");
		if (config.acp?.enabled && config.acp.transport === "http") families.push("acp");
		logger.info(
			`[web] Consolidated web server listening on http://${webConfig.host}:${webConfig.port} (${families.join(", ")})`,
		);
	});

	// Keep the process alive until shutdown
	process.on("SIGINT", async () => {
		await runShutdown();
		await flushLogger();
		process.exit(0);
	});
	process.on("SIGTERM", async () => {
		await runShutdown();
		await flushLogger();
		process.exit(0);
	});
}

/**
 * Start the ACP server over stdio, wiring the orchestrator into the
 * Agent Client Protocol request handler.
 * @returns {Promise<void>}
 */
async function runAcp() {
	const { createAcpServer } = await import("./src/acp/server.js");
	const acpConfig = config.acp || {};

	if (!acpConfig.enabled) {
		logger.info("[acp] ACP server disabled in config. Set acp.enabled: true to enable.");
		process.exit(0);
	}

	// Build tool list from the registry
	const listTools = () => {
		const tools = [];
		if (registry) {
			for (const skill of registry.list()) {
				if (!skill.disabled) {
					tools.push({ name: skill.name, description: skill.description || "" });
				}
			}
		}
		return tools;
	};

	// Build skill list from the registry
	const listSkills = () => {
		const skills = [];
		if (registry) {
			for (const skill of registry.list()) {
				if (!skill.disabled) {
					skills.push({
						name: skill.name,
						description: skill.description || "",
						metadata: skill.metadata || {},
					});
				}
			}
		}
		return skills;
	};

	// Dispatch messages to the orchestrator
	const dispatchMessage = async (content, callback) => {
		return callProvider(content, callback);
	};

	const server = createAcpServer({
		dispatchMessage,
		listTools,
		listSkills,
		config: acpConfig,
	});

	server.start();
	logger.info("[acp] ACP server started on stdio");

	// Keep the process alive until stdin closes
	await new Promise((resolve) => {
		process.stdin.on("end", resolve);
		process.stdin.on("close", resolve);
	});

	server.stop();
	await runShutdown();
	await flushLogger();
}

async function main() {
	const args = parseArgs(process.argv.slice(2));

	if (args.indexCode) {
		// Indexing only needs the config, not the full agent bootstrap.
		config = loadConfig();
		// Initialize telemetry before indexing so indexing runs are traced.
		if (config.telemetry?.enabled) {
			await initTelemetryGraceful();
		}
		let code = 1;
		try {
			code = await runIndexCode();
		} catch (err) {
			logger.error(`Indexing failed: ${err.message}`);
		}
		await flushLogger();
		process.exit(code);
	}

	await bootstrap();

	const mode =
		args.mode === "interactive" ||
		args.mode === "agui" ||
		args.mode === "acp" ||
		args.mode === "serve"
			? args.mode
			: "chat";
	const chatSessionId = args.session || "";
	const message = args.message || (chatSessionId ? "continue" : "Hello");

	if (mode === "agui" || mode === "serve") {
		await runWebServer();
	} else if (mode === "acp") {
		await runAcp();
	} else if (mode === "chat") {
		let exitCode = 0;
		try {
			await handleConversation(message, chatSessionId);
			process.stdout.write("\n");
		} catch (err) {
			logger.error(`Conversation failed: ${err.message}`);
			exitCode = 1;
		}
		await runShutdown();
		await flushLogger();
		process.exit(exitCode);
	} else {
		await runInteractive();
	}
}

if (isMainModule()) {
	main().catch(async (err) => {
		logger.error(`Fatal error: ${err?.stack || err}`);
		try {
			await runShutdown();
			await flushLogger();
		} finally {
			process.exit(1);
		}
	});
}

// Export for testing and TUI integration. Values are populated by bootstrap().
export {
	config,
	sessionState,
	registry,
	tracer,
	handleShutdown,
	scheduleManager,
	setConfigValue,
	loadContext,
	readMemoryFile,
	parseArgs,
	getCopilotAuthPrompt,
};
