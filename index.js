#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import yargs from "yargs";
import { loadConfig } from "./src/config/loader.js";
import { handleShutdown, registerShutdownHandler } from "./src/session/index.js";
import { logger, flush as flushLogger } from "./src/shared/logger.js";
import {
	DEFAULT_INCLUDE,
	DEFAULT_EXCLUDE,
	getDefaultMaxFileSize,
} from "./src/vector/fileFilters.js";
import { createEngine, withRootSpan } from "./src/engine/index.js";
import { createEngineTransport } from "./src/engine/transport.js";
import { createTransportAuthenticate } from "./src/engine/transportAuth.js";

// ---------------------------------------------------------------------------
// CLI arguments
// ---------------------------------------------------------------------------

/**
 * Parse CLI arguments. Positional words are joined into the message, so both
 * `madz "hello there"` and `madz hello there` work.
 * @param {string[]} argv - Arguments (without node and script path)
 * @returns {{mode: string|undefined, session: string|undefined, indexCode: boolean, message: string|undefined}}
 */
export function parseArgs(argv) {
	const parsed = yargs(argv)
		.option("mode", {
			alias: "m",
			type: "string",
			description: "CLI mode: 'chat' or 'interactive'",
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
		indexCode: Boolean(parsed["index-code"]),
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

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let engine = null;
let config = null;
let onboardingInstance = null;
let gcManager = null;
let gcTrace = null;
let scheduleManager = null;
let slackListener = null;
let engineTransport = null;
let shutdownFn = null;

/**
 * Initialize the engine and CLI-only subsystems (telemetry, cron, onboarding,
 * GC, scheduler, Slack listener). The engine owns the agent bootstrap; this
 * function owns the process-level concerns.
 * @returns {Promise<Object>} The engine capability object
 */
async function initApp() {
	config = loadConfig();

	// Telemetry — initialize before the subsystems that can fail so bootstrap
	// failures are traced. Failure degrades gracefully.
	if (config.telemetry?.enabled) {
		try {
			const { initTelemetry, shutdownTelemetry } = await import("./src/telemetry/provider.js");
			await initTelemetry(config.telemetry);
			shutdownFn = shutdownTelemetry;
		} catch (err) {
			logger.warn(`[telemetry] Failed to initialize: ${err.message}`);
		}
	}

	// Write .env.cron before any subsystem that may use cron
	try {
		const { writeEnvCron } = await import("./src/scheduler/cron.js");
		await writeEnvCron(config.cwd || process.cwd());
	} catch (err) {
		logger.warn(`[cron] Failed to write .env.cron: ${err.message}`);
	}

	// Sync crontab from persisted job definitions
	const schedulesDir = resolve(
		config.cwd || process.cwd(),
		config.memory?.schedulesDir || "memory/schedules/",
	);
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

	// Slack Socket Mode listener — conversation mode only.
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

	// Engine — owns the agent bootstrap and turn lifecycle.
	engine = await createEngine({ config });

	// Engine WebSocket transport — started only when the engine config
	// section enables it (ENGINE_ENABLED).
	engineTransport = await startEngineTransport({ config, engine });

	registerShutdownHandler(runShutdown);

	return engine;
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
					if (engineTransport) {
						try {
							await engineTransport.stop();
						} catch (err) {
							logger.debug(`[engine-transport] stop error: ${err.message}`);
						}
					}
					if (slackListener) {
						try {
							await slackListener.stop();
						} catch (err) {
							logger.debug(`[slack-listener] stop error: ${err.message}`);
						}
					}
					if (engine) await engine.shutdown();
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
		const store = await createVectorStore(resolve(config.cwd || process.cwd(), proj.dbPath));
		try {
			await store.init();
			const result = await reindex(store, embedder, {
				rootDir: resolve(config.cwd || process.cwd(), proj.rootDir || "."),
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
			engine,
			config,
			registry: engine.registry,
			sessionState: engine.sessionState,
			scheduleManager,
			appInfo,
			authPrompt,
			onboarding: onboardingInstance,
			gcManager: gcManager ? gcManager.onActivity.bind(gcManager) : null,
			gcTrigger: gcTrace,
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

async function main() {
	const args = parseArgs(process.argv.slice(2));

	if (args.indexCode) {
		// Indexing only needs the config, not the full agent bootstrap.
		config = loadConfig();
		// Initialize telemetry before indexing so indexing runs are traced.
		if (config.telemetry?.enabled) {
			try {
				const { initTelemetry } = await import("./src/telemetry/provider.js");
				await initTelemetry(config.telemetry);
			} catch (err) {
				logger.warn(`[telemetry] Failed to initialize: ${err.message}`);
			}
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

	await initApp();

	const mode = args.mode === "interactive" ? "interactive" : "chat";
	const chatSessionId = args.session || "";
	const message = args.message || (chatSessionId ? "continue" : "Hello");

	if (mode === "chat") {
		let exitCode = 0;
		try {
			await engine.handleConversation(message, chatSessionId);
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

/**
 * Start the engine WebSocket transport when the `engine` config section
 * enables it. Returns the transport handle, or null when the section is
 * disabled or the server fails to bind (e.g., the port is already in use) —
 * in the latter case a warning is logged and the application continues
 * running without the transport.
 * @param {Object} options - Startup options
 * @param {Object} options.config - The resolved config object
 * @param {Object} options.engine - The engine capability object
 * @returns {Promise<Object|null>} The transport handle, or null
 */
export async function startEngineTransport({ config, engine }) {
	if (!config.engine?.enabled) return null;
	const { host, port } = config.engine;
	const transport = createEngineTransport({
		engineConfig: config.engine,
		engine,
		authenticate: createTransportAuthenticate(),
	});
	try {
		await transport.start();
		logger.info(`[engine-transport] listening on ${host}:${port}`);
		return transport;
	} catch (err) {
		logger.warn(`[engine-transport] failed to start on ${host}:${port}: ${err.message}`);
		return null;
	}
}

// Export for testing and TUI integration.
export { getCopilotAuthPrompt };
