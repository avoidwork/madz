import { readdir, stat } from "node:fs/promises";
import { join, resolve as resolvePath } from "node:path";
import { HumanMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import { loadConfig, setAppPath, setConfigValue } from "../config/loader.js";
import {
	createSession,
	ensureSessionsDir,
	handleShutdown,
	registerShutdownHandler,
	SessionStateManager,
	saveSession,
	createCheckpointer,
	ensureCheckpointsDir,
} from "../session/index.js";
import { getEffectiveMessages } from "../agent/effectiveMessages.js";
import { resumeSession } from "../session/resume.js";
import { logger } from "../shared/logger.js";
import { consumeStream } from "../stream/consume.js";
import { validateResume } from "../stream/decisions.js";
import { captureTurnBaseline, restoreTurnBaseline } from "../stream/turnBaseline.js";
import { createSegmentLoopDetector, destroyPool } from "../stream/loopDetector.js";
import { trace, context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { RunContextSchema } from "../config/schemas/runContext.js";
import { validateCommand } from "./contract.js";

const UNSAVED_FILE = "unsaved.md";

// Memoized engine run. The engine is a process-wide singleton: repeated
// initialization requests share one run and return the same capability
// object (engine-core spec "Repeated initialization" scenario). The promise
// is never reset in production — a reset would break the shared-run contract.
let enginePromise = null;

/**
 * Run `fn` inside a root span opened in the ambient context.
 * @param {string} name - Span name
 * @param {object} [attributes] - Span attributes
 * @param {Function} fn - Work to run inside the span
 * @param {import("@opentelemetry/api").Tracer} [tracer] - Optional tracer override
 * @returns {Promise<*>} The result of `fn`
 */
export async function withRootSpan(name, attributes, fn, tracer) {
	const active = tracer ?? trace.getTracer("madz-engine");
	const span = active.startSpan(name, {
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

/**
 * Create the headless engine: initialize all subsystems and return the
 * capability object every frontend consumes. The factory owns the bootstrap
 * and the turn lifecycle; it has no knowledge of any UI.
 *
 * @param {Object} [options] - Engine options
 * @param {Object} [options.config] - Pre-resolved config (defaults to loadConfig())
 * @param {Function} [options.createOrchestrator] - Orchestrator factory override
 *   (defaults to `createDeepAgentsOrchestrator`); injected by tests
 * @param {boolean} [options.reset=false] - When true, clear any memoized run
 *   before initializing, so a fresh engine is built. Test-only; defaults to
 *   false so production calls always share the singleton run.
 * @returns {Promise<Object>} The engine capability object
 */
export async function createEngine(options = {}) {
	// Idempotent factory: repeated initialization requests share one run and
	// return the same capability object. The first call assigns the promise;
	// subsequent calls (whether the first run is in-flight or resolved) return
	// the same promise without re-running the body. The `createOrchestrator`
	// injection option is honored on the first call only. `reset` clears the
	// memoized run so a test can boot a fresh engine in the same process.
	if (options.reset) enginePromise = null;
	if (enginePromise) return enginePromise;
	enginePromise = buildEngine(options);
	return enginePromise;
}

async function buildEngine(options = {}) {
	const config = options.config ?? loadConfig();

	if (!config.appPath) {
		try {
			config.appPath = await setAppPath(config.cwd || process.cwd());
		} catch (_err) {
			// Bootstrap cwd could not be validated; consumers fall back to config.cwd.
		}
	}

	const { createDeepAgentsOrchestrator: defaultOrchestrator } =
		await import("../agent/deepAgents.js");
	const createDeepAgentsOrchestrator = options.createOrchestrator ?? defaultOrchestrator;
	const { ensureToolsDir, ensureScreenshotsDir, ensureContextDir, expireEphemeralMemories } =
		await import("../memory/index.js");
	const { ensureDownloadsDir } = await import("../downloads/index.js");

	await Promise.all([
		ensureSessionsDir(config.memory.sessionsDir),
		ensureToolsDir(config.memory.toolsDir),
		ensureScreenshotsDir(config.memory.screenshotsDir),
		ensureContextDir(config.memory.contextDir),
		ensureDownloadsDir(config.api.downloadsDir),
	]);

	// Telemetry — initialize before the subsystems that can fail so bootstrap
	// failures are traced. Failure degrades gracefully.
	let shutdownTelemetry = null;
	if (config.telemetry?.enabled) {
		try {
			const { initTelemetry, shutdownTelemetry: shutdownTelemetryFn } =
				await import("../telemetry/provider.js");
			await initTelemetry(config.telemetry);
			shutdownTelemetry = shutdownTelemetryFn;
		} catch (err) {
			logger.warn(`[telemetry] Failed to initialize: ${err.message}`);
		}
	}

	// Write .env.cron before any subsystem that may use cron
	try {
		const { writeEnvCron } = await import("../scheduler/cron.js");
		await writeEnvCron(config.cwd || process.cwd());
	} catch (err) {
		logger.warn(`[cron] Failed to write .env.cron: ${err.message}`);
	}

	// Sync crontab from persisted job definitions
	const schedulesDir = resolvePath(
		config.cwd || process.cwd(),
		config.memory?.schedulesDir || "memory/schedules/",
	);
	if (config.schedules?.syncOnInit !== false) {
		try {
			const { Cron } = await import("../scheduler/cron.js");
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
	let onboarding = null;
	try {
		const { hasProfile, ATTRIBUTES } = await import("../memory/profile.js");
		if (!(await hasProfile())) {
			const { createOnboarding } = await import("../session/onboarding.js");
			onboarding = createOnboarding(ATTRIBUTES, { onSave: () => {} });
		}
	} catch {
		// Continue without onboarding if profile detection fails
	}

	// GC manager (if enabled)
	let gcManager = null;
	let gcTrigger = null;
	try {
		const { initGC, gc: gcFn, isAvailable } = await import("../memory/gc.js");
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
			gcTrigger = () => gcFn(maxGcPerHour);
			logger.info(
				`[gc] V8 GC manager initialized ${isAvailable() ? "with" : "without"} --expose-gc`,
			);
		}
	} catch {
		logger.warn("[gc] Failed to initialize: graceful degradation");
	}

	// Scheduler
	const { ScheduleManager } = await import("../scheduler/index.js");
	const scheduleManager = await ScheduleManager.loadFromDisk(schedulesDir);

	// Slack Socket Mode listener — conversation mode only.
	let slackListener = null;
	if (config.slack?.enabled !== false && config.slack?.mode === "conversation") {
		try {
			const { createListener } = await import("../tools/slack/listener.js");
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

	// Skill registry
	const { SkillRegistry, ensureSkillsDir } = await import("../skills/index.js");
	const registry = new SkillRegistry();
	await ensureSkillsDir(resolvePath(config.cwd || process.cwd(), "skills/"));
	await registry.discover();

	// Session
	const { getActiveProviderName } = await import("../provider/index.js");
	let providerName =
		getActiveProviderName(config) || Object.keys(config.providers || {})[0] || "openai";
	let providerConfig = config.providers?.[providerName] || {};
	const { state: initialState } = createSession({ provider: providerName });
	const sessionState = new SessionStateManager(initialState);

	queueMicrotask(() =>
		expireEphemeralMemories(
			resolvePath(config.cwd || process.cwd(), config.memory.contextDir),
		).catch(() => {}),
	);

	// Checkpointer must exist before the orchestrator
	await ensureCheckpointsDir(config.memory?.checkpointsDir || "memory/checkpoints/");
	const checkpointer = createCheckpointer(config);

	let { agent, model, systemPrompt, mcpAdapters, contextLength } =
		await createDeepAgentsOrchestrator(checkpointer);

	// Message state captured at the start of the current turn, so an interrupt can
	// restore to it and drop only the aborted turn's messages.
	let turnBaselineMessages = [];

	// The AbortController of the turn currently in flight, or null when idle.
	// Created fresh per turn in `runAgent` so an aborted signal is never reused,
	// and cleared in the turn's `finally` so `abort()` is a clean no-op between
	// turns. See issue #2992.
	let currentTurnController = null;

	const currentSessionConfig = () => ({
		configurable: { thread_id: sessionState.getSessionId() },
	});

	const sessionsPath = () => config.memory?.sessionsDir || "memory/sessions/";

	/**
	 * Stream an agent input on the current session thread.
	 * @param {Object|Command} input - Messages input or a resume Command
	 * @param {Object} threadExtras - Extra `configurable` fields
	 * @param {Function} [streamingCallback] - Callback for streamed chunks
	 * @param {AbortSignal} [signal] - Abort signal
	 * @returns {Promise<Object>} The turn result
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
		// Per-turn abort plumbing: the stream always runs on this turn's own
		// controller signal, and a caller-supplied signal forwards into it, so
		// `abort()` and caller signals share one cancellation path.
		const controller = new AbortController();
		currentTurnController = controller;
		const forwardAbort = () => controller.abort();
		if (signal) signal.addEventListener("abort", forwardAbort, { once: true });
		let aborted = false;
		const onTurnAbort = () => {
			aborted = true;
		};
		controller.signal.addEventListener("abort", onTurnAbort, { once: true });
		try {
			return await withRootSpan("agent.turn", { "mz.turn.provider": providerName }, async () => {
				try {
					const state = await agent.getState(currentSessionConfig());
					const incoming = input?.messages ?? [];
					turnBaselineMessages = captureTurnBaseline(state, incoming);
				} catch (_err) {
					turnBaselineMessages = [];
				}
				RunContextSchema.parse({
					sessionId: sessionState.getSessionId(),
					model: providerConfig.model,
					cwd: config.cwd || process.cwd(),
					userId: config.userId,
					featureFlags: config.featureFlags,
				});

				const stream = await agent.stream(input, {
					configurable: { thread_id: sessionState.getSessionId(), ...threadExtras },
					maxTokens: providerConfig.maxTokens,
					signal: controller.signal,
					recursionLimit: config.agent?.recursionLimit,
					streamMode: ["messages", "tools", "values"],
					subgraphs: true,
				});
				const {
					content,
					reasoning,
					interrupted,
					lastEventType,
					loopDetected,
					loopContext,
					silentViolation,
				} = await consumeStream(stream, streamingCallback, {
					showToolResults: config.tui?.showToolResults,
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
					aborted,
					lastEventType,
					loopDetected,
					loopContext,
					silentViolation,
				};
			});
		} finally {
			// Release this turn's abort state. The identity check keeps an abort
			// racing turn completion from clearing a newer turn's controller.
			if (currentTurnController === controller) currentTurnController = null;
			if (signal) signal.removeEventListener("abort", forwardAbort);
			controller.signal.removeEventListener("abort", onTurnAbort);
			// An aborted turn leaves partial state checkpointed; restore the
			// baseline so the thread stays consistent for the next message.
			if (aborted) {
				await restoreTurnBaseline(agent, currentSessionConfig(), turnBaselineMessages, (err) =>
					logger.warn(`[engine] failed to restore turn baseline: ${err.message}`),
				);
			}
		}
	}

	/**
	 * Send a message to the agent.
	 * @param {string} message - User message
	 * @param {Function} [streamingCallback] - Callback for streamed chunks
	 * @param {AbortSignal} [signal] - Abort signal
	 * @returns {Promise<Object>} The turn result
	 */
	function dispatch(message, streamingCallback, signal) {
		const isNewThread = sessionState.getConversation().length === 0;
		return runAgent(
			{ messages: [new HumanMessage(message)] },
			{ isNewThread },
			streamingCallback,
			signal,
		);
	}

	/**
	 * Resume a paused agent (e.g. after a `clarify` interrupt) with the user's
	 * answer, continuing on the same thread.
	 * @param {string} answer - The user's answer
	 * @param {Function} [streamingCallback] - Callback for streamed chunks
	 * @param {AbortSignal} [signal] - Abort signal
	 * @param {string} [interruptId] - The id of the interrupt being resumed
	 * @param {boolean} [expectedDecisions=false] - Whether a decision set was declared
	 * @returns {Promise<Object>} The resumed response
	 * @throws {DecisionError} When the answer is outside the declared set
	 */
	function resume(answer, streamingCallback, signal, interruptId, expectedDecisions = false) {
		validateResume(answer, interruptId, expectedDecisions);
		return runAgent(new Command({ resume: answer }), {}, streamingCallback, signal);
	}

	/**
	 * Switch the active provider, rebuilding the orchestrator against the same
	 * checkpointer so the current thread and history are preserved.
	 * @param {string} name - Provider key to activate
	 * @returns {Promise<{provider: string, model: string}>} The active provider and model
	 * @throws {Error} When `name` is not configured, or the rebuild fails
	 */
	async function switchProvider(name) {
		const { selectProvider } = await import("../provider/index.js");
		selectProvider(config, name);
		if (name !== providerName) {
			({ agent, model, systemPrompt, mcpAdapters, contextLength } =
				await createDeepAgentsOrchestrator(checkpointer));
			providerName = name;
			providerConfig = config.providers?.[name] || {};
		}
		return { provider: providerName, model: providerConfig?.model || "" };
	}

	/**
	 * List persisted sessions, newest first.
	 * @returns {Promise<Array<{sessionId: string, mtimeMs: number}>>} The session list
	 */
	async function listSessions() {
		const dir = join(config.appPath || config.cwd || process.cwd(), sessionsPath());
		let files;
		try {
			files = await readdir(dir);
		} catch (err) {
			if (err.code === "ENOENT") return [];
			throw err;
		}
		const sessions = [];
		for (const file of files) {
			if (!file.endsWith(".md") || file === UNSAVED_FILE) continue;
			const st = await stat(join(dir, file));
			sessions.push({ sessionId: file.slice(0, -3), mtimeMs: st.mtimeMs });
		}
		sessions.sort((a, b) => b.mtimeMs - a.mtimeMs);
		return sessions;
	}

	/**
	 * Get context usage (effective message window) for the current thread.
	 * @returns {Promise<Array|null>} The effective messages, or null on failure
	 */
	async function getContextMessages() {
		try {
			const state = await agent.getState(currentSessionConfig());
			return state?.values ? getEffectiveMessages(state.values) : null;
		} catch (_err) {
			return null;
		}
	}

	/**
	 * Clear the checkpointed `messages` channel back to the turn baseline.
	 * @returns {Promise<void>}
	 */
	async function resetThreadState() {
		await restoreTurnBaseline(agent, currentSessionConfig(), turnBaselineMessages, (err) =>
			logger.warn(`[engine] failed to reset thread state: ${err.message}`),
		);
	}

	/**
	 * Abort the in-flight turn on the current session thread. The turn's agent
	 * stream is cancelled via its per-turn AbortSignal; once the aborted stream
	 * settles, the turn baseline is restored so the thread stays consistent for
	 * the next message. When no turn is in flight this is a no-op. Safe to call
	 * repeatedly: `AbortController.abort()` is idempotent, and the current-turn
	 * reference is cleared when the turn ends, so an abort racing completion
	 * never disturbs a subsequent turn.
	 * @returns {{aborted: boolean}} True when a turn was interrupted, false when
	 *   no turn was in flight
	 */
	function abort() {
		const controller = currentTurnController;
		if (!controller) return { aborted: false };
		controller.abort();
		return { aborted: true };
	}

	/**
	 * Manually compact the context (the `/compact` command).
	 * @param {Object} [compactOptions] - Compaction options
	 * @returns {Promise<*>} The compaction result
	 */
	function compactContext(compactOptions) {
		return agent.compactContext(currentSessionConfig(), sessionState, compactOptions);
	}

	/**
	 * Run one conversation turn (non-interactive), persisting the exchange.
	 * @param {string} message - User message
	 * @param {string} [sessionId] - Session to restore first
	 * @returns {Promise<Object>} The agent response
	 */
	async function handleConversation(message, sessionId = "") {
		if (sessionId) {
			await resumeSession(sessionState, sessionsPath(), sessionId, config.cwd);
		}
		let question = null;
		const response = await dispatch(message, (chunk) => {
			if (chunk.type === "clarify") {
				question = chunk.question;
			}
		});
		sessionState.addExchange({ role: "user", content: message });
		sessionState.addExchange({
			role: "assistant",
			content: response.content,
			reasoningContent: response.reasoning,
		});
		await saveSession(sessionsPath(), sessionState.getConversation(), sessionState.getSessionId());
		if (response.interrupted) {
			throw new Error(
				`The agent needs input: ${question ?? "(no question provided)"} Re-run with --mode interactive.`,
			);
		}
		return response;
	}

	/**
	 * Persist the current session.
	 * @returns {Promise<void>}
	 */
	function saveCurrentSession() {
		return saveSession(
			sessionsPath(),
			sessionState.getConversation(),
			sessionState.getSessionId(),
		).catch(() => {});
	}

	// Shared, idempotent shutdown.
	let shutdownPromise = null;
	/**
	 * Shut down all engine subsystems. Idempotent.
	 * @returns {Promise<void>}
	 */
	function shutdown() {
		if (!shutdownPromise) {
			shutdownPromise = handleShutdown({
				onShutdown: async () => {
					if (gcManager) gcManager.stop();
					if (slackListener) {
						try {
							await slackListener.stop();
						} catch (err) {
							logger.debug(`[slack-listener] stop error: ${err.message}`);
						}
					}
					if (shutdownTelemetry) await shutdownTelemetry();
					await destroyPool();
					if (mcpAdapters) {
						for (const adapter of mcpAdapters) {
							await adapter.close();
						}
					}
				},
			});
		}
		return shutdownPromise;
	}

	registerShutdownHandler(shutdown);

	// The stable in-process frontend API (issue #2993). In-process frontends
	// (the Ink TUI, CLI modes) consume this capability object directly: the
	// turn-lifecycle methods below plus the introspection bindings (config,
	// registry, sessionState, checkpointer, model, systemPrompt, contextLength,
	// getProviderName, getProviderConfig). The Zod interface contract in
	// ./contract.js governs the remote transport boundary only — in-process
	// frontends are not required to serialize their calls through it.
	return {
		config,
		registry,
		sessionState,
		checkpointer,
		model,
		systemPrompt,
		contextLength,
		scheduleManager,
		gcManager,
		gcTrigger,
		onboarding,
		slackListener,
		dispatch,
		resume,
		abort,
		switchProvider,
		compactContext,
		getContextMessages,
		resetThreadState,
		listSessions,
		handleConversation,
		saveCurrentSession,
		shutdown,
		setConfigValue,
		/**
		 * Get the active provider name.
		 * @returns {string} The active provider key
		 */
		getProviderName: () => providerName,
		/**
		 * Get the active provider config.
		 * @returns {Object} The active provider's config section
		 */
		getProviderConfig: () => providerConfig,
	};
}

export { validateCommand };
