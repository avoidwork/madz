import { loadConfig } from "../config/loader.js";
import { logger, flush as flushLogger } from "../shared/logger.js";
import { createSshWebServer } from "./sshServer.js";

/**
 * Standalone entry point for the browser-based SSH terminal relay.
 *
 * The relay is a self-contained SSH tunnel/session service that is completely
 * disconnected from the core agent engine. It only needs the resolved config
 * (webRelay.port / webRelay.host / webRelay.allowedOrigins) and the logger.
 * It does NOT bootstrap the agent engine — no LLM provider, orchestrator,
 * skills, memory, scheduler, or checkpointer.
 *
 * Run with: node --expose-gc src/web/relay.js
 */
async function main() {
	const config = loadConfig();
	const { server } = createSshWebServer({ config, logger });
	server.listen(config.webRelay.port, config.webRelay.host, () => {
		logger.info(`Web SSH terminal listening on ${config.webRelay.host}:${config.webRelay.port}`);
	});
}

main().catch(async (err) => {
	logger.error(`Web relay fatal error: ${err?.stack || err}`);
	await flushLogger();
	process.exit(1);
});
