import { loadConfig } from "../config/loader.js";
import { logger, flush as flushLogger } from "../shared/logger.js";
import { createSshWebServer } from "./sshServer.js";

/**
 * Thin launcher for the terminal + sandbox routes of the consolidated
 * woodland-based web server, without the agent engine.
 *
 * The full server (SSH terminal relay, sandbox IDE, AG-UI routes, Agent
 * Protocol routes) runs inside the agent process — start it with
 * `madz --mode serve` or `madz --mode agui`. This launcher exists for
 * terminal-only deployments: it serves the static frontend, the `/ws`
 * terminal relay, and the sandbox IDE, but does NOT bootstrap the agent
 * engine (no LLM provider, orchestrator, skills, memory, scheduler, or
 * checkpointer), so the AG-UI and Agent Protocol route families are not
 * available here even when their toggles are enabled.
 *
 * Run with: node src/web/relay.js
 */
async function main() {
	const config = loadConfig();
	const webConfig = config.webRelay || {};

	// sshServer.js builds the woodland app and owns the whole web surface —
	// static frontend, sandbox API routes, and the /ws terminal relay. This
	// launcher adds no route families: the agent engine is not bootstrapped.
	const { server } = createSshWebServer({ config });
	server.listen(webConfig.port, webConfig.host, () => {
		logger.info(`Web SSH terminal listening on ${webConfig.host}:${webConfig.port}`);
	});
}

main().catch(async (err) => {
	logger.error(`Web relay fatal error: ${err?.stack || err}`);
	await flushLogger();
	process.exit(1);
});
